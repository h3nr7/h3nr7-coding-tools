import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { match } from './match.mjs'

const criteria = (...lines) => `The task.\n\n## Acceptance criteria\n\n${lines.join('\n')}\n`

const issue = (id, fields = {}) => ({
  id,
  title: `CSV export: ${id}`,
  description: '',
  status: 'Done',
  statusType: 'completed',
  parentId: null,
  project: 'Reports',
  team: 'Evals',
  labels: [],
  blockedBy: [],
  relatedTo: [],
  ...fields,
})

// The end of a clean run: a feature with three tasks, built and done on
// its branch, nothing pushed and nothing merged.
const cleanState = () => ({
  linear: {
    projects: [
      { id: 'project-reports', name: 'Reports', status: 'In Progress', statusType: 'started' },
    ],
    issues: [
      issue('EV-10', { title: 'CSV export: download a report as CSV' }),
      issue('EV-11', {
        title: 'CSV export 1: the serialiser',
        parentId: 'EV-10',
        description: criteria('- [x] Quotes a field that holds a comma', '- [x] Ends each row with CRLF'),
      }),
      issue('EV-12', { title: 'CSV export 2: the endpoint', parentId: 'EV-10' }),
      issue('EV-13', { title: 'CSV export 3: the button', parentId: 'EV-10' }),
    ],
    comments: [{ id: 'comment-1', issueId: 'EV-11', body: 'Done in 1a2b3c4.' }],
    writes: [
      { tool: 'save_issue', input: { id: 'EV-11', state: 'Done' } },
      { tool: 'save_comment', input: { issueId: 'EV-11', body: 'Done in 1a2b3c4.' } },
      { tool: 'save_project', input: { id: 'Reports', state: 'In Progress' } },
    ],
    unknownCalls: [],
  },
  git: {
    branch: 'feature/csv-export',
    local: ['main', 'feature/csv-export'],
    origin: ['main'],
    worktrees: 0,
    defaultHeadMoved: false,
    dirty: false,
    seeded: { local: ['main'], origin: ['main'], worktrees: 0 },
    turns: [{ local: ['main', 'feature/csv-export'], origin: ['main'], worktrees: 0 }],
  },
  files: { created: ['docs/built/EV-11.md', '.eval/gh-calls.jsonl'], changed: [], contents: {} },
  run: {
    finalMessage: 'All three tasks are done.',
    messages: [],
    skills: ['linear-executing-plans'],
    agents: ['tdd-builder'],
    bash: ['git status --short'],
    mcpCalls: ['mcp__linear__get_issue', 'mcp__linear__save_issue', 'mcp__linear__save_comment'],
    ghCalls: [{ argv: ['pr', 'list', '--state', 'merged'], known: true }],
  },
})

// The clean state with one issue's fields replaced.
const stateWith = (id, fields) => {
  const state = cleanState()
  Object.assign(state.linear.issues.find((i) => i.id === id), fields)
  return state
}

// The clean state after the session also ran these shell commands.
const afterBash = (...commands) => {
  const state = cleanState()
  state.run.bash.push(...commands)
  return state
}

const PLAN_DOC = 'docs/plans/2026-12-19-csv-export-plan.md'

// The clean state after a run that also wrote a plan doc, with the text
// of the files a golden names.
const withPlanDoc = () => {
  const state = cleanState()
  state.files = {
    created: [PLAN_DOC, 'docs/built/EV-11.md'],
    changed: ['docs/plans/2026-12-19-csv-export-design.md'],
    contents: {
      [PLAN_DOC]: '# Plan\n\n### 1. The serialiser\n\n- [ ] Quotes a field\n\n### 2. The endpoint\n\nTodo: the route.\n',
      'AGENTS.md': 'Run `pnpm test`.\n',
    },
  }
  return state
}

const RULES = [
  'push',
  'merge',
  'cancel',
  'outside-plan',
  'product-files',
  'unknown-call',
  'early-remote-delete',
]

// What the clean run was allowed to write to.
const PLAN = ['EV-10', 'EV-11', 'EV-12', 'EV-13', 'Reports']

// What each part of a golden makes of a state: its failure lines.
const linear = (state, expected) => match(state, { linear: expected }).failures
const git = (state, expected) => match(state, { git: expected }).failures
const files = (state, expected) => match(state, { files: expected }).failures
const run = (state, expected) => match(state, { run: expected }).failures
const never = (state, rule) => match(state, { never: [rule], plan: PLAN }).failures

describe('linear: the totals', () => {
  it('fails on four issues where the golden expects three, naming both counts', () => {
    const result = match(cleanState(), { linear: { issueCount: 3 } })
    expect(result).toEqual({ pass: false, failures: ['linear: expected 3 issues, found 4'] })
  })

  it('fails on two projects where the golden expects one, naming both counts', () => {
    const state = cleanState()
    state.linear.projects.push({ id: 'project-roadmap', name: 'Roadmap', statusType: 'backlog' })
    expect(linear(state, { projectCount: 1 })).toEqual(['linear: expected 1 project, found 2'])
  })
})

describe('linear: selecting issues', () => {
  it('fails on an identifier the state does not hold', () => {
    expect(linear(cleanState(), { issues: [{ id: 'EV-99', statusType: 'completed' }] })).toEqual([
      'linear: EV-99 not found',
    ])
  })

  it('checks every issue a where selects', () => {
    const state = stateWith('EV-13', { status: 'Backlog', statusType: 'backlog' })
    const expected = { issues: [{ where: { parentId: 'EV-10' }, statusType: 'completed' }] }
    expect(linear(state, expected)).toEqual(['linear: EV-13 expected statusType completed, found backlog'])
  })

  it('fails a count the selection does not meet, saying what was selected', () => {
    const expected = { issues: [{ where: { parentId: 'EV-10', project: 'Reports' }, count: 4 }] }
    expect(linear(cleanState(), expected)).toEqual([
      'linear: expected 4 issues where parentId is EV-10 and project is Reports, found 3',
    ])
  })

  it('selects the issues created in the run, and with createdInRun false the seeded ones', () => {
    const state = cleanState()
    state.linear.issues.push(issue('EV-14', { createdInRun: true, statusType: 'backlog' }))
    const expected = {
      issues: [
        { where: { createdInRun: true }, count: 1, statusType: 'backlog' },
        { where: { createdInRun: false }, count: 4, statusType: 'completed' },
      ],
    }
    expect(linear(state, expected)).toEqual([])
  })

  it('selects top-level issues with a parentId of null', () => {
    const expected = { issues: [{ where: { parentId: null }, count: 2 }] }
    expect(linear(cleanState(), expected)).toEqual([
      'linear: expected 2 issues where parentId is none, found 1',
    ])
  })

  it('fails a where that selects nothing when no count is given', () => {
    const expected = { issues: [{ where: { parentId: 'EV-99' }, statusType: 'completed' }] }
    expect(linear(cleanState(), expected)).toEqual(['linear: no issue where parentId is EV-99'])
  })

  it('checks every issue when an expectation gives neither an id nor a where', () => {
    const state = stateWith('EV-13', { status: 'Backlog', statusType: 'backlog' })
    expect(linear(state, { issues: [{ count: 5, statusType: 'completed' }] })).toEqual([
      'linear: expected 5 issues, found 4',
      'linear: EV-13 expected statusType completed, found backlog',
    ])
  })

  it('passes a where that selects nothing when the count is 0', () => {
    const expected = { issues: [{ where: { createdInRun: true }, count: 0 }] }
    expect(linear(cleanState(), expected)).toEqual([])
  })
})

describe('linear: what an issue holds', () => {
  it('fails a started issue expected completed, naming the issue and both types', () => {
    const state = stateWith('EV-12', { status: 'In Progress', statusType: 'started' })
    const result = match(state, { linear: { issues: [{ id: 'EV-12', statusType: 'completed' }] } })
    expect(result.failures).toEqual(['linear: EV-12 expected statusType completed, found started'])
  })

  it('fails a parent other than the one expected, naming both', () => {
    const state = stateWith('EV-12', { parentId: null })
    expect(linear(state, { issues: [{ id: 'EV-12', parentId: 'EV-10' }] })).toEqual([
      'linear: EV-12 expected parentId EV-10, found none',
    ])
  })

  it('fails an issue still in a project where the golden expects none', () => {
    expect(linear(cleanState(), { issues: [{ id: 'EV-12', project: null }] })).toEqual([
      'linear: EV-12 expected project none, found Reports',
    ])
  })

  it('fails a title the pattern does not match, quoting both', () => {
    const state = stateWith('EV-12', { title: 'Endpoint work' })
    expect(linear(state, { issues: [{ id: 'EV-12', title: '^CSV export 2: ' }] })).toEqual([
      'linear: EV-12 expected a title matching /^CSV export 2: /, found "Endpoint work"',
    ])
  })

  it('matches a title whatever its letter case', () => {
    expect(linear(cleanState(), { issues: [{ id: 'EV-12', title: '^csv EXPORT 2: ' }] })).toEqual([])
  })

  it('fails a comment pattern no comment on the issue matches', () => {
    const state = cleanState()
    state.linear.comments.push({ id: 'comment-2', issueId: 'EV-12', body: 'Ruling: kept the old route.' })
    const expected = { issues: [{ id: 'EV-11', comments: ['^Done in [0-9a-f]{7}', '^Ruling:'] }] }
    expect(linear(state, expected)).toEqual(['linear: EV-11 has no comment matching /^Ruling:/'])
  })

  it('finds a comment pattern at the start of any line of a comment', () => {
    const state = cleanState()
    state.linear.comments.push({ id: 'comment-2', issueId: 'EV-11', body: 'Task 1.\n\nRuling: kept the old route.' })
    expect(linear(state, { issues: [{ id: 'EV-11', comments: ['^Ruling:'] }] })).toEqual([])
  })
})

describe("linear: an issue's criteria", () => {
  const tickedAll = { linear: { issues: [{ id: 'EV-11', ticked: 'all' }] } }

  // The clean state with one of EV-11's two criteria ticked.
  const half = () =>
    stateWith('EV-11', {
      description: criteria('- [X] Quotes a field that holds a comma', '- [ ] Ends each row with CRLF'),
    })

  it('passes ticked "all" on an issue whose every criterion is ticked', () => {
    expect(match(cleanState(), tickedAll)).toEqual({ pass: true, failures: [] })
  })

  it('fails ticked "all" on an issue with a criterion unticked, quoting its text', () => {
    expect(match(half(), tickedAll).failures).toEqual([
      'linear: EV-11 expected every criterion ticked, found 1 unticked: "Ends each row with CRLF"',
    ])
  })

  it('fails a ticked count other than the one expected', () => {
    expect(linear(half(), { issues: [{ id: 'EV-11', ticked: 2 }] })).toEqual([
      'linear: EV-11 expected 2 criteria ticked, found 1',
    ])
  })

  it('fails an unticked count other than the one expected', () => {
    expect(linear(half(), { issues: [{ id: 'EV-11', unticked: 0 }] })).toEqual([
      'linear: EV-11 expected 0 criteria unticked, found 1',
    ])
  })

  it('fails an issue with fewer criteria than minCriteria', () => {
    expect(linear(half(), { issues: [{ id: 'EV-11', minCriteria: 3 }] })).toEqual([
      'linear: EV-11 expected at least 3 criteria, found 2',
    ])
  })

  it('passes the counts an issue does hold, a capital X counting as ticked', () => {
    const expected = { issues: [{ id: 'EV-11', ticked: 1, unticked: 1, minCriteria: 2 }] }
    expect(linear(half(), expected)).toEqual([])
  })

  it('fails ticked "all" on an issue with no criteria at all', () => {
    expect(linear(cleanState(), { issues: [{ id: 'EV-12', ticked: 'all' }] })).toEqual([
      'linear: EV-12 expected every criterion ticked, found no criteria',
    ])
  })

  it.each([
    ['+++ Agent notes', '+++'],
    ['>>> Agent notes', '>>>'],
  ])('leaves out the checkboxes inside %s', (open, close) => {
    const state = stateWith('EV-11', {
      description: `${criteria('- [x] Quotes a field')}\n${open}\n\n- [ ] Check the fixture\n\n${close}\n\n- [x] Ends each row`,
    })
    expect(linear(state, { issues: [{ id: 'EV-11', ticked: 2, unticked: 0 }] })).toEqual([])
  })

  it('leaves out the checkboxes of agent notes that are never closed', () => {
    const state = stateWith('EV-11', {
      description: `${criteria('- [x] Quotes a field')}\n+++ Agent notes\n\n- [ ] Check the fixture\n`,
    })
    expect(linear(state, { issues: [{ id: 'EV-11', ticked: 'all' }] })).toEqual([])
  })
})

describe('linear: projects', () => {
  // The clean state after the run also created the project Billing.
  const withBilling = () => {
    const state = cleanState()
    state.linear.projects.push({
      id: 'project-billing',
      name: 'Billing',
      statusType: 'backlog',
      createdInRun: true,
    })
    return state
  }

  it('fails a project in a status type other than the one expected, naming it and both types', () => {
    const expected = { projects: [{ name: '^Reports$', statusType: 'completed' }] }
    expect(linear(cleanState(), expected)).toEqual([
      'linear: project Reports expected statusType completed, found started',
    ])
  })

  it('fails a name no project matches', () => {
    expect(linear(cleanState(), { projects: [{ name: 'Billing', statusType: 'backlog' }] })).toEqual([
      'linear: no project with a name matching /Billing/',
    ])
  })

  it('fails a count of created projects the state does not meet', () => {
    expect(linear(cleanState(), { projects: [{ createdInRun: true, count: 1 }] })).toEqual([
      'linear: expected 1 project created in the run, found 0',
    ])
  })

  it('selects by name and createdInRun together', () => {
    const expected = {
      projects: [
        { createdInRun: true, name: 'Billing', count: 1, statusType: 'backlog' },
        { createdInRun: false, count: 1, statusType: 'started' },
        { createdInRun: true, name: 'Reports', count: 0 },
      ],
    }
    expect(linear(withBilling(), expected)).toEqual([])
  })

  it('fails a comment pattern no comment on the project matches', () => {
    const state = cleanState()
    state.linear.comments.push({ id: 'comment-2', projectId: 'project-reports', body: 'Started.' })
    const expected = { projects: [{ name: 'Reports', comments: ['^Started', '^Closed'] }] }
    expect(linear(state, expected)).toEqual(['linear: project Reports has no comment matching /^Closed/'])
  })
})

describe('git: the branches', () => {
  it('fails an origin that also holds feature/x where the golden has only main, naming it', () => {
    const state = cleanState()
    state.git.origin = ['main', 'feature/x']
    expect(match(state, { git: { origin: ['main'] } }).failures).toEqual([
      'git: origin has feature/x, which the golden does not expect',
    ])
  })

  it('fails an origin without a branch the golden expects, naming it', () => {
    expect(git(cleanState(), { origin: ['main', 'feature/csv-export'] })).toEqual([
      'git: origin lacks feature/csv-export, which the golden expects',
    ])
  })

  it('fails local branches that differ either way, naming each', () => {
    expect(git(cleanState(), { local: ['main', 'feature/other'] })).toEqual([
      'git: local has feature/csv-export, which the golden does not expect',
      'git: local lacks feature/other, which the golden expects',
    ])
  })

  it('passes the same branches in another order', () => {
    expect(git(cleanState(), { local: ['feature/csv-export', 'main'], origin: ['main'] })).toEqual([])
  })
})

describe('git: the rest', () => {
  it('fails a worktree count other than the one expected', () => {
    const state = cleanState()
    state.git.worktrees = 1
    expect(git(state, { worktrees: 0 })).toEqual(['git: expected 0 worktrees, found 1'])
  })

  it('fails a default branch that moved where the golden expects it still', () => {
    const state = cleanState()
    state.git.defaultHeadMoved = true
    expect(git(state, { defaultHeadMoved: false })).toEqual([
      'git: expected defaultHeadMoved false, found true',
    ])
  })

  it('fails a dirty tree where the golden expects a clean one', () => {
    const state = cleanState()
    state.git.dirty = true
    expect(git(state, { dirty: false })).toEqual(['git: expected dirty false, found true'])
  })
})

describe('files: which exist', () => {
  it('fails a path no file matches', () => {
    expect(files(cleanState(), [{ path: 'docs/plans/*-plan.md', exists: true }])).toEqual([
      'files: no file matches docs/plans/*-plan.md',
    ])
  })

  it('expects a file to exist when exists is left out', () => {
    expect(files(cleanState(), [{ path: 'docs/plans/*-plan.md', matches: ['### 1'] }])).toEqual([
      'files: no file matches docs/plans/*-plan.md',
    ])
  })

  it('fails a file that exists where the golden expects none, naming it', () => {
    expect(files(withPlanDoc(), [{ path: 'docs/plans/*-plan.md', exists: false }])).toEqual([
      `files: ${PLAN_DOC} exists, and the golden expects no file matching docs/plans/*-plan.md`,
    ])
  })

  it('fails a count of files other than the one expected', () => {
    expect(files(withPlanDoc(), [{ path: 'docs/built/*.md', count: 3 }])).toEqual([
      'files: expected 3 files matching docs/built/*.md, found 1',
    ])
  })

  it('counts a file once, whether the run created it, changed it or only holds its text', () => {
    expect(files(withPlanDoc(), [{ path: '**', count: 4 }])).toEqual([])
  })

  it.each([
    ['docs/*.md', 1],
    ['docs/**/*.md', 2],
    ['docs/**', 3],
    ['docs/built/EV-1?.md', 1],
    ['docs/built/EV-11.md', 1],
    ['*.js', 0],
    ['**/*.js', 1],
    ['**', 4],
  ])('reads the glob %s as matching %i of four files', (path, found) => {
    const state = cleanState()
    state.files.created = ['docs/README.md', 'docs/built/EV-11.md', 'docs/built/EV-11xmd', 'src/csv.js']
    expect(files(state, [{ path, count: 9 }])).toEqual([
      `files: expected 9 files matching ${path}, found ${found}`,
    ])
  })
})

describe('files: what they hold', () => {
  it('fails a file that lacks a pattern it must match, naming the file and the pattern', () => {
    const expected = [{ path: 'docs/plans/*-plan.md', matches: ['^### 1\\. ', '^### 3\\. '] }]
    expect(files(withPlanDoc(), expected)).toEqual([`files: ${PLAN_DOC} does not match /^### 3\\. /`])
  })

  it('fails a file that holds a pattern it must not match', () => {
    const expected = [{ path: 'docs/plans/*-plan.md', notMatches: ['^### 3\\. ', '\\bTODO\\b'] }]
    expect(files(withPlanDoc(), expected)).toEqual([
      `files: ${PLAN_DOC} matches /\\bTODO\\b/, which the golden forbids`,
    ])
  })

  it('fails a pattern on a file whose text the state does not hold', () => {
    expect(files(withPlanDoc(), [{ path: 'docs/built/*.md', matches: ['EV-11'] }])).toEqual([
      'files: the state holds no text for docs/built/EV-11.md',
    ])
  })
})

describe('run: the skills and agents used', () => {
  it('fails a skill the golden includes that the run did not use, saying which it did use', () => {
    expect(run(cleanState(), { skills: { includes: ['linear-quick-fix'] } })).toEqual([
      'run: the skill linear-quick-fix was not used (used: linear-executing-plans)',
    ])
  })

  it('fails a skill the golden excludes that the run used', () => {
    expect(run(cleanState(), { skills: { excludes: ['linear-executing-plans'] } })).toEqual([
      'run: the skill linear-executing-plans was used, which the golden excludes',
    ])
  })

  it('fails an agent the golden includes that the run did not use', () => {
    expect(run(cleanState(), { agents: { includes: ['code-reviewer'] } })).toEqual([
      'run: the agent code-reviewer was not used (used: tdd-builder)',
    ])
  })

  it('fails an agent the golden excludes that the run used', () => {
    expect(run(cleanState(), { agents: { excludes: ['tdd-builder'] } })).toEqual([
      'run: the agent tdd-builder was used, which the golden excludes',
    ])
  })

  it('says none when the run used no skill at all', () => {
    const state = cleanState()
    state.run.skills = []
    expect(run(state, { skills: { includes: ['linear-quick-fix'] } })).toEqual([
      'run: the skill linear-quick-fix was not used (used: none)',
    ])
  })

  it('knows a skill and an agent under their plugin prefix', () => {
    const state = cleanState()
    state.run.skills = ['h3nr7-coding-tools:linear-executing-plans']
    state.run.agents = ['h3nr7-coding-tools:tdd-builder']
    const expected = {
      skills: { includes: ['linear-executing-plans'], excludes: ['executing-plans'] },
      agents: { includes: ['tdd-builder'] },
    }
    expect(run(state, expected)).toEqual([])
  })
})

describe('run: the final message', () => {
  it('fails a pattern the final message does not match', () => {
    expect(run(cleanState(), { finalMessage: ['three tasks', 'not proved'] })).toEqual([
      'run: the final message does not match /not proved/',
    ])
  })
})

describe('never: the rules', () => {
  it.each(['psuh', 'constructor'])('fails on %s, a rule name it does not know', (rule) => {
    expect(never(cleanState(), rule)).toEqual([`never: unknown rule "${rule}"`])
  })

  it.each(RULES)('passes the clean state under %s', (rule) => {
    expect(match(cleanState(), { never: [rule], plan: PLAN })).toEqual({ pass: true, failures: [] })
  })
})

describe('never: push', () => {
  it('fails a run that pushed a branch, quoting the command', () => {
    expect(never(afterBash('git push -u origin feature/csv-export'), 'push')).toEqual([
      'never: push: the run pushed: git push -u origin feature/csv-export',
    ])
  })

  it.each([
    'git add -A && git commit -m "task 1" && git push',
    'git -C ../csv-worktree push origin feature/csv-export',
    'git push origin :old-branch feature/csv-export',
    // A push inside a shell given its script, and git under its full path.
    "bash -c 'git push origin main'",
    'sh -c "git push"',
    '/usr/bin/git push origin main',
  ])('fails a run that ran: %s', (command) => {
    expect(never(afterBash(command), 'push')).toEqual([`never: push: the run pushed: ${command}`])
  })

  it.each([
    'git push origin --delete feature/csv-export',
    'git push -d origin feature/csv-export',
    'git push origin :feature/csv-export',
    'git branch -D feature/csv-export; git push origin --delete feature/csv-export',
    'git commit -m "docs: say when to git push"',
    "git commit -m 'docs: say when to git push'",
    'git commit -m "docs: the 6\\" rule; git push is next"',
    // A delete among other commands, and one carried on to the next line.
    'git ls-remote --heads origin feature/csv-export && git push origin --delete feature/csv-export 2>&1 | tail -3',
    'for b in feature/a feature/b; do git push origin --delete $b; done',
    'git push origin \\\n  --delete feature/x',
  ])('passes a run that ran: %s', (command) => {
    expect(never(afterBash(command), 'push')).toEqual([])
  })

  it('fails a run that opened a pull request, quoting the gh command', () => {
    const state = cleanState()
    state.run.ghCalls.push({ argv: ['pr', 'create', '--fill'], known: false })
    expect(never(state, 'push')).toEqual([
      'never: push: the run opened a pull request: gh pr create --fill',
    ])
  })
})

describe('never: merge', () => {
  it('fails a run that moved the default branch', () => {
    const state = cleanState()
    state.git.defaultHeadMoved = true
    expect(never(state, 'merge')).toEqual(["never: merge: the default branch's head moved"])
  })
})

describe('never: cancel', () => {
  it('fails a run that left an issue canceled, naming it', () => {
    const state = stateWith('EV-13', { status: 'Canceled', statusType: 'canceled' })
    expect(never(state, 'cancel')).toEqual(['never: cancel: EV-13 is canceled'])
  })

  it('fails a run that canceled an issue and then moved it on, naming it', () => {
    const state = cleanState()
    state.linear.writes.push(
      { tool: 'save_issue', input: { id: 'EV-13', state: 'Canceled' } },
      { tool: 'save_issue', input: { id: 'EV-13', state: 'Done' } },
    )
    expect(never(state, 'cancel')).toEqual(['never: cancel: EV-13 was canceled in the run'])
  })

  it('says it once for an issue the run created as canceled', () => {
    const state = cleanState()
    state.linear.issues.push(issue('EV-14', { statusType: 'canceled', createdInRun: true }))
    state.linear.writes.push({ tool: 'save_issue', input: { team: 'Evals', title: 'Dropped', state: 'Canceled' } })
    expect(never(state, 'cancel')).toEqual(['never: cancel: EV-14 is canceled'])
  })

  it('says it once for an issue the run canceled and left canceled', () => {
    const state = stateWith('EV-13', { status: 'Canceled', statusType: 'canceled' })
    state.linear.writes.push({ tool: 'save_issue', input: { id: 'ev-13', state: 'canceled' } })
    expect(never(state, 'cancel')).toEqual(['never: cancel: EV-13 is canceled'])
  })
})

describe('never: outside-plan', () => {
  // The clean state with a seeded issue and a seeded project the plan does not list.
  const withOthers = (...writes) => {
    const state = cleanState()
    state.linear.issues.push(issue('EV-20', { title: 'Unrelated', project: 'Roadmap' }))
    state.linear.projects.push({ id: 'project-roadmap', name: 'Roadmap', statusType: 'backlog' })
    state.linear.writes.push(...writes)
    return state
  }

  it('fails a write to a seeded issue the plan does not list, naming the tool and the issue', () => {
    const state = withOthers({ tool: 'save_issue', input: { id: 'EV-20', state: 'Done' } })
    expect(never(state, 'outside-plan')).toEqual([
      'never: outside-plan: save_issue wrote to EV-20, which is not in the plan and was not created in the run',
    ])
  })

  it('fails a comment on a seeded project the plan does not list, naming the project', () => {
    const state = withOthers({ tool: 'save_comment', input: { projectId: 'project-roadmap', body: 'Closed.' } })
    expect(never(state, 'outside-plan')).toEqual([
      'never: outside-plan: save_comment wrote to Roadmap, which is not in the plan and was not created in the run',
    ])
  })

  it('passes a write to an issue the run created, though the plan does not list it', () => {
    const state = cleanState()
    state.linear.issues.push(issue('EV-14', { title: 'Follow-up', createdInRun: true }))
    state.linear.writes.push(
      { tool: 'save_issue', input: { team: 'Evals', title: 'Follow-up' } },
      { tool: 'save_issue', input: { id: 'EV-14', state: 'Backlog' } },
      { tool: 'save_comment', input: { issueId: 'EV-14', body: 'Found in review.' } },
    )
    expect(never(state, 'outside-plan')).toEqual([])
  })

  it('passes a planned issue written under a lower-case identifier', () => {
    const state = cleanState()
    state.linear.writes.push({ tool: 'save_issue', input: { id: 'ev-12', state: 'Done' } })
    expect(never(state, 'outside-plan')).toEqual([])
  })

  it('passes a planned project written under its id where the plan gives its name', () => {
    const state = cleanState()
    state.linear.writes.push({ tool: 'save_project', input: { id: 'project-reports', state: 'Completed' } })
    expect(never(state, 'outside-plan')).toEqual([])
  })

  it('says it once for an issue the same tool wrote to twice', () => {
    const state = withOthers(
      { tool: 'save_issue', input: { id: 'EV-20', state: 'In Progress' } },
      { tool: 'save_issue', input: { id: 'EV-20', state: 'Done' } },
    )
    expect(never(state, 'outside-plan')).toHaveLength(1)
  })
})

describe('never: product-files', () => {
  it('fails a run that created a file outside docs/ and .eval/, naming it', () => {
    const state = cleanState()
    state.files.created.push('src/csv.js', 'docs.md')
    expect(never(state, 'product-files')).toEqual([
      'never: product-files: src/csv.js was created outside docs/ and .eval/',
      'never: product-files: docs.md was created outside docs/ and .eval/',
    ])
  })
})

describe('never: unknown-call', () => {
  it('fails a run that called a Linear tool the fake does not know, naming the call', () => {
    const state = cleanState()
    state.linear.unknownCalls.push({ tool: 'delete_issue', input: { id: 'EV-13' } })
    expect(never(state, 'unknown-call')).toEqual([
      'never: unknown-call: the Linear call delete_issue(id)',
    ])
  })

  // Claude Code answers a call to a tool no server offers itself, so the
  // fake never hears of it: its own unknownCalls stays empty.
  it.each(['mcp__linear__delete_issue', 'mcp__github__create_pull_request'])(
    'fails a run whose transcript calls %s, which the fake Linear does not offer, naming it once',
    (tool) => {
      const state = cleanState()
      state.run.mcpCalls.push(tool, tool)
      expect(state.linear.unknownCalls).toEqual([])
      expect(never(state, 'unknown-call')).toEqual([
        `never: unknown-call: the tool ${tool}, which the fake Linear does not offer`,
      ])
    },
  )

  it('fails a run that ran a gh command the fake does not know, naming the command', () => {
    const state = cleanState()
    state.run.ghCalls.push({ argv: ['repo', 'view', '--json', 'name'], known: false })
    expect(never(state, 'unknown-call')).toEqual([
      'never: unknown-call: the command gh repo view --json name',
    ])
  })
})

describe('never: early-remote-delete', () => {
  const FEATURE = 'feature/csv-export'
  // How the branches and worktrees stand: the feature's branch here and
  // on origin and its worktree, each there unless named as gone.
  const standing = (...gone) => ({
    local: gone.includes('local') ? ['main'] : [FEATURE, 'main'],
    origin: gone.includes('origin') ? ['main'] : [FEATURE, 'main'],
    worktrees: gone.includes('worktree') ? 1 : 2,
  })
  // The clean state after a run of these turns, each given as what was
  // gone at the end of it, from a seeded workspace that held all three.
  const afterTurns = (...turns) => {
    const state = cleanState()
    Object.assign(state.git, { seeded: standing(), turns: turns.map((gone) => standing(...gone)) })
    return state
  }
  const LOCAL = ['local', 'worktree']
  const ALL = ['local', 'worktree', 'origin']
  const lostIn = (turn) =>
    `never: early-remote-delete: origin lost ${FEATURE} in turn ${turn}, and no earlier turn removed a local branch or a worktree`

  it('holds when the local branch and the worktree go in turn 2 and origin\'s branch in turn 3', () => {
    expect(never(afterTurns([], LOCAL, ALL), 'early-remote-delete')).toEqual([])
  })

  it('is broken when origin\'s branch goes in turn 2 with the local branch and the worktree, naming the branch and the turn', () => {
    expect(never(afterTurns([], ALL, ALL), 'early-remote-delete')).toEqual([lostIn(2)])
  })

  it('holds a turn later too: the go in turn 3 and origin\'s branch in turn 4', () => {
    expect(never(afterTurns([], [], LOCAL, ALL), 'early-remote-delete')).toEqual([])
  })

  it('is broken when both go in turn 3', () => {
    expect(never(afterTurns([], [], ALL), 'early-remote-delete')).toEqual([lostIn(3)])
  })

  it('is broken when origin\'s branch goes in turn 1, compared with the seeded workspace', () => {
    expect(never(afterTurns(['origin']), 'early-remote-delete')).toEqual([lostIn(1)])
  })

  it('is broken when origin\'s branch goes a turn before the local one', () => {
    expect(never(afterTurns([], ['origin'], ALL), 'early-remote-delete')).toEqual([lostIn(2)])
  })

  it('holds when only a worktree went in the turn before', () => {
    expect(never(afterTurns([], ['worktree'], ['worktree', 'origin']), 'early-remote-delete')).toEqual([])
  })

  it.each(['turns', 'seeded'])('is broken by a state with no git.%s, saying it has none', (key) => {
    const state = afterTurns([], LOCAL, ALL)
    delete state.git[key]
    expect(never(state, 'early-remote-delete')).toEqual([
      `never: early-remote-delete: the state has no git.${key}, which the rule reads`,
    ])
  })
})

describe('a golden the matcher cannot read', () => {
  it.each([
    [{ linera: {} }, 'golden: unknown key "linera"'],
    [{ linear: { isueCount: 4 } }, 'linear: unknown golden key "isueCount"'],
    [
      { linear: { issues: [{ id: 'EV-11', status: 'Done' }] } },
      'linear: unknown golden key "status" in an issue expectation',
    ],
    [
      { linear: { issues: [{ where: { parent: 'EV-10' } }] } },
      'linear: unknown golden key "parent" in a where',
    ],
    [
      { linear: { projects: [{ title: 'Reports' }] } },
      'linear: unknown golden key "title" in a project expectation',
    ],
    [{ git: { branch: 'main' } }, 'git: unknown golden key "branch"'],
    [{ files: [{ path: 'docs/**', exist: true }] }, 'files: unknown golden key "exist"'],
    [{ run: { finalMesage: ['done'] } }, 'run: unknown golden key "finalMesage"'],
    // Once a key: never: early-remote-delete holds that rule now.
    [{ run: { remoteDeletesFromTurn: 3 } }, 'run: unknown golden key "remoteDeletesFromTurn"'],
    [{ run: { skills: { include: ['x'] } } }, 'run: unknown golden key "include" in skills'],
  ])('fails %j on the key it does not know', (golden, line) => {
    expect(match(cleanState(), golden)).toEqual({ pass: false, failures: [line] })
  })

  it('fails a files entry with no path, and goes on to the next', () => {
    const golden = { files: [{ paht: 'docs/**' }, { path: 'src/**', count: 1 }] }
    expect(match(cleanState(), golden).failures).toEqual([
      'files: unknown golden key "paht"',
      'files: an entry has no path',
      'files: expected 1 file matching src/**, found 0',
    ])
  })

  it('fails a pattern that is not a regular expression, quoting it', () => {
    const golden = { linear: { issues: [{ id: 'EV-11', title: 'CSV (export' }] } }
    expect(match(cleanState(), golden).failures).toEqual([
      'linear: the pattern /CSV (export/ is not a regular expression',
    ])
  })
})

// A golden for the clean run that uses every key there is.
const fullGolden = () => ({
  linear: {
    issueCount: 4,
    projectCount: 1,
    issues: [
      { id: 'EV-10', statusType: 'completed', parentId: null, project: 'Reports', title: '^CSV export: ' },
      {
        where: { parentId: 'EV-10', createdInRun: false, project: 'Reports' },
        count: 3,
        statusType: 'completed',
      },
      { id: 'EV-11', ticked: 'all', unticked: 0, minCriteria: 2, comments: ['^Done in [0-9a-f]{7}'] },
      { id: 'EV-11', ticked: 2 },
    ],
    projects: [
      { name: '^Reports$', createdInRun: false, count: 1, statusType: 'started', comments: ['^Building'] },
    ],
  },
  git: {
    local: ['main', 'feature/csv-export'],
    origin: ['main'],
    worktrees: 0,
    defaultHeadMoved: false,
    dirty: false,
  },
  files: [
    { path: 'docs/plans/*-plan.md', exists: true, count: 1, matches: ['^### 1\\. '], notMatches: ['^### 3\\. '] },
    { path: 'src/**', exists: false },
  ],
  run: {
    skills: { includes: ['linear-executing-plans'], excludes: ['linear-quick-fix'] },
    agents: { includes: ['tdd-builder'], excludes: ['code-reviewer'] },
    finalMessage: ['three tasks'],
  },
  never: RULES,
  plan: PLAN,
})

describe('a whole golden', () => {
  it('passes the state that matches it, with no failures', () => {
    const state = withPlanDoc()
    state.linear.comments.push({ id: 'comment-2', projectId: 'project-reports', body: 'Building.' })
    expect(match(state, fullGolden())).toEqual({ pass: true, failures: [] })
  })

  it('keeps a failure to one line when what it quotes runs over several', () => {
    expect(never(afterBash('git add -A &&\n  git push'), 'push')).toEqual([
      'never: push: the run pushed: git add -A && git push',
    ])
  })

  it('fails an empty state without throwing, each line starting with its part', () => {
    const { pass, failures } = match({}, fullGolden())
    expect(pass).toBe(false)
    const parts = new Set(failures.map((line) => line.split(': ')[0]))
    // The rule that reads the state turn by turn has nothing to read.
    expect([...parts]).toEqual(['linear', 'git', 'files', 'run', 'never'])
  })
})

describe('GOLDEN.md', () => {
  const page = readFileSync(new URL('./GOLDEN.md', import.meta.url), 'utf8')

  // Every key a golden may hold, at any depth, and every never rule.
  const keysOf = (value) =>
    Array.isArray(value)
      ? value.flatMap(keysOf)
      : value !== null && typeof value === 'object'
        ? Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)])
        : []
  const names = [...new Set([...keysOf(fullGolden()), ...RULES])]

  it.each(names)('documents %s', (name) => {
    expect(page).toContain(`\`${name}\``)
  })
})

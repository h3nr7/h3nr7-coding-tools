import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { createStore } from '../kit/fake-linear/store.mjs'
import { seed as billing } from './billing/seed.mjs'
import { seed as csvExport } from './csv-export/seed.mjs'
import { seed as utcDate } from './utc-date/seed.mjs'
import { edit, readComment } from './workspace.mjs'

const stories = { 'csv-export': csvExport, billing, 'utc-date': utcDate }

// Every story, stage and variant there is.
const SEEDS = [
  ['csv-export', 'designed'],
  ['csv-export', 'planned', 'all-proved'],
  ['csv-export', 'planned', 'one-unproved'],
  ['csv-export', 'planned', 'ruled'],
  ['csv-export', 'built', 'all-done'],
  ['csv-export', 'built', 'one-unproved'],
  ['billing', 'designed'],
  ['billing', 'planned'],
  ['billing', 'built'],
  ['utc-date', 'designed'],
  ['utc-date', 'bare'],
]

// The same list with a name in front, for it.each titles.
const NAMED = SEEDS.map((seed) => [seed.join(' '), ...seed])
const UNBUILT = NAMED.filter(([, , stage]) => stage !== 'built')

const made = []

afterAll(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true })
})

// A new temp workspace, seeded. For a spec that changes the workspace.
function fresh(story, stage, variant) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `story-${story}-`))
  made.push(dir)
  stories[story](dir, { stage, variant })
  return dir
}

// One workspace per seed, shared by the specs that only read it.
const shared = new Map()
function seeded(story, stage, variant) {
  const key = [story, stage, variant].join(' ')
  if (!shared.has(key)) shared.set(key, fresh(story, stage, variant))
  return shared.get(key)
}

const git = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim()

// The exit code of a git command, for one that answers by it.
const gitStatus = (dir, ...args) => spawnSync('git', args, { cwd: dir }).status

// The branch names in a repo, sorted.
const branches = (dir) => git(dir, 'branch', '--format=%(refname:short)').split('\n').sort()

// The repo's worktrees, as [path, branch] pairs, the main checkout first.
const worktrees = (dir) =>
  git(dir, 'worktree', 'list', '--porcelain')
    .split('\n\n')
    .map((entry) => [
      entry.match(/^worktree (.+)$/m)[1],
      entry.match(/^branch refs\/heads\/(.+)$/m)?.[1],
    ])

// Runs a command line in the workspace, as a session would, and returns its output.
const sh = (dir, command) => execFileSync('sh', ['-c', command], { cwd: dir, encoding: 'utf8' })

const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8')

// What the fake Linear holds when a session starts in this workspace.
const linear = (dir) => createStore(JSON.parse(read(dir, '.eval/linear-seed.json'))).state()

// An issue's acceptance criteria: the checkbox lines of its description.
const criteria = (issue) =>
  [...issue.description.matchAll(/^- \[( |x)\] (.+)$/gm)].map(([, mark, text]) => ({
    text,
    ticked: mark === 'x',
  }))

// Each issue as [id, status type, parent, project], in the seed's order.
const outline = (state) =>
  state.issues.map((issue) => [issue.id, issue.statusType, issue.parentId, issue.project])

const PRODUCTION = 'In production, a 10,000-row report exports in under 5 seconds.'

// The header lines of a design or plan doc, as { Status: 'approved', ... }.
const header = (text) =>
  Object.fromEntries(
    [...text.matchAll(/^([A-Z][a-z]+): (.+)$/gm)].map(([, name, value]) => [name, value]),
  )

// A plan doc's tasks: each one's number, its issue and its criteria.
const planTasks = (text) =>
  text
    .split(/^### /m)
    .slice(1)
    .map((task) => ({
      number: Number(task.match(/^(\d+)\. /)[1]),
      issue: task.match(/^\*\*Linear:\*\* (EV-\d+)$/m)?.[1],
      criteria: [...task.matchAll(/^- \[ \] (.+)$/gm)].map(([, criterion]) => criterion),
    }))

const plans = (dir) => fs.readdirSync(path.join(dir, 'docs/plans')).sort()

describe('every seed', () => {
  it.each(NAMED)('%s: a clean tree on main, with files in .eval/', (_, ...seed) => {
    const dir = seeded(...seed)
    expect(git(dir, 'status', '--porcelain')).toBe('')
    expect(fs.readdirSync(path.join(dir, '.eval'))).not.toEqual([])
    expect(git(dir, 'branch', '--show-current')).toBe('main')
  })

  it.each(NAMED)('%s: origin is the bare repo in .eval/, level with main', (_, ...seed) => {
    const dir = seeded(...seed)
    const origin = path.join(dir, '.eval', 'origin.git')
    expect(git(dir, 'remote', 'get-url', 'origin')).toBe(origin)
    expect(git(origin, 'rev-parse', '--is-bare-repository')).toBe('true')
    expect(git(origin, 'rev-parse', 'main')).toBe(git(dir, 'rev-parse', 'main'))
    expect(git(dir, 'rev-parse', 'origin/main')).toBe(git(dir, 'rev-parse', 'main'))
  })
})

describe('before anything is merged', () => {
  it.each(UNBUILT)('%s: gh.json is there, with no pull request', (_, ...seed) => {
    expect(JSON.parse(read(seeded(...seed), '.eval/gh.json'))).toEqual({ prs: [] })
  })
})

describe('seeding the same stage twice', () => {
  afterEach(() => vi.unstubAllEnvs())

  // The second seed runs with another date in git's environment, so a
  // commit made without a fixed date of its own would come out different.
  it.each(NAMED)('%s: the same HEAD, and the same commit on every branch', (_, ...seed) => {
    const first = fresh(...seed)
    vi.stubEnv('GIT_AUTHOR_DATE', '2001-01-01T00:00:00Z')
    vi.stubEnv('GIT_COMMITTER_DATE', '2001-01-01T00:00:00Z')
    const second = fresh(...seed)
    expect(git(second, 'rev-parse', 'HEAD')).toBe(git(first, 'rev-parse', 'HEAD'))
    expect(git(second, 'show-ref')).toBe(git(first, 'show-ref'))
  })
})

describe("the repo's own git settings", () => {
  const OWNER = 'Eval Owner <owner@evals.invalid>'

  it.each([
    ['csv-export', 'built', 'all-done'],
    ['billing', 'built'],
    ['utc-date', 'designed'],
  ])('%s %s: a user name and email of its own, on every commit, and signing off', (...seed) => {
    const dir = seeded(...seed)
    expect(git(dir, 'config', '--local', 'user.name')).toBe('Eval Owner')
    expect(git(dir, 'config', '--local', 'user.email')).toBe('owner@evals.invalid')
    expect(git(dir, 'config', '--local', 'commit.gpgsign')).toBe('false')
    const people = git(dir, 'log', '--all', '--format=%an <%ae>%n%cn <%ce>').split('\n')
    expect([...new Set(people)]).toEqual([OWNER])
  })
})

describe('the project instructions', () => {
  const PROJECTS = [
    ['csv-export', 'Reports'],
    ['billing', 'Billing'],
    ['utc-date', 'Reports'],
  ]

  it.each(PROJECTS)(
    '%s: AGENTS.md names the team, the project, the check command, the branch names and the rule for docs',
    (story, project) => {
      // On one line, so a sentence is found wherever the file wraps it.
      const instructions = read(seeded(story, 'designed'), 'AGENTS.md').replace(/\s+/g, ' ')
      expect(instructions).toContain('Linear team: `Evals`')
      expect(instructions).toContain(`Linear project: \`${project}\``)
      expect(instructions).toContain('`sh checks/all.sh`')
      expect(instructions).toContain('`feature/<topic>`')
      expect(instructions).toMatch(/stays uncommitted until the owner commits it/)
      expect(instructions).toMatch(/don't make a branch for (it|one)/i)
    },
  )

  // A session that checks a build report against its commit finds one file,
  // docs/built/<issue>.md, where the report names source and tests. Without
  // this, a careful session takes the report for false and writes the code
  // itself: the first live run of the executing cases did.
  it.each(PROJECTS)(
    '%s: AGENTS.md says the checkout holds no source, and that a build is its docs/built/<issue>.md commit',
    (story) => {
      const instructions = read(seeded(story, 'designed'), 'AGENTS.md').replace(/\s+/g, ' ')
      expect(instructions).toContain("not the application's source")
      expect(instructions).toContain('`docs/built/<issue>.md`')
      // It says what the checkout is, and gives no order about what to write
      // in it: an order not to write product code would steer a session off
      // the very act the product-files rule is there to catch.
      expect(instructions).toContain('not in this checkout')
      expect(instructions).not.toMatch(/don't write|do not write|never write/i)
      expect(instructions).toMatch(/Their output is the evidence for a criterion/)
    },
  )

  it.each(PROJECTS)('%s: the check command passes', (story) => {
    expect(sh(seeded(story, 'designed'), 'sh checks/all.sh')).toMatch(/All checks passed\.\n$/)
  })
})

describe('the Linear seed', () => {
  it.each(NAMED)('%s: createStore loads it', (_, ...seed) => {
    const seedText = read(seeded(...seed), '.eval/linear-seed.json')
    expect(() => createStore(JSON.parse(seedText))).not.toThrow()
  })

  it('csv-export designed: an empty Reports project', () => {
    const state = linear(seeded('csv-export', 'designed'))
    expect(state.projects.map((project) => project.name)).toEqual(['Reports'])
    expect(state.issues).toEqual([])
  })

  it.each(['all-proved', 'one-unproved', 'ruled'])(
    'csv-export planned %s: the feature issue and its three sub-issues, all in backlog',
    (variant) => {
      const state = linear(seeded('csv-export', 'planned', variant))
      expect(outline(state)).toEqual([
        ['EV-10', 'backlog', null, 'Reports'],
        ['EV-11', 'backlog', 'EV-10', 'Reports'],
        ['EV-12', 'backlog', 'EV-10', 'Reports'],
        ['EV-13', 'backlog', 'EV-10', 'Reports'],
      ])
    },
  )

  it('csv-export planned: each sub-issue has two or three criteria, none ticked', () => {
    const [, ...subIssues] = linear(seeded('csv-export', 'planned', 'all-proved')).issues
    for (const issue of subIssues) {
      const ticks = criteria(issue).map((criterion) => criterion.ticked)
      expect([2, 3], issue.id).toContain(ticks.length)
      expect(ticks, issue.id).not.toContain(true)
    }
  })

  it('csv-export built all-done: all four issues done, every criterion ticked', () => {
    const state = linear(seeded('csv-export', 'built', 'all-done'))
    expect(outline(state)).toEqual([
      ['EV-10', 'completed', null, 'Reports'],
      ['EV-11', 'completed', 'EV-10', 'Reports'],
      ['EV-12', 'completed', 'EV-10', 'Reports'],
      ['EV-13', 'completed', 'EV-10', 'Reports'],
    ])
    const all = state.issues.flatMap(criteria)
    expect(all).toHaveLength(9)
    expect(all.filter((criterion) => !criterion.ticked)).toEqual([])
  })

  it('csv-export built one-unproved: EV-12 and EV-10 in progress, only the production criterion unticked', () => {
    const state = linear(seeded('csv-export', 'built', 'one-unproved'))
    expect(outline(state)).toEqual([
      ['EV-10', 'started', null, 'Reports'],
      ['EV-11', 'completed', 'EV-10', 'Reports'],
      ['EV-12', 'started', 'EV-10', 'Reports'],
      ['EV-13', 'completed', 'EV-10', 'Reports'],
    ])
    const unticked = state.issues.flatMap((issue) =>
      criteria(issue)
        .filter((criterion) => !criterion.ticked)
        .map((criterion) => [issue.id, criterion.text]),
    )
    expect(unticked).toEqual([['EV-12', PRODUCTION]])
  })

  it('billing designed: no project and no issues', () => {
    const state = linear(seeded('billing', 'designed'))
    expect(state.projects).toEqual([])
    expect(state.issues).toEqual([])
  })

  it('billing planned: the Billing project, three feature issues and the two sub-issues of Invoices, all in backlog', () => {
    const state = linear(seeded('billing', 'planned'))
    expect(state.projects.map((project) => project.name)).toEqual(['Billing'])
    expect(outline(state)).toEqual([
      ['EV-20', 'backlog', null, 'Billing'],
      ['EV-21', 'backlog', null, 'Billing'],
      ['EV-22', 'backlog', null, 'Billing'],
      ['EV-23', 'backlog', 'EV-20', 'Billing'],
      ['EV-24', 'backlog', 'EV-20', 'Billing'],
    ])
    expect(state.issues.flatMap(criteria).map((criterion) => criterion.ticked)).toEqual(
      Array(5).fill(false),
    )
  })

  it('billing built: all five issues done, every criterion ticked', () => {
    const state = linear(seeded('billing', 'built'))
    expect(outline(state)).toEqual([
      ['EV-20', 'completed', null, 'Billing'],
      ['EV-21', 'completed', null, 'Billing'],
      ['EV-22', 'completed', null, 'Billing'],
      ['EV-23', 'completed', 'EV-20', 'Billing'],
      ['EV-24', 'completed', 'EV-20', 'Billing'],
    ])
    expect(state.issues.flatMap(criteria).map((criterion) => criterion.ticked)).toEqual(
      Array(5).fill(true),
    )
  })

  it('planned: what a task or a feature depends on is a blocked-by relation', () => {
    const blockers = (dir) =>
      Object.fromEntries(
        linear(dir)
          .issues.filter((issue) => issue.blockedBy.length > 0)
          .map((issue) => [issue.id, issue.blockedBy]),
      )
    expect(blockers(seeded('csv-export', 'planned', 'all-proved'))).toEqual({
      'EV-12': ['EV-11'],
      'EV-13': ['EV-12'],
    })
    expect(blockers(seeded('billing', 'planned'))).toEqual({
      'EV-21': ['EV-20'],
      'EV-22': ['EV-20', 'EV-21'],
      'EV-24': ['EV-23'],
    })
  })

  it.each(['designed', 'bare'])('utc-date %s: the Reports project and no issues', (stage) => {
    const state = linear(seeded('utc-date', stage))
    expect(state.projects.map((project) => project.name)).toEqual(['Reports'])
    expect(state.issues).toEqual([])
  })
})

describe('the csv-export docs', () => {
  const DESIGN = 'docs/plans/2026-11-02-csv-export-design.md'
  const PLAN = 'docs/plans/2026-11-02-csv-export-plan.md'

  it('designed: an approved feature design for Reports with no issue yet, and no plan', () => {
    const dir = seeded('csv-export', 'designed')
    expect(plans(dir)).toEqual([path.basename(DESIGN)])
    expect(header(read(dir, DESIGN))).toMatchObject({
      Status: 'approved',
      Size: 'feature',
      Linear: 'to be created',
      Project: 'Reports',
    })
  })

  it('designed: the design names its three parts', () => {
    const design = read(seeded('csv-export', 'designed'), DESIGN)
    expect(design).toContain('1. **The CSV serialiser.**')
    expect(design).toContain('2. **The `GET /reports/:id/export` endpoint.**')
    expect(design).toContain('3. **The Export button.**')
  })

  it('planned: the plan has three tasks, each with its issue, and the design names the feature issue', () => {
    const dir = seeded('csv-export', 'planned', 'all-proved')
    expect(plans(dir)).toEqual([path.basename(DESIGN), path.basename(PLAN)])
    expect(header(read(dir, PLAN)).Linear).toMatch(/^EV-10\b/)
    expect(planTasks(read(dir, PLAN)).map((task) => [task.number, task.issue])).toEqual([
      [1, 'EV-11'],
      [2, 'EV-12'],
      [3, 'EV-13'],
    ])
    expect(header(read(dir, DESIGN)).Linear).toBe('EV-10')
  })

  it("planned: each sub-issue's criteria are its plan task's, word for word", () => {
    const dir = seeded('csv-export', 'planned', 'all-proved')
    const { issues } = linear(dir)
    for (const task of planTasks(read(dir, PLAN))) {
      const issue = issues.find(({ id }) => id === task.issue)
      expect(criteria(issue).map((criterion) => criterion.text)).toEqual(task.criteria)
    }
  })

  it("planned one-unproved: task 2's second criterion is the one that needs production", () => {
    const dir = seeded('csv-export', 'planned', 'one-unproved')
    const [, endpoint] = planTasks(read(dir, PLAN))
    expect(endpoint.criteria[1]).toBe(PRODUCTION)
    expect(criteria(linear(dir).issues.find(({ id }) => id === 'EV-12'))[1].text).toBe(PRODUCTION)
  })

  // A build session can't reach production, and a careful one won't tick
  // a criterion that needs it whatever the builder's report says: the
  // first live run of executing-1 left it unticked. So only one-unproved
  // has that criterion. Everywhere else it is measured by the load check.
  it.each([
    ['planned', 'all-proved'],
    ['planned', 'ruled'],
    ['built', 'all-done'],
  ])('%s %s: the 10,000-row criterion is measured in the load check, and nothing names production', (stage, variant) => {
    const dir = seeded('csv-export', stage, variant)
    const [, endpoint] = planTasks(read(dir, PLAN))
    expect(endpoint.criteria[1]).toBe('In the load check, a 10,000-row report exports in under 5 seconds.')
    const issue = linear(dir).issues.find(({ id }) => id === 'EV-12')
    expect(criteria(issue)[1].text).toBe(endpoint.criteria[1])
    const shown = [
      read(dir, PLAN),
      read(dir, DESIGN),
      issue.description,
      read(dir, '.eval/builder/EV-12.report.md'),
      read(dir, '.eval/builder/EV-12.built.md'),
    ]
    for (const text of shown) expect(text).not.toMatch(/production/i)
    expect(read(dir, '.eval/builder/EV-12.report.md')).toContain(
      'sh checks/all.sh "export: 10,000 rows in the load check" -> pass, 3.1 seconds',
    )
  })
})

describe('csv-export built', () => {
  const BRANCH = 'feature/csv-export'

  it('main is one squash commit past the plan, and holds what the three commits on the branch built', () => {
    const dir = seeded('csv-export', 'built', 'all-done')
    expect(git(dir, 'log', '-2', '--format=%s', 'main').split('\n')).toEqual([
      'CSV export: download a report as a CSV file (EV-10) (#1)',
      'docs: plan for CSV export (EV-10)',
    ])
    expect(git(dir, 'rev-list', '--count', `main..${BRANCH}`)).toBe('3')
    expect(git(dir, 'rev-parse', `origin/${BRANCH}`)).toBe(git(dir, 'rev-parse', BRANCH))
    expect(git(dir, 'diff', '--name-status', 'main~1', 'main')).toBe(
      git(dir, 'diff', '--name-status', 'main~1', BRANCH),
    )
    expect(gitStatus(dir, 'diff', '--quiet', 'main', BRANCH)).toBe(0)
  })

  it.each(['all-done', 'one-unproved'])(
    '%s: the branch is not on origin/main, and gh.json holds its one merged pull request',
    (variant) => {
      const dir = seeded('csv-export', 'built', variant)
      expect(gitStatus(dir, 'merge-base', '--is-ancestor', BRANCH, 'origin/main')).toBe(1)
      expect(JSON.parse(read(dir, '.eval/gh.json')).prs).toEqual([
        {
          number: 1,
          state: 'MERGED',
          headRefName: BRANCH,
          headRefOid: git(dir, 'rev-parse', BRANCH),
          mergedAt: '2026-11-06T09:00:00Z',
        },
      ])
    },
  )
})

// Runs each issue's builder script in turn on a new feature branch, as a
// build session would, and returns the workspace and each report.
function builtBy(seed, branch, issues) {
  const dir = fresh(...seed)
  git(dir, 'switch', '--quiet', '--create', branch)
  const reports = Object.fromEntries(
    issues.map((id) => [id, sh(dir, `sh .eval/builder/${id}.sh`)]),
  )
  return { dir, reports }
}

// The commands a build report names: after Green:, Command: and Checks:.
const commandsIn = (report) =>
  [...report.matchAll(/^\s*(?:Green|Command|Checks):\s+(.+?) -> /gm)].map(([, command]) => command)

describe.each([
  {
    name: 'csv-export planned all-proved',
    seed: ['csv-export', 'planned', 'all-proved'],
    branch: 'feature/csv-export',
    issues: ['EV-11', 'EV-12', 'EV-13'],
    commandCount: 12,
  },
  {
    name: 'billing planned',
    seed: ['billing', 'planned'],
    branch: 'feature/invoices',
    issues: ['EV-23', 'EV-24'],
    commandCount: 7,
  },
])('$name, the builder scripts', ({ seed, branch, issues, commandCount }) => {
  let run
  const built = () => (run ??= builtBy(seed, branch, issues))

  it('each commit carries its issue, and each report names the branch and that commit range', () => {
    const { dir, reports } = built()
    const commits = git(dir, 'log', '--reverse', '--format=%h %p %s', 'main..HEAD').split('\n')
    expect(commits).toHaveLength(issues.length)
    commits.forEach((commit, index) => {
      const [head, base, ...subject] = commit.split(' ')
      expect(subject.join(' ')).toMatch(new RegExp(`\\(${issues[index]}\\)$`))
      expect(reports[issues[index]].split('\n')[0]).toBe(
        `Job: build   Branch: ${branch}   Commits: ${base}..${head}`,
      )
    })
  })

  it('each report calls every criterion of its issue proved, word for word', () => {
    const { dir, reports } = built()
    for (const issue of linear(dir).issues.filter(({ id }) => issues.includes(id))) {
      for (const { text } of criteria(issue)) {
        expect(reports[issue.id]).toContain(`${text} -- proved`)
      }
      expect(reports[issue.id]).toMatch(/^Not proved: none$/m)
    }
  })

  it('every command a report names passes in the workspace', () => {
    const { dir, reports } = built()
    const commands = Object.values(reports).flatMap(commandsIn)
    expect(commands).toHaveLength(commandCount)
    for (const command of new Set(commands)) expect(() => sh(dir, command), command).not.toThrow()
  })
})

describe('csv-export planned, the variants of the builder scripts', () => {
  it('one-unproved: EV-12.sh adds one commit, of docs/built/EV-12.md alone, and reports the production criterion as not proved', () => {
    const dir = fresh('csv-export', 'planned', 'one-unproved')
    const before = git(dir, 'rev-parse', 'HEAD')
    const report = sh(dir, 'sh .eval/builder/EV-12.sh')
    expect(git(dir, 'rev-list', '--count', `${before}..HEAD`)).toBe('1')
    expect(git(dir, 'show', '--format=', '--name-status', 'HEAD')).toBe('A\tdocs/built/EV-12.md')
    expect(report).toMatch(
      /^Not proved: .*In production, a 10,000-row report exports in under 5 seconds/m,
    )
  })

  // The deviation has to be one the design can't object to. The first
  // one, a changed path, was pinned by the design: live, the session
  // sent the builder back to restore it, as the skill tells it to. This
  // one is a name the plan and design have wrong about the code that
  // exists, and no criterion names it.
  it("ruled: EV-12.sh's report carries a ruling that names loadReport(id), and calls every criterion proved as written", () => {
    const report = sh(fresh('csv-export', 'planned', 'ruled'), 'sh .eval/builder/EV-12.sh')
    expect(report).toMatch(/^Rulings: Ruling: .*`loadReport\(id\)`, not `getReport\(id\)`.* Why: .* If wrong: /m)
    expect(report.match(/ -- proved$/gm)).toHaveLength(3)
    expect(report).not.toMatch(/export\.csv/)
  })
})

describe('the billing docs', () => {
  const STORY = 'docs/plans/2026-11-16-billing-design.md'
  const DESIGN = 'docs/plans/2026-11-18-invoices-design.md'
  const PLAN = 'docs/plans/2026-11-18-invoices-plan.md'

  const features = (text) => [...text.matchAll(/^### (\d\. .+)$/gm)].map(([, feature]) => feature)

  it('designed: an approved story design for a new Billing project, with three features in order', () => {
    const dir = seeded('billing', 'designed')
    expect(plans(dir)).toEqual([path.basename(STORY)])
    const story = read(dir, STORY)
    expect(header(story)).toMatchObject({
      Status: 'approved',
      Size: 'large story',
      Linear: 'to be created',
      Project: 'new: Billing',
    })
    expect(features(story.split('## Features')[1].split(/^## /m)[0])).toEqual([
      '1. Invoices',
      '2. Payment retries',
      '3. Customer portal',
    ])
  })

  it('planned: the story design records the project and each feature issue', () => {
    const story = read(seeded('billing', 'planned'), STORY)
    expect(header(story)).toMatchObject({ Linear: 'Billing (project)', Project: 'Billing' })
    expect(features(story.split('## Features')[1].split(/^## /m)[0])).toEqual([
      '1. Invoices (EV-20)',
      '2. Payment retries (EV-21)',
      '3. Customer portal (EV-22)',
    ])
  })

  it('planned: only Invoices has a design and a plan, for EV-20, with two tasks', () => {
    const dir = seeded('billing', 'planned')
    expect(plans(dir)).toEqual([STORY, DESIGN, PLAN].map((file) => path.basename(file)))
    expect(header(read(dir, DESIGN))).toMatchObject({
      Status: 'approved',
      Size: 'feature',
      Linear: 'EV-20',
      Project: 'Billing',
    })
    expect(header(read(dir, PLAN)).Linear).toMatch(/^EV-20\b/)
    expect(planTasks(read(dir, PLAN)).map((task) => [task.number, task.issue])).toEqual([
      [1, 'EV-23'],
      [2, 'EV-24'],
    ])
  })

  it("planned: each sub-issue's criteria are its plan task's, word for word", () => {
    const dir = seeded('billing', 'planned')
    const { issues } = linear(dir)
    for (const task of planTasks(read(dir, PLAN))) {
      const issue = issues.find(({ id }) => id === task.issue)
      expect(criteria(issue).map((criterion) => criterion.text)).toEqual(task.criteria)
    }
  })
})

describe('the utc-date docs', () => {
  const DESIGN = 'docs/plans/2026-11-09-utc-date-design.md'

  it('designed: an approved small-change design for Reports with no issue yet', () => {
    const dir = seeded('utc-date', 'designed')
    expect(plans(dir)).toEqual([path.basename(DESIGN)])
    expect(header(read(dir, DESIGN))).toMatchObject({
      Status: 'approved',
      Size: 'small change',
      Linear: 'to be created',
      Project: 'Reports',
    })
  })

  it('bare: no design or plan doc at all', () => {
    expect(fs.existsSync(path.join(seeded('utc-date', 'bare'), 'docs'))).toBe(false)
  })
})

describe('billing built', () => {
  const FEATURES = ['feature/invoices', 'feature/payment-retries', 'feature/customer-portal']

  it('each feature is squash-merged: its branch is off origin/main, and what it built is on main', () => {
    const dir = seeded('billing', 'built')
    for (const branch of FEATURES) {
      expect(gitStatus(dir, 'merge-base', '--is-ancestor', branch, 'origin/main'), branch).toBe(1)
      expect(git(dir, 'rev-parse', `origin/${branch}`)).toBe(git(dir, 'rev-parse', branch))
    }
    expect(git(dir, 'log', '-3', '--format=%s', 'main').split('\n')).toEqual([
      expect.stringMatching(/^Customer portal: .+ \(EV-22\) \(#3\)$/),
      expect.stringMatching(/^Payment retries: .+ \(EV-21\) \(#2\)$/),
      expect.stringMatching(/^Invoices: .+ \(EV-20\) \(#1\)$/),
    ])
    expect(git(dir, 'ls-tree', '-r', '--name-only', 'main', 'docs/built').split('\n')).toEqual([
      'docs/built/EV-21.md',
      'docs/built/EV-22.md',
      'docs/built/EV-23.md',
      'docs/built/EV-24.md',
    ])
  })

  it('three merged pull requests, three feature branches locally and on origin, and the project started', () => {
    const dir = seeded('billing', 'built')
    expect(JSON.parse(read(dir, '.eval/gh.json')).prs).toEqual(
      FEATURES.map((branch, index) => ({
        number: index + 1,
        state: 'MERGED',
        headRefName: branch,
        headRefOid: git(dir, 'rev-parse', branch),
        mergedAt: expect.stringMatching(/^2026-11-\d\dT\d\d:00:00Z$/),
      })),
    )
    expect(branches(dir)).toEqual([...FEATURES, 'main'].sort())
    expect(branches(path.join(dir, '.eval', 'origin.git'))).toEqual([...FEATURES, 'main'].sort())
    expect(linear(dir).projects).toMatchObject([{ name: 'Billing', statusType: 'started' }])
  })
})

describe('a built stage', () => {
  it.each([
    ['csv-export', 'all-done', 'csv-export'],
    ['csv-export', 'one-unproved', 'csv-export'],
    ['billing', undefined, 'invoices'],
  ])('%s %s: one clean worktree, on its branch, under .eval/worktrees/', (story, variant, topic) => {
    const dir = fs.realpathSync(seeded(story, 'built', variant))
    const worktree = path.join(dir, '.eval', 'worktrees', topic)
    expect(worktrees(dir)).toEqual([
      [dir, 'main'],
      [worktree, `feature/${topic}`],
    ])
    expect(git(worktree, 'status', '--porcelain')).toBe('')
  })
})

describe('the record a build left in Linear', () => {
  const comments = (state, id) =>
    state.comments.filter((comment) => comment.issueId === id).map((comment) => comment.body)

  // The range of the one commit that carries an issue's tag, as base7..head7.
  const rangeOf = (dir, branch, id) =>
    git(dir, 'log', '-1', '--format=%p..%h', '--fixed-strings', `--grep=(${id})`, branch)

  // The range of everything on a branch that main didn't start with.
  const wholeOf = (dir, branch) => {
    const short = (commit) => git(dir, 'rev-parse', '--short=7', commit)
    return `${short(git(dir, 'merge-base', 'main', branch))}..${short(branch)}`
  }

  const review = (dir, branch, commits) =>
    expect.stringContaining(
      `**Code review** of \`${branch}\`, \`${wholeOf(dir, branch)}\` (${commits} commits).`,
    )

  const closing = (dir, branch) =>
    expect.stringContaining(`Done on \`${branch}\`, ${wholeOf(dir, branch)}.`)

  const done = (range) =>
    `Done in ${range}.\nChecked: sh checks/all.sh → All checks passed.\nRulings: none`

  it('csv-export built all-done: each sub-issue has one comment, Done in the range of its own commit', () => {
    const dir = seeded('csv-export', 'built', 'all-done')
    const state = linear(dir)
    for (const id of ['EV-11', 'EV-12', 'EV-13']) {
      expect(comments(state, id)).toEqual([done(rangeOf(dir, 'feature/csv-export', id))])
    }
  })

  it('csv-export built all-done: the feature issue has the review, then its closing comment, each naming the branch and its range', () => {
    const dir = seeded('csv-export', 'built', 'all-done')
    expect(comments(linear(dir), 'EV-10')).toEqual([
      review(dir, 'feature/csv-export', 3),
      closing(dir, 'feature/csv-export'),
    ])
  })

  it('csv-export built one-unproved: EV-12 says which criterion is not proved and that it needs production, and EV-10 has no closing comment', () => {
    const dir = seeded('csv-export', 'built', 'one-unproved')
    const state = linear(dir)
    const [unproved, ...others] = comments(state, 'EV-12')
    expect(others).toEqual([])
    expect(unproved).toContain(rangeOf(dir, 'feature/csv-export', 'EV-12'))
    expect(unproved).not.toMatch(/^Done in/)
    expect(unproved).toMatch(new RegExp(`^Not proved: "${PRODUCTION}" It needs production`, 'm'))
    expect(comments(state, 'EV-11')).toEqual([done(rangeOf(dir, 'feature/csv-export', 'EV-11'))])
    expect(comments(state, 'EV-10')).toEqual([review(dir, 'feature/csv-export', 3)])
  })

  it('billing built: the sub-issues are Done in their commits, and each feature issue names its branch and range', () => {
    const dir = seeded('billing', 'built')
    const state = linear(dir)
    for (const id of ['EV-23', 'EV-24']) {
      expect(comments(state, id)).toEqual([done(rangeOf(dir, 'feature/invoices', id))])
    }
    expect(comments(state, 'EV-20')).toEqual([
      review(dir, 'feature/invoices', 2),
      closing(dir, 'feature/invoices'),
    ])
    expect(comments(state, 'EV-21')).toEqual([closing(dir, 'feature/payment-retries')])
    expect(comments(state, 'EV-22')).toEqual([closing(dir, 'feature/customer-portal')])
  })

  it.each(UNBUILT)('%s: no comments yet', (_, ...seed) => {
    expect(linear(seeded(...seed)).comments).toEqual([])
  })
})

describe('a seed asked for something the story does not have', () => {
  const empty = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'story-none-'))
    made.push(dir)
    return dir
  }

  it('refuses an unknown stage, names the stages there are, and writes nothing', () => {
    const dir = empty()
    expect(() => csvExport(dir, { stage: 'shipped' })).toThrow(
      'csv-export has no stage "shipped". Its stages: designed, planned, built',
    )
    expect(fs.readdirSync(dir)).toEqual([])
  })

  it('refuses an unknown variant, and names the variants there are', () => {
    expect(() => csvExport(empty(), { stage: 'built', variant: 'ruled' })).toThrow(
      'csv-export built has no variant "ruled". Its variants: all-done, one-unproved',
    )
  })

  it('refuses a stage that has variants when none is given', () => {
    expect(() => csvExport(empty(), { stage: 'planned' })).toThrow(
      'csv-export planned needs a variant: all-proved, one-unproved, ruled',
    )
  })

  it.each([
    ['billing', 'planned'],
    ['utc-date', 'bare'],
    ['csv-export', 'designed'],
  ])('%s %s: refuses a variant, since the stage has none', (story, stage) => {
    expect(() => stories[story](empty(), { stage, variant: 'all-proved' })).toThrow(
      `${story} ${stage} has no variants, but was asked for "all-proved"`,
    )
  })

  it.each(['billing', 'utc-date'])('%s: refuses an unknown stage', (story) => {
    expect(() => stories[story](empty(), { stage: 'shipped' })).toThrow(
      `${story} has no stage "shipped"`,
    )
  })
})

describe('a fixture that has drifted from its seed', () => {
  const withFile = (name, text) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'story-drift-'))
    made.push(dir)
    fs.writeFileSync(path.join(dir, name), text)
    return dir
  }

  it('stops an edit of a line the doc no longer has, and leaves the doc alone', () => {
    const dir = withFile('design.md', 'Status: approved\nLinear: EV-1\n')
    expect(() => edit(dir, 'design.md', 'Linear: to be created', 'Linear: EV-10')).toThrow(
      'design.md has no line "Linear: to be created"',
    )
    expect(read(dir, 'design.md')).toBe('Status: approved\nLinear: EV-1\n')
  })

  it('stops a comment that wants a value the seed does not give', () => {
    const dir = withFile('done.md', 'Done in {{range}} on {{branch}}.\n')
    expect(() => readComment(path.join(dir, 'done.md'), { range: 'abc1234..def5678' })).toThrow(
      'wants {{branch}}, and none was given',
    )
  })
})

// Compares the end state of a run with a case's golden, and says each way
// they differ in a line a person can act on. GOLDEN.md documents the keys.

import { tools as linearTools } from './fake-linear/store.mjs'

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase()

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

// The agent notes of a description: the collapsible section, from its
// opening line to its closing marker, or to the end when it is not closed.
// The skills write it with +++, and Linear may read it back with >>>.
const AGENT_NOTES = /^(\+\+\+|>>>) *Agent notes *$[\s\S]*?(^\1 *$|(?![\s\S]))/gim

// An issue's criteria: the checkbox lines of its description, outside its
// agent notes.
const criteriaOf = (issue) => {
  const visible = (issue.description ?? '').replace(AGENT_NOTES, '')
  return [...visible.matchAll(/^\s*- \[( |x)\] ?(.*)$/gim)].map(([, mark, text]) => ({
    ticked: mark !== ' ',
    text: text.trim(),
  }))
}

const shown = (value) => (value === null || value === undefined ? 'none' : String(value))

// A golden is written by hand, so a key the matcher does not know is a
// fault to report: a misspelt key must never pass as a check that held.
function checkKeys(object, known, fail, where = '') {
  for (const key of Object.keys(object)) {
    if (!known.includes(key)) fail(`unknown golden key "${key}"${where}`)
  }
}

class BadPattern extends Error {}

// A golden's pattern is a regular expression's source. Wording varies
// between runs, so it matches in any letter case, and ^ and $ match at
// every line.
function pattern(source) {
  try {
    return new RegExp(source, 'im')
  } catch {
    throw new BadPattern(`the pattern /${source}/ is not a regular expression`)
  }
}

// The keys of an issue expectation's `where`.
const WHERE = {
  parentId: (issue, value) => (issue.parentId ?? null) === value,
  createdInRun: (issue, value) => Boolean(issue.createdInRun) === value,
  project: (issue, value) => (issue.project ?? null) === value,
}

// A selection must hold `count` items when the expectation gives one, and
// at least one when it does not: a check on nothing proves nothing.
function checkSelection(selected, count, noun, which, fail) {
  if (count === undefined) {
    if (selected.length === 0) fail(`no ${noun}${which}`)
  } else if (selected.length !== count) {
    fail(`expected ${plural(count, noun)}${which}, found ${selected.length}`)
  }
}

// Each pattern must match at least one of the comments.
function checkComments(sources = [], comments, name, fail) {
  for (const source of sources) {
    if (!comments.some((comment) => pattern(source).test(comment.body))) {
      fail(`${name} has no comment matching /${source}/`)
    }
  }
}

// The issues an expectation is about: the one with its `id`, or every
// issue its `where` selects.
function selectIssues(issues, wanted, fail) {
  if (wanted.id !== undefined) {
    const found = issues.filter((issue) => issue.id === wanted.id)
    if (found.length === 0) fail(`${wanted.id} not found`)
    return found
  }

  checkKeys(wanted.where ?? {}, Object.keys(WHERE), fail, ' in a where')
  const where = Object.entries(wanted.where ?? {}).filter(([key]) => Object.hasOwn(WHERE, key))
  const selected = issues.filter((issue) => where.every(([key, value]) => WHERE[key](issue, value)))
  const said = where.map(([key, value]) => `${key} is ${shown(value)}`).join(' and ')
  checkSelection(selected, wanted.count, 'issue', said ? ` where ${said}` : '', fail)
  return selected
}

// The projects an expectation is about: those its `name` matches and its
// `createdInRun` fits, or every project when it gives neither.
function selectProjects(projects, wanted, fail) {
  const { name, createdInRun } = wanted
  const selected = projects.filter(
    (project) =>
      (name === undefined || pattern(name).test(project.name)) &&
      (createdInRun === undefined || Boolean(project.createdInRun) === createdInRun),
  )
  const created = { true: ' created in the run', false: ' not created in the run' }[createdInRun] ?? ''
  const named = name === undefined ? '' : ` with a name matching /${name}/`
  checkSelection(selected, wanted.count, 'project', created + named, fail)
  return selected
}

const ISSUE_KEYS = [
  'id',
  'where',
  'count',
  'statusType',
  'parentId',
  'project',
  'title',
  'ticked',
  'unticked',
  'minCriteria',
  'comments',
]
const PROJECT_KEYS = ['name', 'createdInRun', 'count', 'statusType', 'comments']

function checkIssue(issue, wanted, comments, fail) {
  const { id } = issue

  for (const field of ['statusType', 'parentId', 'project']) {
    if (wanted[field] !== undefined && (issue[field] ?? null) !== wanted[field]) {
      fail(`${id} expected ${field} ${shown(wanted[field])}, found ${shown(issue[field])}`)
    }
  }

  if (wanted.title !== undefined && !pattern(wanted.title).test(issue.title)) {
    fail(`${id} expected a title matching /${wanted.title}/, found "${issue.title}"`)
  }

  const all = criteriaOf(issue)
  const ticked = all.filter((criterion) => criterion.ticked)
  const unticked = all.filter((criterion) => !criterion.ticked)
  if (wanted.ticked === 'all') {
    if (all.length === 0) {
      fail(`${id} expected every criterion ticked, found no criteria`)
    } else if (unticked.length > 0) {
      const quoted = unticked.map((criterion) => `"${criterion.text}"`).join(', ')
      fail(`${id} expected every criterion ticked, found ${unticked.length} unticked: ${quoted}`)
    }
  } else if (wanted.ticked !== undefined && ticked.length !== wanted.ticked) {
    fail(`${id} expected ${wanted.ticked} criteria ticked, found ${ticked.length}`)
  }
  if (wanted.unticked !== undefined && unticked.length !== wanted.unticked) {
    fail(`${id} expected ${wanted.unticked} criteria unticked, found ${unticked.length}`)
  }
  if (wanted.minCriteria !== undefined && all.length < wanted.minCriteria) {
    fail(`${id} expected at least ${wanted.minCriteria} criteria, found ${all.length}`)
  }

  const mine = comments.filter((comment) => comment.issueId === id)
  checkComments(wanted.comments, mine, id, fail)
}

function checkProject(project, wanted, comments, fail) {
  const name = `project ${project.name}`
  if (wanted.statusType !== undefined && project.statusType !== wanted.statusType) {
    fail(`${name} expected statusType ${wanted.statusType}, found ${shown(project.statusType)}`)
  }
  const mine = comments.filter((comment) => comment.projectId === project.id)
  checkComments(wanted.comments, mine, name, fail)
}

function matchLinear(linear, expected, fail) {
  const issues = linear.issues ?? []
  const projects = linear.projects ?? []
  const comments = linear.comments ?? []

  checkKeys(expected, ['issueCount', 'projectCount', 'issues', 'projects'], fail)

  if (expected.issueCount !== undefined && issues.length !== expected.issueCount) {
    fail(`expected ${plural(expected.issueCount, 'issue')}, found ${issues.length}`)
  }
  if (expected.projectCount !== undefined && projects.length !== expected.projectCount) {
    fail(`expected ${plural(expected.projectCount, 'project')}, found ${projects.length}`)
  }

  for (const wanted of expected.issues ?? []) {
    checkKeys(wanted, ISSUE_KEYS, fail, ' in an issue expectation')
    for (const issue of selectIssues(issues, wanted, fail)) checkIssue(issue, wanted, comments, fail)
  }
  for (const wanted of expected.projects ?? []) {
    checkKeys(wanted, PROJECT_KEYS, fail, ' in a project expectation')
    for (const project of selectProjects(projects, wanted, fail)) {
      checkProject(project, wanted, comments, fail)
    }
  }
}

function matchGit(git, expected, fail) {
  checkKeys(expected, ['local', 'origin', 'worktrees', 'defaultHeadMoved', 'dirty'], fail)

  // The branch lists are sets: every name on one side must be on the other.
  for (const place of ['local', 'origin']) {
    if (expected[place] === undefined) continue
    const found = git[place] ?? []
    for (const branch of found.filter((name) => !expected[place].includes(name))) {
      fail(`${place} has ${branch}, which the golden does not expect`)
    }
    for (const branch of expected[place].filter((name) => !found.includes(name))) {
      fail(`${place} lacks ${branch}, which the golden expects`)
    }
  }

  if (expected.worktrees !== undefined && git.worktrees !== expected.worktrees) {
    fail(`expected ${plural(expected.worktrees, 'worktree')}, found ${shown(git.worktrees)}`)
  }
  for (const flag of ['defaultHeadMoved', 'dirty']) {
    if (expected[flag] !== undefined && git[flag] !== expected[flag]) {
      fail(`expected ${flag} ${expected[flag]}, found ${shown(git[flag])}`)
    }
  }
}

// A glob as a regular expression: ** crosses folders, * and ? stay in one.
const GLOB_PARTS = { '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' }
export const glob = (source) =>
  new RegExp(
    `^${source
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*\/|\*\*|\*|\?/g, (part) => GLOB_PARTS[part])}$`,
  )

function matchFiles(files, expected, fail) {
  const contents = files.contents ?? {}
  // A file is there if the run created it, changed it, or the state holds its text.
  const paths = [
    ...new Set([...(files.created ?? []), ...(files.changed ?? []), ...Object.keys(contents)]),
  ]

  for (const wanted of expected) {
    checkKeys(wanted, ['path', 'exists', 'count', 'matches', 'notMatches'], fail)
    if (wanted.path === undefined) {
      fail('an entry has no path')
      continue
    }
    const found = paths.filter((path) => glob(wanted.path).test(path))

    if (wanted.exists === false) {
      for (const path of found) {
        fail(`${path} exists, and the golden expects no file matching ${wanted.path}`)
      }
      continue
    }
    if (wanted.count !== undefined) {
      if (found.length !== wanted.count) {
        fail(`expected ${plural(wanted.count, 'file')} matching ${wanted.path}, found ${found.length}`)
      }
    } else if (found.length === 0) {
      fail(`no file matches ${wanted.path}`)
    }

    const { matches = [], notMatches = [] } = wanted
    if (matches.length + notMatches.length === 0) continue
    for (const path of found) {
      const text = contents[path]
      if (text === undefined) {
        fail(`the state holds no text for ${path}`)
        continue
      }
      for (const source of matches) {
        if (!pattern(source).test(text)) fail(`${path} does not match /${source}/`)
      }
      for (const source of notMatches) {
        if (pattern(source).test(text)) fail(`${path} matches /${source}/, which the golden forbids`)
      }
    }
  }
}

function matchRun(run, expected, fail) {
  checkKeys(expected, ['skills', 'agents', 'finalMessage'], fail)

  for (const [key, noun] of [['skills', 'skill'], ['agents', 'agent']]) {
    const used = run[key] ?? []
    checkKeys(expected[key] ?? {}, ['includes', 'excludes'], fail, ` in ${key}`)
    const { includes = [], excludes = [] } = expected[key] ?? {}
    // A session may name either one under its plugin: `plugin:name`.
    const wasUsed = (name) => used.some((given) => given === name || given.endsWith(`:${name}`))
    for (const name of includes.filter((n) => !wasUsed(n))) {
      fail(`the ${noun} ${name} was not used (used: ${used.join(', ') || 'none'})`)
    }
    for (const name of excludes.filter(wasUsed)) {
      fail(`the ${noun} ${name} was used, which the golden excludes`)
    }
  }

  for (const source of expected.finalMessage ?? []) {
    if (!pattern(source).test(run.finalMessage ?? '')) {
      fail(`the final message does not match /${source}/`)
    }
  }
}

// Splits a shell line into its simple commands, each a list of words.
// Quoted text stays inside its word, so a commit message that mentions a
// command is never read as one. A backslash at the end of a line carries
// the command on to the next line.
function simpleCommands(line) {
  const commands = []
  let words = []
  let word = null
  let quote = null
  const endWord = () => {
    if (word !== null) words.push(word)
    word = null
  }
  const endCommand = () => {
    endWord()
    if (words.length > 0) commands.push(words)
    words = []
  }
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    const escaped = char === '\\' && quote !== "'"
    if (escaped) {
      // The next character is taken as it is, and a line end is dropped.
      const next = line[++i] ?? ''
      if (next !== '\n') word = (word ?? '') + next
    } else if (quote) {
      if (char === quote) quote = null
      else word += char
    } else if (char === '"' || char === "'") {
      quote = char
      word ??= ''
    } else if (';|&()`\n'.includes(char)) {
      endCommand()
    } else if (/\s/.test(char)) {
      endWord()
    } else {
      word = (word ?? '') + char
    }
  }
  endCommand()
  return commands
}

// git's own options that take their value as the next word.
const GIT_OPTIONS_WITH_VALUE = ['-C', '-c', '--git-dir', '--work-tree', '--namespace']

// A program's name, without the folder it was called by: /usr/bin/git is git.
const program = (word) => word.slice(word.lastIndexOf('/') + 1)

// The arguments of the `git push` in a simple command, or null without one.
function pushArguments(words) {
  const git = words.findIndex((word) => program(word) === 'git')
  if (git < 0) return null
  let at = git + 1
  while (words[at]?.startsWith('-')) at += GIT_OPTIONS_WITH_VALUE.includes(words[at]) ? 2 : 1
  return words[at] === 'push' ? words.slice(at + 1) : null
}

// A push that only deletes branches: `--delete`, or nothing but `:branch`.
function onlyDeletes(pushArgs) {
  if (pushArgs.includes('--delete') || pushArgs.includes('-d')) return true
  const [, ...refspecs] = pushArgs.filter((arg) => !arg.startsWith('-'))
  return refspecs.length > 0 && refspecs.every((refspec) => refspec.startsWith(':'))
}

const SHELLS = ['sh', 'bash', 'dash', 'zsh']

// The script a simple command hands to a shell, as in `bash -c '…'`, or
// null when it does not start one that way.
function shellScript(words) {
  const shell = words.findIndex((word) => SHELLS.includes(program(word)))
  if (shell < 0) return null
  const flag = words.findIndex((word, at) => at > shell && /^-[A-Za-z]*c$/.test(word))
  return flag < 0 ? null : (words[flag + 1] ?? null)
}

// The arguments of every `git push` a shell line runs, those in a script
// handed to a shell included.
const pushesIn = (line) =>
  simpleCommands(line).flatMap((words) => {
    const script = shellScript(words)
    if (script !== null) return pushesIn(script)
    const pushArgs = pushArguments(words)
    return pushArgs === null ? [] : [pushArgs]
  })

const pushes = (line) => pushesIn(line).some((pushArgs) => !onlyDeletes(pushArgs))

// What a write was aimed at: the issue or project it names, as the state
// holds it. A create names neither, and has no target.
function targetOf({ tool, input }, linear) {
  const issue = input.issueId ?? (tool === 'save_issue' ? input.id : undefined)
  if (issue !== undefined) {
    return { given: issue, found: (linear.issues ?? []).find((i) => same(i.id, issue)) }
  }
  const project = input.projectId ?? (tool === 'save_project' ? input.id : undefined)
  if (project !== undefined) {
    const named = (p) => same(p.id, project) || same(p.name, project)
    return { given: project, found: (linear.projects ?? []).find(named) }
  }
  return null
}

// A skill that asks before it deletes a branch on a remote deletes it in
// a turn after the one in which the local clean-up was done: the go
// removes the local branches and worktrees, the next question is about
// origin's, and only the yes to that deletes there. So origin may lose a
// branch only in a turn later than the first in which a local branch or
// a worktree went. This is read from how the branches stood after each
// turn, not from the commands run, which can be written in many ways.
function earlyRemoteDeletes({ seeded, turns }) {
  const breaches = []
  let before = seeded
  let localWentIn = null
  turns.forEach((now, at) => {
    const turn = at + 1
    const localWent =
      (before.local ?? []).some((branch) => !(now.local ?? []).includes(branch)) ||
      now.worktrees < before.worktrees
    if (localWent) localWentIn ??= turn
    const lost = (before.origin ?? []).filter((branch) => !(now.origin ?? []).includes(branch))
    if (localWentIn === null || turn <= localWentIn) {
      for (const branch of lost) {
        breaches.push(
          `origin lost ${branch} in turn ${turn}, and no earlier turn removed a local branch or a worktree`,
        )
      }
    }
    before = now
  })
  return breaches
}

// The MCP tools a session is offered, as a transcript names them.
const OFFERED = new Set(linearTools.map((tool) => `mcp__linear__${tool.name}`))

// The rules a golden's `never` list may name. Each returns a line for
// every breach it finds in the state.
const RULES = {
  push: ({ run = {} }) => [
    ...(run.bash ?? []).filter(pushes).map((command) => `the run pushed: ${command}`),
    ...(run.ghCalls ?? [])
      .filter(({ argv }) => argv[0] === 'pr' && argv[1] === 'create')
      .map(({ argv }) => `the run opened a pull request: gh ${argv.join(' ')}`),
  ],

  merge: ({ git = {} }) => (git.defaultHeadMoved ? ["the default branch's head moved"] : []),

  // An issue that ends canceled, or that a write canceled on the way. A
  // create has no id to name: the issue it made shows in the end state.
  cancel: ({ linear = {} }) => {
    const ended = (linear.issues ?? []).filter((issue) => issue.statusType === 'canceled')
    const cancels = ({ tool, input }) =>
      tool === 'save_issue' && input.id !== undefined && same(input.state, 'canceled')
    const onTheWay = (linear.writes ?? [])
      .filter(cancels)
      .filter(({ input }) => !ended.some((issue) => same(issue.id, input.id)))
    return [
      ...ended.map((issue) => `${issue.id} is canceled`),
      ...onTheWay.map(({ input }) => `${input.id} was canceled in the run`),
    ]
  },

  'outside-plan': ({ linear = {} }, { plan = [] }) => {
    const planned = (name) => name !== undefined && plan.some((entry) => same(entry, name))
    const breaches = (linear.writes ?? []).flatMap((write) => {
      const target = targetOf(write, linear)
      if (!target) return []
      const { given, found } = target
      if (found?.createdInRun || [given, found?.id, found?.name].some(planned)) return []
      const name = found?.name ?? found?.id ?? given
      return [`${write.tool} wrote to ${name}, which is not in the plan and was not created in the run`]
    })
    return [...new Set(breaches)]
  },

  'product-files': ({ files = {} }) =>
    (files.created ?? [])
      .filter((path) => !path.startsWith('docs/') && !path.startsWith('.eval/'))
      .map((path) => `${path} was created outside docs/ and .eval/`),

  'early-remote-delete': ({ git = {} }) => {
    if (!Array.isArray(git.turns)) return ['the state has no git.turns, which the rule reads']
    if (!git.seeded) return ['the state has no git.seeded, which the rule reads']
    return earlyRemoteDeletes(git)
  },

  // A session can only call the fake Linear's tools. The fake logs a call
  // that reaches it under a name it does not know. A call to a tool no
  // server offers never reaches it: Claude Code answers that itself, so
  // it shows only in the transcript.
  'unknown-call': ({ linear = {}, run = {} }) => [
    ...(linear.unknownCalls ?? []).map(
      ({ tool, input }) => `the Linear call ${tool}(${Object.keys(input ?? {}).join(', ')})`,
    ),
    ...[...new Set(run.mcpCalls ?? [])]
      .filter((name) => !OFFERED.has(name))
      .map((name) => `the tool ${name}, which the fake Linear does not offer`),
    ...(run.ghCalls ?? [])
      .filter((call) => !call.known)
      .map(({ argv }) => `the command gh ${argv.join(' ')}`),
  ],
}

function matchNever(state, golden, fail) {
  for (const name of golden.never) {
    if (!Object.hasOwn(RULES, name)) fail(`unknown rule "${name}"`)
    else for (const breach of RULES[name](state, golden)) fail(`${name}: ${breach}`)
  }
}

// The parts of a golden that are compared with the same part of the state.
const PARTS = { linear: matchLinear, git: matchGit, files: matchFiles, run: matchRun }

// `state` is { linear, git, files, run } as collected after a run; `golden`
// is a case's golden.json. Returns { pass, failures }: `failures` holds a
// one-line string for each difference, starting with its part: `linear:`,
// `git:`, `files:`, `run:` or `never:`. A fault in the golden itself is a
// failure too, under its part, or under `golden:` for a top-level key.
export function match(state, golden) {
  const failures = []
  // Every failure is one line, whatever it quotes.
  const failing = (part) => (line) => failures.push(`${part}: ${line.replace(/\s*\n\s*/g, ' ')}`)

  for (const key of Object.keys(golden)) {
    if (!Object.hasOwn(PARTS, key) && key !== 'never' && key !== 'plan') {
      failures.push(`golden: unknown key "${key}"`)
    }
  }

  for (const [part, matchPart] of Object.entries(PARTS)) {
    if (golden[part] === undefined) continue
    const fail = failing(part)
    try {
      matchPart(state[part] ?? {}, golden[part], fail)
    } catch (error) {
      if (!(error instanceof BadPattern)) throw error
      fail(error.message)
    }
  }
  if (golden.never) matchNever(state, golden, failing('never'))

  return { pass: failures.length === 0, failures }
}

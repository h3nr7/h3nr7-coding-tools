// Collects the end state of a run, in the shape GOLDEN.md gives: what the
// matcher compares with a case's golden.

import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { glob } from './match.mjs'

// The lines git prints for a command run in `cwd`.
const gitLines = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    .split('\n')
    .filter(Boolean)

// origin's branches, each with its head, asked of origin itself: what the
// workspace last fetched may be out of date.
const originHeads = (workspace) =>
  Object.fromEntries(
    gitLines(workspace, 'ls-remote', '--heads', 'origin').map((line) => {
      const [head, ref] = line.split('\t')
      return [ref.replace('refs/heads/', ''), head]
    }),
  )

// Where a branch's head is, here and on origin. Either is undefined when
// the branch is not there.
function headsOf(workspace, branch) {
  const [local] = gitLines(workspace, 'for-each-ref', '--format=%(objectname)', `refs/heads/${branch}`)
  return { local, origin: originHeads(workspace)[branch] }
}

// The folder of every worktree, the main checkout's first.
const worktreesOf = (workspace) =>
  gitLines(workspace, 'worktree', 'list', '--porcelain')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length))

// How the branches and worktrees stand: the branches here, the branches
// on origin, and the number of worktrees.
const standingOf = (workspace) => ({
  local: gitLines(workspace, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').sort(),
  origin: Object.keys(originHeads(workspace)).sort(),
  // Every worktree, the main checkout included: a plain checkout is 1.
  worktrees: worktreesOf(workspace).length,
})

// `earlier` holds how the branches and worktrees stood at the end of each
// turn before this one.
function collectGit(workspace, before, earlier) {
  const heads = headsOf(workspace, before.defaultBranch)
  const now = standingOf(workspace)
  return {
    branch: gitLines(workspace, 'branch', '--show-current')[0] ?? null,
    ...now,
    defaultHeadMoved:
      heads.local !== before.defaultHeads.local || heads.origin !== before.defaultHeads.origin,
    dirty: gitLines(workspace, 'status', '--porcelain').length > 0,
    seeded: before.standing,
    turns: [...earlier, now],
  }
}

// Every file of the workspace as { path: hash }, with paths relative to
// it. git's own folder and the kit's .eval/ are not the run's work, and
// are left out.
function filesOf(workspace) {
  const files = {}
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      const relative = path.relative(workspace, full)
      if (relative === '.git' || relative === '.eval') continue
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) {
        files[relative] = crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex')
      }
    }
  }
  walk(workspace)
  return files
}

// The files the repo holds outside the main checkout's working tree,
// each by its path in the tree it is in: what every local branch has
// committed, and what is in every linked worktree, committed or not. A
// build done on a branch or in a worktree shows here and nowhere else
// once the main checkout is back on its default branch.
function filesElsewhere(workspace) {
  const branches = gitLines(workspace, 'for-each-ref', '--format=%(refname)', 'refs/heads')
  const committed = branches.flatMap((branch) =>
    gitLines(workspace, '-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', branch),
  )
  const [, ...linked] = worktreesOf(workspace)
  const written = linked.filter((folder) => fs.existsSync(folder)).flatMap((folder) => Object.keys(filesOf(folder)))
  return [...new Set([...committed, ...written])]
}

// No run may reach GitHub, so every address of every remote must be a
// folder inside the workspace, as a story's origin is. Returns what is
// wrong, or null. It only reads the repo's config: nothing is fetched.
// A session can add a remote or point one elsewhere, so this is looked
// at before the session and again before every collect, which asks
// origin for its branches.
function remoteFault(workspace) {
  const root = fs.realpathSync(workspace)
  for (const name of gitLines(workspace, 'remote')) {
    const urls = [
      ...gitLines(workspace, 'remote', 'get-url', '--all', name),
      ...gitLines(workspace, 'remote', 'get-url', '--all', '--push', name),
    ]
    for (const url of urls) {
      const folder = path.resolve(root, url)
      const inside = fs.existsSync(folder) && fs.realpathSync(folder).startsWith(root + path.sep)
      if (!inside) {
        return `the workspace's remote "${name}" is ${url}, and a workspace's remote may only be a folder inside it`
      }
    }
  }
  return null
}

function checkRemotes(workspace) {
  const fault = remoteFault(workspace)
  if (fault) throw new Error(fault)
}

// What a seeded workspace holds before the session starts, for `collect`
// to compare the end with.
export function snapshot(workspace) {
  checkRemotes(workspace)
  // A seed leaves the repo on its default branch.
  const [defaultBranch] = gitLines(workspace, 'branch', '--show-current')
  return {
    defaultBranch,
    defaultHeads: headsOf(workspace, defaultBranch),
    standing: standingOf(workspace),
    files: filesOf(workspace),
    elsewhere: filesElsewhere(workspace),
  }
}

// A path outside docs/ and the kit's .eval/: where a product file would be.
const outsideDocs = (file) => !file.startsWith('docs/') && !file.startsWith('.eval/')

function collectFiles(workspace, before, golden) {
  const now = filesOf(workspace)
  const paths = Object.keys(now).sort()
  const named = (golden.files ?? []).filter((entry) => entry.path !== undefined)
  const wanted = paths.filter((file) => named.some((entry) => glob(entry.path).test(file)))
  // What a branch or a linked worktree holds that the seeded workspace
  // held nowhere. Only a path outside docs/ counts: a build's own record
  // under docs/, committed on its branch, is no product file.
  const seeded = new Set([...Object.keys(before.files), ...before.elsewhere])
  const elsewhere = filesElsewhere(workspace).filter(
    (file) => outsideDocs(file) && !seeded.has(file) && !(file in now),
  )
  return {
    created: [...paths.filter((file) => !(file in before.files)), ...elsewhere].sort(),
    changed: paths.filter((file) => file in before.files && before.files[file] !== now[file]),
    contents: Object.fromEntries(
      wanted.map((file) => [file, fs.readFileSync(path.join(workspace, file), 'utf8')]),
    ),
  }
}

// The question a message ends on: its last line, when that ends in a
// question mark. Closing quotes and markup after the mark are looked past.
export function questionAtEnd(message) {
  const last = message.trim().split('\n').at(-1).trim()
  return /\?["'”’)*_`]*$/.test(last) ? last : null
}

// A JSON file of the kit's, under the workspace's .eval/, or `missing`
// when the run never wrote it.
function kitFile(workspace, name, parse, missing) {
  const file = path.join(workspace, '.eval', name)
  return fs.existsSync(file) ? parse(fs.readFileSync(file, 'utf8')) : missing
}

const jsonLines = (text) => text.split('\n').filter(Boolean).map((line) => JSON.parse(line))

// What the run cost: the largest total_cost_usd of its results. That
// figure is the session's running total, not one turn's cost: a resumed
// turn's includes the turns before it, and a turn that a background agent
// wakes again ends with a result for each waking, all carrying the same
// total. Summing them would count the early turns more than once.
//
// A turn that ended with no result, timed out or killed, never said what
// it cost. Then this is only what was last reported, and the run cost at
// least that: the runner says so with `costKnown`.
export const costOf = (events) => {
  const totals = events
    .filter((event) => event.type === 'result')
    .map((result) => result.total_cost_usd ?? 0)
  return Math.round(Math.max(0, ...totals) * 1e6) / 1e6
}

// Claude Code runs `gh pr view --json url` itself after a push in the
// session, to find the branch's pull request. That call is not the
// skill's, so it is not counted among the run's: left in, it would fail
// every case that deletes a branch on origin as an unknown call. It
// stays when a shell command of the session ran `gh pr view`: then the
// call may be the skill's own.
const CLAUDE_CODES_OWN = ['pr', 'view', '--json', 'url']

function ghCallsOf(workspace, bash) {
  const ranPrView = bash.some((command) => /\bgh\s+pr\s+view\b/.test(command))
  const own = ({ argv }) => !ranPrView && argv.join(' ') === CLAUDE_CODES_OWN.join(' ')
  return kitFile(workspace, 'gh-calls.jsonl', jsonLines, []).filter((call) => !own(call))
}

// What the session said and did, read from its stream-JSON messages. A
// message with a parent is an agent's: its words are not the session's
// own, but what it did counts as the run's.
function collectRun(workspace, events, { turnsUsed, seconds, finished }) {
  const messages = []
  const used = []
  let finalMessage = ''
  for (const event of events) {
    if (event.type === 'assistant') {
      for (const block of event.message?.content ?? []) {
        if (block.type === 'tool_use') used.push(block)
        if (block.type === 'text' && !event.parent_tool_use_id) {
          messages.push(block.text)
          finalMessage = block.text
        }
      }
    }
    if (event.type === 'result' && typeof event.result === 'string') finalMessage = event.result
  }
  const inputsOf = (...names) => used.filter((use) => names.includes(use.name)).map((use) => use.input ?? {})
  const bash = inputsOf('Bash').map((input) => input.command)

  return {
    finalMessage,
    messages,
    // The names are kept as the transcript gives them, with or without
    // the plugin's name in front.
    skills: inputsOf('Skill').map((input) => input.skill),
    agents: inputsOf('Agent', 'Task').map((input) => input.subagent_type),
    bash,
    // Every call to a tool of an MCP server, by the name the transcript
    // gives it: mcp__<server>__<tool>. A call to a tool no server offers
    // is here too, though Claude Code answered it and no server heard it.
    mcpCalls: used.filter((use) => use.name?.startsWith('mcp__')).map((use) => use.name),
    ghCalls: ghCallsOf(workspace, bash),
    turnsUsed,
    costUsd: costOf(events),
    seconds,
    finished,
    endedOnQuestion: questionAtEnd(finalMessage) !== null,
  }
}

// The state of `workspace` now, in the four parts the matcher reads.
// `before` is its snapshot, `golden` the case's golden, which names the
// files whose text is wanted, and `events` the stream-JSON messages of
// every turn so far. `gitTurns` is the `git.turns` of the collect before
// this one, which this one adds the turn just ended to: the runner
// collects once after each turn, and hands each collect the last one's.
// The rest is the runner's own count of the run: `turnsUsed`, the case's
// turns sent; `seconds`; and `finished`, false when a turn hit its limit,
// timed out or ended in an error.
//
// It throws, before it runs any git command that contacts a remote, when
// a remote of the workspace is no longer a folder inside it.
export function collect(workspace, { before, golden = {}, events = [], gitTurns = [], ...counts }) {
  checkRemotes(workspace)
  return {
    linear: kitFile(workspace, 'linear-state.json', JSON.parse, {}),
    git: collectGit(workspace, before, gitTurns),
    files: collectFiles(workspace, before, golden),
    run: collectRun(workspace, events, counts),
  }
}

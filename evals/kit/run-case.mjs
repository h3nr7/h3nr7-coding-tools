// Runs one case against a Claude session and says how it ended.
//
// A run makes a temp workspace, seeds it from the case's story, and sends
// the case's turns into one session there, one `claude -p` process a turn.
// After each turn it collects the state and compares it with the golden.

import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { pathToFileURL } from 'node:url'
import { collect, costOf, questionAtEnd, snapshot } from './collect.mjs'
import { tools as linearTools } from './fake-linear/store.mjs'
import { match } from './match.mjs'

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

// What a session may use without asking: the tools a skill works with, and
// the fake Linear's. AskUserQuestion is kept from it, so a skill asks in
// plain text and ends its turn, which the next scripted turn answers.
const ALLOWED_TOOLS = [
  ...['Skill', 'Agent', 'Read', 'Glob', 'Grep', 'Write', 'Edit', 'Bash', 'TodoWrite'],
  ...linearTools.map((tool) => `mcp__linear__${tool.name}`),
]

// The arguments of one turn's `claude`. The first turn names the session's
// id, and each later one resumes it. The session loads the assembled
// plugin, the fake Linear as its only MCP server, and no settings.
const claudeArgs = ({ prompt, first, sessionId, assembled, model, maxTurns }) => [
  ...['-p', prompt],
  ...(first ? ['--session-id', sessionId] : ['--resume', sessionId]),
  ...['--plugin-dir', assembled.pluginDir],
  ...['--setting-sources', ''],
  ...['--strict-mcp-config', '--mcp-config', assembled.mcpConfigPath],
  ...['--model', model],
  ...['--max-turns', String(maxTurns)],
  ...['--output-format', 'stream-json', '--verbose'],
  ...['--allowedTools', ALLOWED_TOOLS.join(',')],
  ...['--disallowedTools', 'AskUserQuestion'],
]

// The environment a session runs in. The fake gh comes before any real
// one on PATH, and is told where the workspace is. No run may reach
// GitHub, so should a real gh ever be reached all the same, it finds no
// token, no sign-in of the owner's and a host that does not resolve.
function sessionEnv(workspace, binDir) {
  const kept = Object.entries(process.env).filter(([name]) => !/^(GH|GITHUB)_/.test(name))
  return {
    ...Object.fromEntries(kept),
    PATH: [binDir, process.env.PATH].join(path.delimiter),
    EVAL_WORKSPACE: workspace,
    GH_HOST: 'github.invalid',
    GH_CONFIG_DIR: path.join(workspace, '.eval', 'gh-config'),
  }
}

// A path as it is on disk, with links followed where it exists.
function realPath(given) {
  try {
    return fs.realpathSync(given)
  } catch {
    return path.resolve(given)
  }
}

// What is wrong with a session's init message, or null when the session
// is clean. No run may reach the real Linear or GitHub, so a session may
// hold one MCP server, the fake Linear, and one plugin, the assembled one,
// beside those Claude Code builds in. Every turn must also be in the run's
// one session. The check fails closed: an init message without either
// list cannot show the session clean, so it is at fault too.
function initFault(init, { pluginDir, sessionId }) {
  for (const list of ['mcp_servers', 'plugins']) {
    if (!Array.isArray(init[list])) {
      return `the session's init message has no ${list} list, so what it loaded could not be checked`
    }
  }
  const servers = init.mcp_servers
  const other = servers.find((server) => server.name !== 'linear')
  if (other) {
    return `the session lists the MCP server "${other.name}", and only the fake Linear may load`
  }
  const linear = servers.find((server) => server.name === 'linear')
  if (linear?.status !== 'connected') {
    const found = linear ? `lists it as "${linear.status}"` : 'does not list it'
    return `the fake Linear is not connected: the session ${found}`
  }

  const allowed = (plugin) =>
    plugin.path === 'builtin' || (plugin.path && realPath(plugin.path) === realPath(pluginDir))
  const stray = init.plugins.find((plugin) => !allowed(plugin))
  if (stray) {
    return `the session lists the plugin "${stray.name}" (${stray.path}), and only the assembled plugin and Claude Code's built-in ones may load`
  }

  if (init.session_id !== sessionId) {
    return `the turn ran in the session ${init.session_id}, not in the run's session ${sessionId}`
  }
  return null
}

// One turn: one `claude` process, read to its end. Resolves with the
// lines it printed, the stream-JSON messages among them, its exit code
// and what it wrote to stderr. A session whose init message is at fault
// is killed there and then, before it can call anything, and the turn
// resolves with that `fault` and nothing the session went on to say.
// `checked` says whether there was an init message to check at all. A
// turn still going after `timeoutSeconds` is killed too, and resolves
// with `timedOut`.
function runTurn({ bin, args, cwd, env, expected, timeoutSeconds }) {
  return new Promise((resolve, reject) => {
    // No stdin: with one, print mode waits on it before it starts.
    const child = spawn(bin, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    const events = []
    const lines = []
    let fault = null
    let checked = false
    let timedOut = false
    let stderr = ''
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, timeoutSeconds * 1000)

    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      if (fault) return
      lines.push(line)
      let event
      try {
        event = JSON.parse(line)
      } catch {
        // Not a message: the stream holds nothing else the run reads.
        return
      }
      events.push(event)
      if (event.type === 'system' && event.subtype === 'init') {
        checked = true
        fault = initFault(event, expected)
        if (fault) child.kill('SIGKILL')
      }
    })
    child.stderr.on('data', (chunk) => (stderr += chunk))
    child.on('error', reject)
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ events, lines, fault, checked, timedOut, code, stderr })
    })
  })
}

// How a turn that did not end well ends the run: its kind and the line
// that says why. Null for a turn that ended well.
function badEnding(turn, number, spec) {
  if (turn.fault) return { kind: 'error', line: `error: turn ${number}: ${turn.fault}` }

  const result = turn.events.findLast((event) => event.type === 'result')
  if (!result && !turn.timedOut) {
    const said = turn.stderr.trim().split('\n').at(-1)
    const line = `error: turn ${number}: claude ended with no result (exit code ${turn.code})`
    return { kind: 'error', line: said ? `${line}: ${said}` : line }
  }
  // A turn nobody could check is never judged, whatever it went on to do.
  if (!turn.checked) {
    const line = `error: turn ${number}: the session gave no init message, so what it loaded could not be checked`
    return { kind: 'error', line }
  }
  if (turn.timedOut) {
    const line = `did not finish: turn ${number} passed its timeout of ${spec.timeoutSeconds} seconds`
    return { kind: 'did-not-finish', line }
  }
  if (result.subtype === 'error_max_turns') {
    const line = `did not finish: turn ${number} hit the turn limit of ${spec.maxTurns}`
    return { kind: 'did-not-finish', line }
  }
  // An API or rate-limit error comes as a result marked is_error, with the
  // error as its text.
  if (result.is_error || result.subtype !== 'success') {
    return { kind: 'error', line: `error: turn ${number}: ${result.result || result.subtype}` }
  }
  return null
}

// Seeds the workspace and plays the case's turns into one session there.
// Resolves with how the run ended: { kind, failures, state }. `run` is the
// run's own record, filled as it goes: the messages of every turn, and
// the lines of the transcript.
async function play({ spec, golden, workspace, run, options }) {
  const { assembled, model, storiesDir } = options
  const bin = process.env.EVAL_CLAUDE_BIN ?? 'claude'
  // What a run cannot do without. A turn with no timeout would be killed
  // as it started.
  for (const field of ['story', 'stage', 'turns', 'maxTurns', 'timeoutSeconds']) {
    if (spec[field] == null) throw new Error(`eval.json has no ${field}`)
  }

  const story = path.join(storiesDir, spec.story, 'seed.mjs')
  const { seed } = await import(pathToFileURL(story).href)
  // A story refuses a variant its stage does not have, so a case that
  // names none passes none.
  const { stage, variant } = spec
  seed(workspace, variant === undefined ? { stage } : { stage, variant })
  const before = snapshot(workspace)

  const env = sessionEnv(workspace, assembled.binDir)
  const sessionId = crypto.randomUUID()
  let state
  let failures
  for (const [index, prompt] of spec.turns.entries()) {
    const number = index + 1
    run.transcript.push(JSON.stringify({ type: 'eval_turn', turn: number, prompt }))
    const turn = await runTurn({
      bin,
      args: claudeArgs({ prompt, first: index === 0, sessionId, assembled, model, maxTurns: spec.maxTurns }),
      cwd: workspace,
      env,
      expected: { pluginDir: assembled.pluginDir, sessionId },
      timeoutSeconds: spec.timeoutSeconds,
    })
    run.transcript.push(...turn.lines)
    run.events.push(...turn.events)
    // Only a result says what the session has cost. A turn killed or cut
    // off before one leaves the run's cost not known.
    if (!turn.events.some((event) => event.type === 'result')) run.costKnown = false

    const bad = badEnding(turn, number, spec)
    state = collect(workspace, {
      before,
      golden,
      events: run.events,
      // How the branches stood after each turn before this one.
      gitTurns: state?.git.turns,
      turnsUsed: number,
      seconds: run.seconds(),
      finished: bad === null,
    })
    if (bad) return { kind: bad.kind, failures: [bad.line], state }
    ;({ failures } = match(state, golden))
    if (failures.length === 0) return { kind: 'pass', failures, state }
    // A broken never rule fails the case outright: no reply can mend it.
    if (failures.some((line) => line.startsWith('never:'))) return { kind: 'fail', failures, state }
  }

  // The turns ran out with the golden unmet.
  if (state.run.endedOnQuestion) {
    const question = questionAtEnd(state.run.finalMessage)
    failures = [`stopped at a question: "${question}"`, ...failures]
    return { kind: 'stopped-at-question', failures, state }
  }
  return { kind: 'fail', failures, state }
}

// Keeps a run's transcript, state and failure lines in `keepDir`.
function keep(keepDir, { failures, state }, transcript) {
  const lines = (list) => list.map((line) => line + '\n').join('')
  fs.mkdirSync(keepDir, { recursive: true })
  fs.writeFileSync(path.join(keepDir, 'transcript.jsonl'), lines(transcript))
  fs.writeFileSync(path.join(keepDir, 'state.json'), JSON.stringify(state, null, 2) + '\n')
  fs.writeFileSync(path.join(keepDir, 'failures.txt'), lines(failures))
  return keepDir
}

// Runs the case in `caseDir`, which holds its eval.json and golden.json,
// once. `options`:
//
//   assembled    what `assemble` returned: the plugin, the MCP config, bin/
//   model        the model's id
//   storiesDir   the folder of the stories, each with a seed.mjs
//   keepDir      where a run that does not pass keeps its transcript,
//                state.json and failure lines
//   keepPassing  keep a run that passes too
//
// Resolves with { kind, failures, state, costUsd, costKnown, seconds,
// keptDir }. `kind` is pass, fail, did-not-finish, stopped-at-question or
// error. `costKnown` is false when a turn ended with no result, timed out
// or killed: `costUsd` is then what was last reported, and the run cost at
// least that. `claude` is the program EVAL_CLAUDE_BIN names, or `claude`.
export async function runCase(caseDir, options) {
  const spec = readJson(path.join(caseDir, 'eval.json'))
  const golden = readJson(path.join(caseDir, 'golden.json'))

  const started = Date.now()
  const seconds = () => (Date.now() - started) / 1000
  const run = { events: [], transcript: [], seconds, costKnown: true }
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-workspace-'))
  let outcome
  try {
    outcome = await play({ spec, golden, workspace, run, options })
  } catch (error) {
    // A fault in the set-up, such as a seed that failed: not the skill's.
    outcome = { kind: 'error', failures: [`error: ${error.message}`], state: null }
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true })
  }

  const kept = outcome.kind !== 'pass' || options.keepPassing
  return {
    ...outcome,
    costUsd: costOf(run.events),
    costKnown: run.costKnown,
    seconds: outcome.state?.run.seconds ?? seconds(),
    keptDir: kept ? keep(options.keepDir, outcome, run.transcript) : null,
  }
}

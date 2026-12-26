#!/usr/bin/env node
// A fake `claude` for the specs, named by EVAL_CLAUDE_BIN. It starts no
// model: it prints the stream-JSON a scripted session would, and does to
// the workspace what its script says. No dependencies.
//
// The script is JSON, shaped { turns: [turn, …] }, read from the file
// EVAL_FAKE_CLAUDE_SCRIPT names, or else from .eval/fake-claude.json in
// the folder it is started in. Each start plays the next turn. A turn may
// hold:
//
//   text       the assistant's last message, and the result's text
//   uses       tool calls, each { name, input, parent }, a message apiece
//   writes     files to write, { path: text }, relative to the workspace
//   sh         a shell line to run in the workspace
//   init       fields laid over the init message; null prints no init message
//   result     fields laid over the result message; null prints no result
//   sessionId  the session id to report, in place of the one it was given
//   costUsd    the result's total_cost_usd, the running total (0.01 without it)
//   delayMs    a wait between the init message and everything after it
//   exitCode   what to exit with (0 without it)
//
// When EVAL_FAKE_CLAUDE_LOG names a file, each start appends a line saying
// how it was called, and a turn that reaches its end appends
// { finished: <turn> }.

import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const argv = process.argv.slice(2)

if (argv[0] === '--version') {
  process.stdout.write('0.0.0 (fake claude)\n')
  process.exit(0)
}

if (argv[0] === 'auth' && argv[1] === 'status') {
  const loggedIn = process.env.EVAL_FAKE_CLAUDE_SIGNED_OUT === undefined
  process.stdout.write(JSON.stringify({ loggedIn }) + '\n')
  process.exit(loggedIn ? 0 : 1)
}

const flag = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined)

const log = (entry) => {
  const file = process.env.EVAL_FAKE_CLAUDE_LOG
  if (file) fs.appendFileSync(file, JSON.stringify(entry) + '\n')
}

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}

const cwd = process.cwd()
const scriptPath = process.env.EVAL_FAKE_CLAUDE_SCRIPT ?? path.join(cwd, '.eval', 'fake-claude.json')
const script = readJson(scriptPath)

// The turns already played in this workspace are counted in a file there.
const countPath = path.join(cwd, '.eval', 'fake-claude-turns')
const played = fs.existsSync(countPath) ? Number(fs.readFileSync(countPath, 'utf8')) : 0
fs.mkdirSync(path.dirname(countPath), { recursive: true })
fs.writeFileSync(countPath, String(played + 1))

log({
  argv,
  cwd,
  pathHead: (process.env.PATH ?? '').split(path.delimiter)[0],
  workspace: process.env.EVAL_WORKSPACE,
  stdinIsDevNull: fs.fstatSync(0).rdev === fs.statSync('/dev/null').rdev,
  plugin: readJson(path.join(flag('--plugin-dir') ?? '', '.claude-plugin', 'plugin.json'))?.name,
  // What a real gh would go by, of what is set.
  gh: Object.fromEntries(Object.entries(process.env).filter(([name]) => /^(GH|GITHUB)_/.test(name))),
})

const turn = script?.turns?.[played]
if (!turn) {
  process.stderr.write(`fake claude: no turn ${played + 1} in ${scriptPath}\n`)
  process.exit(1)
}

const print = (message) => process.stdout.write(JSON.stringify(message) + '\n')
const sessionId = turn.sessionId ?? flag('--session-id') ?? flag('--resume')

if (turn.init !== null) {
  print({
    type: 'system',
    subtype: 'init',
    cwd,
    session_id: sessionId,
    model: flag('--model'),
    mcp_servers: [{ name: 'linear', status: 'connected' }],
    plugins: [
      { name: 'assembled', path: flag('--plugin-dir') },
      { name: 'cc-plugin-easel', path: 'builtin' },
    ],
    ...turn.init,
  })
}

if (turn.delayMs) await new Promise((resolve) => setTimeout(resolve, turn.delayMs))

for (const [file, text] of Object.entries(turn.writes ?? {})) {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true })
  fs.writeFileSync(path.join(cwd, file), text)
}
if (turn.sh) execSync(turn.sh, { cwd, stdio: 'ignore' })

const assistant = (content, parent = null) =>
  print({
    type: 'assistant',
    message: { role: 'assistant', content: [content] },
    parent_tool_use_id: parent,
    session_id: sessionId,
  })

;(turn.uses ?? []).forEach(({ name, input, parent }, index) =>
  assistant({ type: 'tool_use', id: `toolu_${played + 1}_${index + 1}`, name, input }, parent),
)
if (turn.text !== undefined) assistant({ type: 'text', text: turn.text })

if (turn.result !== null) {
  print({
    type: 'result',
    subtype: 'success',
    is_error: false,
    duration_ms: 1,
    num_turns: 1,
    result: turn.text ?? '',
    session_id: sessionId,
    total_cost_usd: turn.costUsd ?? 0.01,
    ...turn.result,
  })
}

log({ finished: played + 1 })
process.exitCode = turn.exitCode ?? 0

#!/usr/bin/env node
// The fake Linear, as an MCP server over stdio: one JSON-RPC message per
// line on stdin, one answer per line on stdout. No dependencies.
//
// It starts from .eval/linear-seed.json in its working directory, which is
// the workspace a session runs in, and saves .eval/linear-state.json at the
// start and after every tool call. Started again in the same workspace, it
// carries on from that state file. The runner reads the file when the
// session ends, and the golden is compared with it.

import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { createStore, restoreStore, tools } from './store.mjs'

const dir = path.join(process.cwd(), '.eval')
const seedPath = path.join(dir, 'linear-seed.json')
const statePath = path.join(dir, 'linear-state.json')

// Every turn of a session is a new process, so the server is started again
// in the same workspace. A state file is what an earlier start left there:
// the server carries on from it, and reads the seed only when there is none.
//
// A workspace with no seed, or a faulty one, is a fault in the case's
// set-up, and so is a state file that cannot be read. Stopping here shows
// it; an empty Linear would hide it.
function load() {
  const carryOn = fs.existsSync(statePath)
  const [file, open] = carryOn ? [statePath, restoreStore] : [seedPath, createStore]
  try {
    return open(JSON.parse(fs.readFileSync(file, 'utf8')))
  } catch (error) {
    process.stderr.write(`fake-linear: cannot load ${file}: ${error.message}\n`)
    process.exit(1)
  }
}

const store = load()

const saveState = () =>
  fs.writeFileSync(statePath, JSON.stringify(store.state(), null, 2) + '\n')

const text = (value) => ({ content: [{ type: 'text', text: value }] })

const methods = {
  initialize: (params) => ({
    protocolVersion: params.protocolVersion,
    capabilities: { tools: {} },
    serverInfo: { name: 'fake-linear', version: '1.0.0' },
  }),

  ping: () => ({}),

  'tools/list': () => ({
    tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
  }),

  // A tool's result is one text item holding its JSON, as the real
  // connector gives. A failure is a result too, marked isError.
  'tools/call': ({ name, arguments: input }) => {
    try {
      return text(JSON.stringify(store.call(name, input)))
    } catch (error) {
      return { ...text(error.message), isError: true }
    } finally {
      saveState()
    }
  },
}

const send = (message) => process.stdout.write(JSON.stringify(message) + '\n')

function answer(line) {
  let message
  try {
    message = JSON.parse(line)
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
    return
  }
  // A message with no id is a notification: it gets no answer.
  if (message.id === undefined) return

  const method = methods[message.method]
  if (!method) {
    const error = { code: -32601, message: `Method not found: ${message.method}` }
    send({ jsonrpc: '2.0', id: message.id, error })
    return
  }
  send({ jsonrpc: '2.0', id: message.id, result: method(message.params ?? {}) })
}

// Saved once before any call, so a session that never writes still leaves a state.
saveState()

readline.createInterface({ input: process.stdin }).on('line', answer)

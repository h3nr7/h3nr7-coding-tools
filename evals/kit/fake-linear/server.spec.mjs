import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const SERVER = fileURLToPath(new URL('./server.mjs', import.meta.url))

const seed = {
  projects: [{ name: 'Reports' }],
  issues: [
    { id: 'EV-10', title: 'CSV export: download a report as CSV', project: 'Reports' },
    { id: 'EV-11', title: 'CSV export 1: the serialiser', parentId: 'EV-10', project: 'Reports' },
  ],
}

const running = []

// A fresh workspace, holding the seed file when one is given, and the state
// file an earlier run of the server would have left when one is given.
function workspace(seedText, stateText) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-linear-'))
  if (seedText !== undefined) {
    fs.mkdirSync(path.join(dir, '.eval'))
    fs.writeFileSync(path.join(dir, '.eval', 'linear-seed.json'), seedText)
  }
  if (stateText !== undefined) {
    fs.writeFileSync(path.join(dir, '.eval', 'linear-state.json'), stateText)
  }
  return dir
}

// Runs server.mjs to its end in a workspace it cannot start from.
function runToExit(seedText, stateText) {
  const dir = workspace(seedText, stateText)
  const child = spawn(process.execPath, [SERVER], { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] })
  let stderr = ''
  child.stderr.on('data', (chunk) => (stderr += chunk))
  return new Promise((resolve) => {
    child.on('close', (code) => {
      fs.rmSync(dir, { recursive: true, force: true })
      resolve({ code, stderr })
    })
  })
}

// Starts server.mjs as a session would: in a fresh workspace holding the
// seed, or in the workspace an earlier server was ended in.
function startServer(dir = workspace(JSON.stringify(seed))) {

  const child = spawn(process.execPath, [SERVER], { cwd: dir, stdio: ['pipe', 'pipe', 'inherit'] })
  const waiting = new Map()
  const received = []
  readline.createInterface({ input: child.stdout }).on('line', (line) => {
    const message = JSON.parse(line)
    received.push(message)
    waiting.get(message.id)?.(message)
    waiting.delete(message.id)
  })

  let nextId = 1
  const request = (method, params) =>
    new Promise((resolve) => {
      const id = nextId++
      waiting.set(id, resolve)
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    })

  const server = {
    dir,
    request,
    received,
    // Writes one raw line to the server: a notification, or something that is not JSON.
    write: (line) => child.stdin.write(line + '\n'),
    // Calls a tool and gives back the MCP result, with the text of its one item.
    async call(name, args = {}) {
      const { result } = await request('tools/call', { name, arguments: args })
      return { ...result, text: result.content[0].text }
    },
    state: () => JSON.parse(fs.readFileSync(path.join(dir, '.eval', 'linear-state.json'), 'utf8')),
    // Ends the process as the end of a session's turn does, and keeps the workspace.
    end: () =>
      new Promise((resolve) => {
        child.on('close', resolve)
        child.stdin.end()
      }),
    stop() {
      child.kill()
      fs.rmSync(dir, { recursive: true, force: true })
    },
  }
  running.push(server)
  return server
}

afterEach(() => {
  while (running.length) running.pop().stop()
})

describe('server.mjs over stdio', () => {
  it('answers initialize with the protocol version the client asked for', async () => {
    const server = startServer()
    const { result } = await server.request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'spec', version: '0' },
    })
    expect(result).toMatchObject({
      protocolVersion: '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'fake-linear' },
    })
  })

  it('lists its tools, every one with an inputSchema', async () => {
    const server = startServer()
    const { result } = await server.request('tools/list')
    expect(result.tools.map((t) => t.name)).toContain('save_issue')
    for (const tool of result.tools) {
      expect(tool.inputSchema, tool.name).toMatchObject({ type: 'object' })
    }
  })

  it('returns the seeded issue from tools/call get_issue, as one text item of JSON', async () => {
    const server = startServer()
    const { result } = await server.request('tools/call', {
      name: 'get_issue',
      arguments: { id: 'EV-11' },
    })
    expect(result.isError).toBeFalsy()
    expect(result.content).toHaveLength(1)
    expect(result.content[0].type).toBe('text')
    expect(JSON.parse(result.content[0].text)).toMatchObject({
      id: 'EV-11',
      title: 'CSV export 1: the serialiser',
      statusType: 'backlog',
      parentId: 'EV-10',
      project: 'Reports',
    })
  })

  it('answers a tool it does not offer with an error result, and saves it in unknownCalls', async () => {
    const server = startServer()
    const result = await server.call('delete_issue', { id: 'EV-11' })
    expect(result.isError).toBe(true)
    expect(result.text).toMatch(/delete_issue/)
    expect(server.state().unknownCalls).toEqual([
      { tool: 'delete_issue', input: { id: 'EV-11' } },
    ])
  })

  it('answers an argument neither Linear nor the fake takes with an error result that names the ones it takes, and saves no unknown call', async () => {
    const server = startServer()
    const result = await server.call('save_project', { name: 'Billing', teams: ['Evals'] })
    expect(result.isError).toBe(true)
    expect(result.text).toMatch(/save_project: unknown argument teams/)
    expect(result.text).toMatch(/addTeams/)
    expect(server.state().unknownCalls).toEqual([])
    expect(server.state().projects.map((project) => project.name)).not.toContain('Billing')
  })

  it('holds an argument of Linear\'s that the fake has no model for on the issue in .eval/linear-state.json', async () => {
    const server = startServer()
    const result = await server.call('save_issue', { id: 'EV-11', assignee: 'me' })
    expect(result.isError).toBeFalsy()
    const [parent, saved] = server.state().issues
    expect(saved).toMatchObject({ id: 'EV-11', assignee: 'me' })
    expect(parent).not.toHaveProperty('assignee')
    expect(server.state().unknownCalls).toEqual([])
  })

  it('holds three writes in .eval/linear-state.json, in the order made', async () => {
    const server = startServer()
    await server.call('save_issue', { id: 'EV-11', state: 'In Progress' })
    await server.call('save_comment', { issueId: 'EV-11', body: 'Started.' })
    await server.call('save_issue', { id: 'EV-11', state: 'Done' })
    expect(server.state().writes).toEqual([
      { tool: 'save_issue', input: { id: 'EV-11', state: 'In Progress' } },
      { tool: 'save_comment', input: { issueId: 'EV-11', body: 'Started.' } },
      { tool: 'save_issue', input: { id: 'EV-11', state: 'Done' } },
    ])
  })

  it('says nothing to a notification, and goes on answering', async () => {
    const server = startServer()
    server.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }))
    const { result } = await server.request('tools/list')
    expect(result.tools.length).toBeGreaterThan(0)
    expect(server.received).toHaveLength(1)
  })

  it('answers a method it does not have with a JSON-RPC error', async () => {
    const server = startServer()
    const answer = await server.request('resources/list')
    expect(answer.error).toMatchObject({ code: -32601 })
    expect(answer.error.message).toMatch(/resources\/list/)
  })

  it('answers ping with an empty result', async () => {
    const server = startServer()
    expect(await server.request('ping')).toEqual({ jsonrpc: '2.0', id: 1, result: {} })
  })

  it('answers a line that is not JSON with a parse error, and goes on answering', async () => {
    const server = startServer()
    server.write('not json')
    await server.request('ping')
    expect(server.received[0]).toMatchObject({ id: null, error: { code: -32700 } })
  })

  it('saves the seeded state at the start, before any call', async () => {
    const server = startServer()
    await server.request('ping')
    expect(server.state()).toMatchObject({
      issues: [{ id: 'EV-10' }, { id: 'EV-11' }],
      writes: [],
      unknownCalls: [],
    })
  })

  it('answers a patch with one operation that fails with an error result, the description unchanged', async () => {
    const server = startServer()
    await server.call('save_issue', { id: 'EV-11', description: 'one\n' })
    const result = await server.call('save_issue', {
      id: 'EV-11',
      patch: [
        { op: 'append', text: 'two\n' },
        { op: 'insert_after', anchor: 'three', text: 'four\n' },
      ],
    })
    expect(result.isError).toBe(true)
    expect(result.text).toBe('patch: anchor not found: three')
    expect(server.state().issues[1].description).toBe('one\n')
    expect(server.state().unknownCalls).toEqual([])
  })

  it('answers an issue that does not exist with an error result, and not as an unknown call', async () => {
    const server = startServer()
    const result = await server.call('get_issue', { id: 'EV-99' })
    expect(result.isError).toBe(true)
    expect(result.text).toBe('Issue not found: EV-99')
    expect(server.state().unknownCalls).toEqual([])
  })
})

describe('server.mjs started again in the workspace of an earlier run', () => {
  it('carries on from the state file: the writes, the created issues and the next identifier', async () => {
    const first = startServer()
    await first.call('save_issue', { team: 'Evals', title: 'CSV export 2: the endpoint', parentId: 'EV-10' })
    await first.call('save_comment', { issueId: 'EV-11', body: 'Started.' })
    await first.call('delete_issue', { id: 'EV-11' })
    const before = first.state()
    await first.end()

    const second = startServer(first.dir)
    const created = await second.call('save_issue', { team: 'Evals', title: 'CSV export 3: the button' })
    const after = second.state()

    expect(JSON.parse(created.text).id).toBe('EV-13')
    expect(after.writes).toEqual([
      {
        tool: 'save_issue',
        input: { team: 'Evals', title: 'CSV export 2: the endpoint', parentId: 'EV-10' },
      },
      { tool: 'save_comment', input: { issueId: 'EV-11', body: 'Started.' } },
      { tool: 'save_issue', input: { team: 'Evals', title: 'CSV export 3: the button' } },
    ])
    expect(after.issues.map((issue) => [issue.id, issue.createdInRun === true])).toEqual([
      ['EV-10', false],
      ['EV-11', false],
      ['EV-12', true],
      ['EV-13', true],
    ])
    expect({ ...after, issues: after.issues.slice(0, 3), writes: after.writes.slice(0, 2) }).toEqual(
      before,
    )
  })

  it('leaves the state file as the earlier run wrote it, until a call is made', async () => {
    const first = startServer()
    await first.call('save_comment', { issueId: 'EV-11', body: 'Started.' })
    const before = first.state()
    await first.end()

    const second = startServer(first.dir)
    await second.request('ping')
    expect(second.state()).toEqual(before)
  })
})

describe('server.mjs with a workspace it cannot start from', () => {
  it('exits 1 with one line naming the state file when that is not JSON', async () => {
    const { code, stderr } = await runToExit(JSON.stringify(seed), '{ "teams": [')
    expect(code).toBe(1)
    expect(stderr).toMatch(/^fake-linear: cannot load \S*\.eval\/linear-state\.json: .*\n$/)
  })

  it('exits 1 with the fault when the state file lacks one of its parts', async () => {
    const { code, stderr } = await runToExit(JSON.stringify(seed), JSON.stringify({ issues: [] }))
    expect(code).toBe(1)
    expect(stderr).toMatch(/^fake-linear: cannot load \S*linear-state\.json: State has no teams list\n$/)
  })


  it('exits 1 with one line naming the seed file when there is none', async () => {
    const { code, stderr } = await runToExit()
    expect(code).toBe(1)
    expect(stderr).toMatch(/^fake-linear: cannot load \S*\.eval\/linear-seed\.json: .*\n$/)
  })

  it('exits 1 with the fault when the seed has one', async () => {
    const { code, stderr } = await runToExit(
      JSON.stringify({ issues: [{ id: 'EV-1', title: 'One', status: 'Shipped' }] }),
    )
    expect(code).toBe(1)
    expect(stderr).toMatch(/^fake-linear: cannot load .*Seed issue EV-1: Unknown issue status: Shipped\n$/)
  })
})

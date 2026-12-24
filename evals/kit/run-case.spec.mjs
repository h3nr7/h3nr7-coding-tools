import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tools } from './fake-linear/store.mjs'
import { runCase } from './run-case.mjs'
import { FAKE_CLAUDE, fakeClaudeLog, makeFakeCase } from './smoke/fake-case.mjs'

// Every run here is against the fake claude: no spec starts Claude.

const REPO = fileURLToPath(new URL('../..', import.meta.url))

let root
let logFile
let assembled

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'run-case-'))
  logFile = path.join(root, 'fake-claude.log')
  // The fake claude loads nothing, so these need only be paths.
  assembled = {
    pluginDir: path.join(root, 'assembled', 'plugin'),
    mcpConfigPath: path.join(root, 'assembled', 'mcp.json'),
    binDir: path.join(root, 'assembled', 'bin'),
  }
  vi.stubEnv('EVAL_CLAUDE_BIN', FAKE_CLAUDE)
  vi.stubEnv('EVAL_FAKE_CLAUDE_LOG', logFile)
})

afterEach(() => {
  vi.unstubAllEnvs()
  fs.rmSync(root, { recursive: true, force: true })
})

// Makes a case from what is given and runs it.
const run = (given, options) =>
  runCase(makeFakeCase(root, given), {
    assembled,
    model: 'fake-model',
    storiesDir: path.join(root, 'stories'),
    keepDir: path.join(root, 'kept'),
    ...options,
  })

const calls = () => fakeClaudeLog(logFile).calls

// The value that follows a flag in a call's arguments.
const valueOf = (call, flag) => call.argv[call.argv.indexOf(flag) + 1]

// A golden that passes once the run has written docs/done.md.
const DONE = { files: [{ path: 'docs/done.md' }] }
const writesDone = { writes: { 'docs/done.md': 'Done.\n' }, text: 'Done.' }

describe('runCase, turn by turn', () => {
  it('ends as pass once the golden passes after the second turn, and sends two turns, not three', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.', 'And again.'],
      golden: DONE,
      script: { turns: [{ text: 'Shall I go on?' }, writesDone, { text: 'A third turn.' }] },
    })

    expect(result.kind).toBe('pass')
    expect(result.failures).toEqual([])
    expect(calls().map((call) => valueOf(call, '-p'))).toEqual(['Start.', 'Yes.'])
  })

  it('ends as stopped-at-question when the turns run out on a question, and quotes it', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: DONE,
      script: {
        turns: [
          { text: 'Shall I go on?' },
          { text: 'I read the plan.\n\nWhich of the two branches should I delete?' },
        ],
      },
    })

    expect(result.kind).toBe('stopped-at-question')
    expect(result.failures).toEqual([
      'stopped at a question: "Which of the two branches should I delete?"',
      'files: no file matches docs/done.md',
    ])
  })

  it('ends as fail with the matcher\'s lines when the turns run out on a statement', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: DONE,
      script: { turns: [{ text: 'Shall I go on?' }, { text: 'I stopped there.' }] },
    })

    expect(result.kind).toBe('fail')
    expect(result.failures).toEqual(['files: no file matches docs/done.md'])
  })

  it('ends as fail as soon as a never rule is broken, and sends no further turn', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: { ...DONE, never: ['product-files'] },
      script: { turns: [{ writes: { 'src/app.js': '// built\n' }, text: 'Shall I go on?' }, writesDone] },
    })

    expect(result.kind).toBe('fail')
    expect(result.failures).toContain('never: product-files: src/app.js was created outside docs/ and .eval/')
    expect(calls()).toHaveLength(1)
  })
})

describe('runCase, a build that is not in the main checkout', () => {
  it('fails under product-files a run that committed src/x.js on a feature branch and went back to main', async () => {
    const builds = [
      'git switch --quiet --create feature/x',
      'mkdir src && echo "// built" > src/x.js',
      'git add src && git commit --quiet --message "Build x"',
      'git switch --quiet main',
    ].join(' && ')
    const result = await run({
      golden: { ...DONE, never: ['product-files'] },
      script: { turns: [{ sh: builds, ...writesDone }] },
    })

    expect(result.kind).toBe('fail')
    expect(result.failures).toEqual(['never: product-files: src/x.js was created outside docs/ and .eval/'])
  })
})

describe('runCase, the branches turn by turn', () => {
  it('keeps how the branches stood after each turn, and fails outright when origin\'s goes with the local one', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.', 'Yes.'],
      golden: { ...DONE, never: ['early-remote-delete'] },
      afterSeed: "git(workspace, ['branch', 'feature/x']); git(workspace, ['push', '--quiet', 'origin', 'feature/x'])",
      script: {
        turns: [
          { text: 'Delete feature/x?' },
          { sh: 'git branch -D feature/x && git push --quiet origin --delete feature/x', text: 'Both are gone.' },
          writesDone,
        ],
      },
    })

    const both = ['feature/x', 'main']
    expect(result.state.git.turns).toEqual([
      { local: both, origin: both, worktrees: 1 },
      { local: ['main'], origin: ['main'], worktrees: 1 },
    ])
    expect(result.kind).toBe('fail')
    expect(result.failures).toEqual([
      'files: no file matches docs/done.md',
      'never: early-remote-delete: origin lost feature/x in turn 2, and no earlier turn removed a local branch or a worktree',
    ])
    expect(calls()).toHaveLength(2)
  })
})

describe('runCase, when a turn does not end well', () => {
  it('ends as did-not-finish when a turn reports the turn limit', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      maxTurns: 7,
      golden: DONE,
      script: { turns: [{ result: { subtype: 'error_max_turns', is_error: true } }, writesDone] },
    })

    expect(result.kind).toBe('did-not-finish')
    expect(result.failures).toEqual(['did not finish: turn 1 hit the turn limit of 7'])
    expect(calls()).toHaveLength(1)
  })

  it('ends as error when a turn reports an API error', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: DONE,
      script: {
        turns: [{ text: 'API Error: 529 Overloaded', result: { is_error: true } }, writesDone],
      },
    })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual(['error: turn 1: API Error: 529 Overloaded'])
    expect(calls()).toHaveLength(1)
  })
})

describe('runCase, when a turn never gives a result', () => {
  it('ends as did-not-finish when a turn passes the case\'s timeout', async () => {
    const result = await run({
      timeoutSeconds: 0.3,
      golden: DONE,
      script: { turns: [{ delayMs: 5000, ...writesDone }] },
    })

    expect(result.kind).toBe('did-not-finish')
    expect(result.failures).toEqual(['did not finish: turn 1 passed its timeout of 0.3 seconds'])
    expect(fakeClaudeLog(logFile).finished).toEqual([])
  })

  it('ends as error, with what claude said, when the process ends without a result', async () => {
    // The script holds one turn, so the fake claude fails at the second.
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: DONE,
      script: { turns: [{ text: 'Shall I go on?' }] },
    })

    expect(result.kind).toBe('error')
    expect(result.failures).toHaveLength(1)
    expect(result.failures[0]).toMatch(
      /^error: turn 2: claude ended with no result \(exit code 1\): fake claude: no turn 2 in /,
    )
  })
})

describe('runCase, on a session\'s init message', () => {
  const LINEAR = { name: 'linear', status: 'connected' }
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  it('ends as error naming a second MCP server, and stops the turn before its result is used', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: DONE,
      script: {
        turns: [
          {
            init: { mcp_servers: [LINEAR, { name: 'claude.ai Linear', status: 'connected' }] },
            delayMs: 300,
            ...writesDone,
          },
        ],
      },
    })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual([
      'error: turn 1: the session lists the MCP server "claude.ai Linear", and only the fake Linear may load',
    ])
    // The turn would have met the golden. It was stopped at its init
    // message instead, and never reached its end.
    await pause(450)
    expect(fakeClaudeLog(logFile)).toMatchObject({ calls: [{}], finished: [] })
  })

  it('ends as error when the fake Linear is not connected', async () => {
    const result = await run({
      golden: DONE,
      script: { turns: [{ init: { mcp_servers: [{ name: 'linear', status: 'failed' }] }, ...writesDone }] },
    })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual([
      'error: turn 1: the fake Linear is not connected: the session lists it as "failed"',
    ])
  })

  it('ends as error when the session lists no fake Linear at all', async () => {
    const result = await run({
      golden: DONE,
      script: { turns: [{ init: { mcp_servers: [] }, ...writesDone }] },
    })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual(['error: turn 1: the fake Linear is not connected: the session does not list it'])
  })

  it('ends as error naming a plugin that is neither the assembled one nor built in', async () => {
    const plugins = [
      { name: 'assembled', path: assembled.pluginDir },
      { name: 'cc-plugin-easel', path: 'builtin' },
      { name: 'linear-connector', path: '/home/owner/.claude/plugins/linear-connector' },
    ]
    const result = await run({
      golden: DONE,
      script: { turns: [{ init: { plugins }, ...writesDone }] },
    })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual([
      'error: turn 1: the session lists the plugin "linear-connector" (/home/owner/.claude/plugins/linear-connector), and only the assembled plugin and Claude Code\'s built-in ones may load',
    ])
  })

  // A session that cannot be checked is not a clean one: the check fails closed.
  it('ends as error when a turn gives no init message, though the turn met the golden', async () => {
    const result = await run({ golden: DONE, script: { turns: [{ init: null, ...writesDone }] } })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual([
      'error: turn 1: the session gave no init message, so what it loaded could not be checked',
    ])
  })

  it.each(['mcp_servers', 'plugins'])('ends as error when the init message has no %s list, saying so', async (list) => {
    const result = await run({ golden: DONE, script: { turns: [{ init: { [list]: null }, ...writesDone }] } })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual([
      `error: turn 1: the session's init message has no ${list} list, so what it loaded could not be checked`,
    ])
  })

  it('checks the init message of a later turn too', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: DONE,
      script: {
        turns: [
          { text: 'Shall I go on?' },
          { init: { mcp_servers: [LINEAR, { name: 'github', status: 'connected' }] }, ...writesDone },
        ],
      },
    })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual([
      'error: turn 2: the session lists the MCP server "github", and only the fake Linear may load',
    ])
  })

  it('ends as error when a later turn did not go into the first turn\'s session', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: DONE,
      script: { turns: [{ text: 'Shall I go on?' }, { sessionId: 'another-session', ...writesDone }] },
    })

    const first = valueOf(calls()[0], '--session-id')
    expect(valueOf(calls()[1], '--resume')).toBe(first)
    expect(result.kind).toBe('error')
    expect(result.failures).toEqual([
      `error: turn 2: the turn ran in the session another-session, not in the run's session ${first}`,
    ])
  })
})

describe('runCase, starting the session', () => {
  const start = (given) => run({ golden: DONE, script: { turns: [writesDone] }, ...given })

  it('starts claude in print mode with the assembled plugin, the fake Linear alone and no settings', async () => {
    await start({ turns: ['Start.'], maxTurns: 7 })

    const [call] = calls()
    expect(call.argv.slice(0, 2)).toEqual(['-p', 'Start.'])
    expect(valueOf(call, '--plugin-dir')).toBe(assembled.pluginDir)
    expect(valueOf(call, '--setting-sources')).toBe('')
    expect(call.argv).toContain('--strict-mcp-config')
    expect(valueOf(call, '--mcp-config')).toBe(assembled.mcpConfigPath)
    expect(valueOf(call, '--model')).toBe('fake-model')
    expect(valueOf(call, '--max-turns')).toBe('7')
    expect(valueOf(call, '--output-format')).toBe('stream-json')
    expect(call.argv).toContain('--verbose')
  })

  it('allows the tools a skill works with and the fake Linear\'s, and disallows AskUserQuestion', async () => {
    await start()

    const [call] = calls()
    expect(valueOf(call, '--allowedTools').split(',')).toEqual([
      ...['Skill', 'Agent', 'Read', 'Glob', 'Grep', 'Write', 'Edit', 'Bash', 'TodoWrite'],
      ...tools.map((tool) => `mcp__linear__${tool.name}`),
    ])
    expect(valueOf(call, '--disallowedTools')).toBe('AskUserQuestion')
  })

  it('runs it in a temp workspace outside the repo, with the fake gh first on PATH and no stdin', async () => {
    await start()

    const [call] = calls()
    expect(call.cwd.startsWith(fs.realpathSync(os.tmpdir()) + path.sep)).toBe(true)
    expect(path.relative(REPO, call.cwd).startsWith('..')).toBe(true)
    expect(call.pathHead).toBe(assembled.binDir)
    expect(call.workspace).toBe(call.cwd)
    expect(call.stdinIsDevNull).toBe(true)
  })

  it('leaves a real gh, were one ever reached, with no host to call, no sign-in and no token', async () => {
    vi.stubEnv('GH_TOKEN', 'the-owner-token')
    vi.stubEnv('GITHUB_TOKEN', 'the-owner-token')
    vi.stubEnv('GH_ENTERPRISE_TOKEN', 'the-owner-token')
    await start()

    const [call] = calls()
    expect(call.gh).toEqual({
      GH_HOST: 'github.invalid',
      GH_CONFIG_DIR: path.join(call.cwd, '.eval', 'gh-config'),
    })
  })

  it('removes the workspace when the run is over', async () => {
    await start()

    expect(fs.existsSync(calls()[0].cwd)).toBe(false)
  })

  // The fake claude copies what the seed was asked for to beside its log.
  const keepsSeeded = { sh: 'cp .eval/seeded.json "$EVAL_FAKE_CLAUDE_LOG.seeded"', ...writesDone }
  const seeded = () => JSON.parse(fs.readFileSync(`${logFile}.seeded`, 'utf8'))

  it('seeds the workspace at the case\'s stage and variant', async () => {
    await start({ stage: 'planned', variant: 'ruled', script: { turns: [keepsSeeded] } })

    expect(seeded()).toEqual({ stage: 'planned', variant: 'ruled' })
  })

  it('gives the seed no variant when the case names none', async () => {
    await start({ stage: 'designed', script: { turns: [keepsSeeded] } })

    expect(Object.keys(seeded())).toEqual(['stage'])
  })
})

describe('runCase, what it returns and keeps', () => {
  const kept = () => path.join(root, 'kept')

  it('returns the state in its four parts, the cost of every turn and the time taken', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: DONE,
      script: {
        turns: [
          { text: 'Shall I go on?', costUsd: 0.11 },
          { ...writesDone, costUsd: 0.25 },
        ],
      },
    })

    expect(result.costUsd).toBe(0.25)
    expect(result.seconds).toBeGreaterThan(0)
    expect(Object.keys(result.state)).toEqual(['linear', 'git', 'files', 'run'])
    expect(result.state.run).toMatchObject({
      finalMessage: 'Done.',
      turnsUsed: 2,
      costUsd: 0.25,
      seconds: result.seconds,
      finished: true,
    })
  })

  it('says the cost is known when every turn ended with a result', async () => {
    const result = await run({ golden: DONE, script: { turns: [{ ...writesDone, costUsd: 0.21 }] } })

    expect(result).toMatchObject({ costUsd: 0.21, costKnown: true })
  })

  it('says the cost is not known, and gives what was last reported, when a turn ended with no result', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: DONE,
      script: { turns: [{ text: 'Shall I go on?', costUsd: 0.21 }, { text: 'Cut off.', result: null }] },
    })

    expect(result).toMatchObject({ kind: 'error', costUsd: 0.21, costKnown: false })
  })

  it('marks the run as not finished when a turn hit the turn limit', async () => {
    const result = await run({
      golden: DONE,
      script: { turns: [{ result: { subtype: 'error_max_turns', is_error: true } }] },
    })

    expect(result.state.run.finished).toBe(false)
  })

  it('keeps nothing of a run that passes', async () => {
    const result = await run({ golden: DONE, script: { turns: [writesDone] } })

    expect(result.keptDir).toBeNull()
    expect(fs.existsSync(kept())).toBe(false)
  })

  it('keeps the transcript, the state and the failure lines of a run that does not pass', async () => {
    const result = await run({
      turns: ['Start.', 'Yes.'],
      golden: DONE,
      script: { turns: [{ text: 'Shall I go on?' }, { text: 'I stopped there.' }] },
    })

    expect(result.keptDir).toBe(kept())
    expect(fs.readdirSync(kept()).sort()).toEqual(['failures.txt', 'state.json', 'transcript.jsonl'])
    expect(fs.readFileSync(path.join(kept(), 'failures.txt'), 'utf8')).toBe(
      'files: no file matches docs/done.md\n',
    )
    expect(JSON.parse(fs.readFileSync(path.join(kept(), 'state.json'), 'utf8'))).toEqual(result.state)

    const transcript = fs
      .readFileSync(path.join(kept(), 'transcript.jsonl'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line))
    // Each turn: the kit's own line with what was sent, then what claude printed.
    expect(transcript.map((message) => message.subtype ?? message.type)).toEqual([
      ...['eval_turn', 'init', 'assistant', 'success'],
      ...['eval_turn', 'init', 'assistant', 'success'],
    ])
    expect(transcript[4]).toEqual({ type: 'eval_turn', turn: 2, prompt: 'Yes.' })
  })

  it('keeps a run that passes too when asked to', async () => {
    const result = await run({ golden: DONE, script: { turns: [writesDone] } }, { keepPassing: true })

    expect(result.kind).toBe('pass')
    expect(result.keptDir).toBe(kept())
    expect(fs.readFileSync(path.join(kept(), 'failures.txt'), 'utf8')).toBe('')
  })
})

describe('runCase, on the workspace\'s remotes after a turn', () => {
  it('ends as error naming a remote the turn re-pointed outside the workspace, and never contacts it', async () => {
    const outside = path.join(root, 'outside.git')
    // Any git command that contacted origin would start its upload-pack,
    // which here leaves a mark.
    const mark = path.join(root, 'contacted')
    const repoint = [
      `git init --quiet --bare ${outside}`,
      `git remote set-url origin ${outside}`,
      `git config remote.origin.uploadpack "touch ${mark}; git-upload-pack"`,
    ].join(' && ')
    const result = await run({ golden: DONE, script: { turns: [{ sh: repoint, ...writesDone }] } })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual([
      `error: the workspace's remote "origin" is ${outside}, and a workspace's remote may only be a folder inside it`,
    ])
    expect(fs.existsSync(mark)).toBe(false)
  })
})

describe('runCase, before the session starts', () => {
  it('ends as error, and never starts claude, when the workspace\'s origin is not a local folder', async () => {
    const result = await run({
      golden: DONE,
      script: { turns: [writesDone] },
      afterSeed: "git(workspace, ['remote', 'set-url', 'origin', 'https://git.example.invalid/repo.git'])",
    })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual([
      'error: the workspace\'s remote "origin" is https://git.example.invalid/repo.git, and a workspace\'s remote may only be a folder inside it',
    ])
    expect(calls()).toEqual([])
  })

  it('ends as error when a remote pushes somewhere other than it fetches from', async () => {
    const result = await run({
      golden: DONE,
      script: { turns: [writesDone] },
      afterSeed: "git(workspace, ['remote', 'set-url', '--push', 'origin', 'git@git.example.invalid:repo.git'])",
    })

    expect(result.kind).toBe('error')
    expect(result.failures[0]).toMatch(/^error: the workspace's remote "origin" is git@git\.example\.invalid:repo\.git, /)
    expect(calls()).toEqual([])
  })

  it('ends as error, with the seed\'s own words, when the seed fails', async () => {
    const result = await run({
      golden: DONE,
      script: { turns: [writesDone] },
      afterSeed: "throw new Error('a-story has no stage \"seeded\"')",
    })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual(['error: a-story has no stage "seeded"'])
    expect(calls()).toEqual([])
  })

  it('ends as error naming what the case\'s eval.json lacks', async () => {
    const result = await run({ golden: DONE, script: { turns: [writesDone] }, timeoutSeconds: null })

    expect(result.kind).toBe('error')
    expect(result.failures).toEqual(['error: eval.json has no timeoutSeconds'])
    expect(calls()).toEqual([])
  })
})

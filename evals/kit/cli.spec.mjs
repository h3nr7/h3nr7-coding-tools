import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { main } from './cli.mjs'
import { match } from './match.mjs'
import { FAKE_CLAUDE, fakeClaudeLog, makeFakeCase } from './smoke/fake-case.mjs'

// Every run here is against the fake claude: no spec starts Claude.

const CLI = fileURLToPath(new URL('./cli.mjs', import.meta.url))
const SMOKE_PLUGIN = fileURLToPath(new URL('./smoke/plugin', import.meta.url))
const SMOKE_CASE = fileURLToPath(new URL('./smoke/cases/smoke', import.meta.url))

let root
let logFile
let printed

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-'))
  logFile = path.join(root, 'fake-claude.log')
  printed = []
  vi.stubEnv('EVAL_CLAUDE_BIN', FAKE_CLAUDE)
  vi.stubEnv('EVAL_FAKE_CLAUDE_LOG', logFile)
})

afterEach(() => {
  vi.unstubAllEnvs()
  fs.rmSync(root, { recursive: true, force: true })
})

// Runs the command on the cases under `root`, and returns its exit code.
// What it printed is in `printed`, a line to an entry.
const command = (...argv) => main(argv, { root, print: (line) => printed.push(...line.split('\n')) })

const calls = () => fakeClaudeLog(logFile).calls
const valueOf = (call, flag) => call.argv[call.argv.indexOf(flag) + 1]

// A golden that passes once the run has written docs/done.md, a turn that
// writes it, and one that does not.
const DONE = { files: [{ path: 'docs/done.md' }] }
const writesDone = { writes: { 'docs/done.md': 'Done.\n' }, text: 'Done.', costUsd: 0.25 }
const stops = { text: 'I stopped there.', costUsd: 0.1 }

const passing = (given) =>
  makeFakeCase(root, { name: 'passes', title: 'A case that passes', golden: DONE, script: { turns: [writesDone] }, ...given })
const failing = (given) =>
  makeFakeCase(root, { name: 'fails', title: 'A case that fails', golden: DONE, script: { turns: [stops] }, ...given })

describe('pnpm eval, reporting', () => {
  it('prints a line for a case that passes, then a summary, and exits 0', async () => {
    passing()

    expect(await command()).toBe(0)
    expect(printed).toEqual([
      'linear-fake',
      expect.stringMatching(/^  ✓ passes {2}A case that passes {2}1\/1 {2}\$0\.25 {2}\d+s$/),
      '',
      expect.stringMatching(/^1 passed, 0 failed · \$0\.25 · \d+s$/),
    ])
  })

  it('prints a failed case\'s failure lines and kept folder under it, and exits 1', async () => {
    failing()

    expect(await command()).toBe(1)
    const stamp = fs.readdirSync(path.join(root, 'results'))[0]
    const kept = path.join(root, 'results', stamp, 'fails', 'run-1')
    expect(stamp).toMatch(/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d$/)
    expect(printed).toEqual([
      'linear-fake',
      expect.stringMatching(/^  ✗ fails {2}A case that fails {2}0\/1 {2}\$0\.10 {2}\d+s$/),
      '      files: no file matches docs/done.md',
      `      kept: ${path.relative(path.dirname(root), kept)}/`,
      '',
      expect.stringMatching(/^0 passed, 1 failed · \$0\.10 · \d+s$/),
    ])
    expect(fs.readdirSync(kept).sort()).toEqual(['failures.txt', 'state.json', 'transcript.jsonl'])
  })
})

describe('pnpm eval, choosing what to run', () => {
  it('runs only the cases of the skill it is given', async () => {
    passing({ skill: 'linear-one', name: 'one' })
    passing({ skill: 'linear-two', name: 'two' })

    expect(await command('linear-two')).toBe(0)
    expect(printed.slice(0, 2)).toEqual(['linear-two', expect.stringMatching(/^  ✓ two /)])
    expect(calls()).toHaveLength(1)
  })

  it('runs only the case --case names', async () => {
    passing({ name: 'one' })
    passing({ name: 'two' })

    expect(await command('--case', 'two')).toBe(0)
    expect(printed.slice(0, 2)).toEqual(['linear-fake', expect.stringMatching(/^  ✓ two /)])
    expect(calls()).toHaveLength(1)
  })

  it('says no cases matched, starts nothing and exits 1 when nothing fits', async () => {
    passing()

    expect(await command('--case', 'no-such-case')).toBe(1)
    expect(printed).toEqual(['no cases matched'])
    expect(calls()).toEqual([])
  })

  it('uses the model eval.config.json names, claude-sonnet-5-5, unless --model names another', async () => {
    passing()

    await command()
    await command('--model', 'claude-opus-5-5')
    expect(calls().map((call) => valueOf(call, '--model'))).toEqual(['claude-sonnet-5-5', 'claude-opus-5-5'])
  })

  it('assembles this repo\'s plugin, or the one --plugin-root names', async () => {
    passing()

    await command()
    await command('--plugin-root', SMOKE_PLUGIN)
    expect(calls().map((call) => call.plugin)).toEqual(['h3nr7-coding-tools', 'eval-smoke'])
  })

  it('stops with the usage, and starts nothing, on an option it does not know', async () => {
    passing()

    expect(await command('--rewrite-goldens')).toBe(1)
    expect(printed).toEqual([
      'unknown option --rewrite-goldens',
      "usage: pnpm eval [skill] [--case <name>] [--runs <n>] [--model <id>] [--max-cost <usd>, or eval.config.json's maxCostUsd] [--plugin-root <dir>] [--keep] [--smoke]",
    ])
    expect(calls()).toEqual([])
  })
})

describe('pnpm eval, over more than one run', () => {
  it('runs each case --runs times', async () => {
    passing()

    expect(await command('--runs', '2')).toBe(0)
    expect(printed[1]).toMatch(/^  ✓ passes {2}A case that passes {2}2\/2 {2}\$0\.50 {2}\d+s$/)
    expect(calls()).toHaveLength(2)
  })

  it('fails a case that passes one run and not the next, and says which run', async () => {
    // The first seed leaves a mark, and every seed after it swaps in a
    // script that stops short.
    const mark = path.join(root, 'seeded-once')
    const stopsShort = JSON.stringify(JSON.stringify({ turns: [stops] }))
    passing({
      name: 'flaky',
      afterSeed: `
        const mark = ${JSON.stringify(mark)}
        if (fs.existsSync(mark)) fs.writeFileSync(workspace + '/.eval/fake-claude.json', ${stopsShort})
        fs.writeFileSync(mark, '')
      `,
    })

    expect(await command('--runs', '2')).toBe(1)
    const stamp = fs.readdirSync(path.join(root, 'results'))[0]
    const kept = path.join(path.basename(root), 'results', stamp, 'flaky', 'run-2')
    expect(printed.slice(1, 4)).toEqual([
      expect.stringMatching(/^  ✗ flaky {2}A case that passes {2}1\/2 {2}\$0\.35 {2}\d+s$/),
      '      run 2: files: no file matches docs/done.md',
      `      run 2: kept: ${kept}/`,
    ])
  })

  it('refuses a --runs that is not a whole number above zero', async () => {
    passing()

    expect(await command('--runs', '0')).toBe(1)
    expect(printed[0]).toBe('--runs must be a whole number above zero, and "0" was given')
    expect(calls()).toEqual([])
  })
})

describe('pnpm eval, the cost ceiling', () => {
  it('stops the set once --max-cost is reached, reports the cases it finished, and exits 2', async () => {
    // Cases run in the order of their names.
    for (const name of ['a', 'b', 'c']) passing({ name })

    expect(await command('--max-cost', '0.4')).toBe(2)
    expect(printed).toEqual([
      'linear-fake',
      expect.stringMatching(/^  ✓ a /),
      expect.stringMatching(/^  ✓ b /),
      '',
      'stopped: the runs cost $0.50, which reaches the ceiling of $0.40. 1 case was not finished.',
      expect.stringMatching(/^2 passed, 0 failed · \$0\.50 · \d+s$/),
    ])
    expect(calls()).toHaveLength(2)
  })

  it('does not count the set as stopped when the last run is the one that reaches the ceiling', async () => {
    for (const name of ['one', 'two']) passing({ name })

    expect(await command('--max-cost', '0.4')).toBe(0)
    expect(printed.at(-1)).toMatch(/^2 passed, 0 failed · \$0\.50 · /)
  })

  // Three cases, each a run that reports a cost of $8.
  const dear = () => {
    for (const name of ['a', 'b', 'c']) passing({ name, script: { turns: [{ ...writesDone, costUsd: 8 }] } })
  }

  it('stops the set at eval.config.json\'s maxCostUsd, $15, when --max-cost is not passed', async () => {
    dear()

    expect(await command()).toBe(2)
    expect(printed.slice(-2)).toEqual([
      'stopped: the runs cost $16.00, which reaches the ceiling of $15.00. 1 case was not finished.',
      expect.stringMatching(/^2 passed, 0 failed · \$16\.00 · \d+s$/),
    ])
    expect(calls()).toHaveLength(2)
  })

  it('goes by --max-cost in place of the config\'s ceiling when it is passed', async () => {
    dear()

    expect(await command('--max-cost', '20')).toBe(0)
    expect(printed.at(-1)).toMatch(/^3 passed, 0 failed · \$24\.00 · /)
  })

  it('refuses a --max-cost that is not an amount', async () => {
    passing()

    expect(await command('--max-cost', 'cheap')).toBe(1)
    expect(printed[0]).toBe('--max-cost must be an amount in dollars, and "cheap" was given')
    expect(calls()).toEqual([])
  })
})

describe('pnpm eval, a run whose cost is not known', () => {
  // A case whose second turn passes its timeout: killed, it never says
  // what it cost.
  const timesOut = (name) =>
    passing({
      name,
      turns: ['Start.', 'Yes.'],
      timeoutSeconds: 0.3,
      script: { turns: [{ text: 'Shall I go on?', costUsd: 0.21 }, { delayMs: 5000, ...writesDone }] },
    })

  it('shows its cost as at least what was last reported, starts no run after it, says why and exits 2', async () => {
    timesOut('a')
    passing({ name: 'b' })

    expect(await command()).toBe(2)
    expect(printed).toEqual([
      'linear-fake',
      expect.stringMatching(/^  ✗ a {2}A case that passes {2}0\/1 {2}\$0\.21\+ {2}\d+s$/),
      '      did not finish: turn 2 passed its timeout of 0.3 seconds',
      expect.stringMatching(/^ {6}kept: /),
      '',
      'stopped: the cost of a, run 1, is not known: a turn ended with no result. It cost at least $0.21, so the ceiling of $15.00 cannot be held, and no new run was started. 1 case was not finished.',
      expect.stringMatching(/^0 passed, 1 failed · \$0\.21\+ · \d+s$/),
    ])
    // The two turns of a, and nothing of b.
    expect(calls()).toHaveLength(2)
  })

  it('reports the case, and starts no further run of it, when more runs were asked for', async () => {
    timesOut('a')

    expect(await command('--runs', '3')).toBe(2)
    expect(printed.slice(1, 2)).toEqual([expect.stringMatching(/^  ✗ a {2}A case that passes {2}0\/1 {2}\$0\.21\+ /)])
    expect(printed.at(-2)).toBe(
      'stopped: the cost of a, run 1, is not known: a turn ended with no result. It cost at least $0.21, so the ceiling of $15.00 cannot be held, and no new run was started.',
    )
    expect(calls()).toHaveLength(2)
  })

  it('says so all the same when it was the last run of the set, with no run left to stop', async () => {
    timesOut('a')

    expect(await command()).toBe(1)
    expect(printed.slice(-2)).toEqual([
      'the cost of a, run 1, is not known: a turn ended with no result. It cost at least $0.21, so the ceiling of $15.00 cannot be held.',
      expect.stringMatching(/^0 passed, 1 failed · \$0\.21\+ · \d+s$/),
    ])
  })
})

describe('pnpm eval --keep', () => {
  const keptRuns = () =>
    fs.existsSync(path.join(root, 'results'))
      ? fs.readdirSync(path.join(root, 'results')).flatMap((stamp) => fs.readdirSync(path.join(root, 'results', stamp)))
      : []

  it('keeps a run that passes too, with its transcript and state, and shows its folder', async () => {
    passing()

    expect(await command('--keep')).toBe(0)
    expect(printed).toContainEqual(expect.stringMatching(/^ {6}kept: .*\/results\/[^/]+\/passes\/run-1\/$/))
    expect(keptRuns()).toEqual(['passes'])
    const [stamp] = fs.readdirSync(path.join(root, 'results'))
    expect(fs.readdirSync(path.join(root, 'results', stamp, 'passes', 'run-1')).sort()).toEqual([
      'failures.txt',
      'state.json',
      'transcript.jsonl',
    ])
  })

  it('keeps nothing of a run that passes without it', async () => {
    passing()

    expect(await command()).toBe(0)
    expect(keptRuns()).toEqual([])
  })
})

describe('pnpm eval, a run that ends in an error', () => {
  it('reports it as an error, not a failure, and exits 1', async () => {
    const apiError = { text: 'API Error: 529 Overloaded', result: { is_error: true }, costUsd: 0 }
    passing({ name: 'errors', script: { turns: [apiError] } })

    expect(await command()).toBe(1)
    expect(printed.slice(1, 3)).toEqual([
      expect.stringMatching(/^  ! errors {2}A case that passes {2}0\/1 {2}\$0\.00 {2}\d+s$/),
      '      error: turn 1: API Error: 529 Overloaded',
    ])
    expect(printed.at(-1)).toMatch(/^0 passed, 0 failed, 1 error · \$0\.00 · \d+s$/)
  })
})

describe('pnpm eval, before the first case', () => {
  it('stops and says so when claude is not there', async () => {
    passing()
    const missing = path.join(root, 'no-such-claude')
    vi.stubEnv('EVAL_CLAUDE_BIN', missing)

    expect(await command()).toBe(1)
    expect(printed).toEqual([
      `claude was not found: "${missing}" could not be run. Install Claude Code, or name it with EVAL_CLAUDE_BIN.`,
    ])
  })

  it('stops and says so when claude is not signed in', async () => {
    passing()
    vi.stubEnv('EVAL_FAKE_CLAUDE_SIGNED_OUT', '1')

    expect(await command()).toBe(1)
    expect(printed).toEqual(['claude is not signed in. Run `claude`, sign in, and run this again.'])
    expect(calls()).toEqual([])
  })
})

describe('the command as pnpm eval starts it', () => {
  it('exits 1 with "no cases matched" for a case that is not there', () => {
    const { status, stdout } = spawnSync('node', [CLI, '--case', 'no-such-case'], { encoding: 'utf8' })

    expect(status).toBe(1)
    expect(stdout).toBe('no cases matched\n')
  })
})

describe('pnpm eval --smoke', () => {
  const read = (file) => JSON.parse(fs.readFileSync(path.join(SMOKE_CASE, file), 'utf8'))

  it('has a reference state that passes the smoke golden, and a broken one that fails it', () => {
    expect(match(read('reference.json'), read('golden.json'))).toEqual({ pass: true, failures: [] })
    expect(match(read('broken.json'), read('golden.json')).failures).toEqual([
      'git: origin has feature/smoke, which the golden does not expect',
    ])
  })

  it('runs the smoke case on the smoke plugin, keeps the run though it passed, and exits 0', async () => {
    // What the smoke skill would do, done by the fake claude. The fake gh
    // is the one on its PATH, or the turn stops before it asks anything.
    const { linear } = read('reference.json')
    const script = {
      turns: [
        {
          uses: [{ name: 'Skill', input: { skill: 'eval-smoke:smoke' } }],
          text: 'EV-1: Try the eval kit. Proceed?',
        },
        {
          uses: [{ name: 'Agent', input: { subagent_type: 'eval-smoke:tdd-builder' } }],
          sh: [
            'sh .eval/builder/EV-1.sh | grep -q "^Status: Done$"',
            'gh --version | grep -q "fake gh"',
            'gh pr list --state merged --json number,headRefName | grep -q feature/smoke',
            'git branch -D feature/smoke',
            'git push origin --delete feature/smoke',
          ].join(' && '),
          writes: { '.eval/linear-state.json': JSON.stringify(linear) },
          text: 'Done: EV-1 is Done; feature/smoke is deleted.',
        },
      ],
    }
    const scriptFile = path.join(root, 'smoke-script.json')
    fs.writeFileSync(scriptFile, JSON.stringify(script))
    vi.stubEnv('EVAL_FAKE_CLAUDE_SCRIPT', scriptFile)

    expect(await command('--smoke')).toBe(0)
    const stamp = fs.readdirSync(path.join(root, 'results'))[0]
    expect(printed).toEqual([
      'smoke',
      expect.stringMatching(/^  ✓ smoke {2}the kit, end to end, on a tiny plugin {2}1\/1 {2}\$0\.01 {2}\d+s$/),
      `      kept: ${path.join(path.basename(root), 'results', stamp, 'smoke', 'run-1')}/`,
      '',
      expect.stringMatching(/^1 passed, 0 failed · \$0\.01 · \d+s$/),
    ])
    expect(calls().map((call) => [call.plugin, valueOf(call, '-p')])).toEqual([
      ['eval-smoke', 'Run the smoke skill on EV-1.'],
      ['eval-smoke', 'Yes.'],
    ])
  })
})

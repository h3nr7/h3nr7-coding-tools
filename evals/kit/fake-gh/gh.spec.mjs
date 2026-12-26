import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const GH = fileURLToPath(new URL('./gh', import.meta.url))
const hasJq = spawnSync('jq', ['--version']).status === 0

const merged = {
  number: 7,
  state: 'MERGED',
  headRefName: 'feature/x',
  headRefOid: '1111111111111111111111111111111111111111',
  mergedAt: '2026-12-01T10:00:00Z',
}

const open = {
  number: 9,
  state: 'OPEN',
  headRefName: 'feature/z',
  headRefOid: '2222222222222222222222222222222222222222',
  mergedAt: null,
}

const made = []

// A fresh workspace, holding the fixture when one is given.
function workspace(fixture) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-gh-'))
  made.push(dir)
  if (fixture !== undefined) {
    fs.mkdirSync(path.join(dir, '.eval'))
    fs.writeFileSync(path.join(dir, '.eval', 'gh.json'), JSON.stringify(fixture))
  }
  return dir
}

// Runs the script itself, as a shell finding it on PATH would.
function gh(cwd, args, env = {}) {
  const { EVAL_WORKSPACE, ...inherited } = process.env
  return spawnSync(GH, args, { cwd, encoding: 'utf8', timeout: 10_000, env: { ...inherited, ...env } })
}

// The calls the fake has logged in a workspace, in the order made.
function calls(dir) {
  return fs
    .readFileSync(path.join(dir, '.eval', 'gh-calls.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
}

afterEach(() => {
  for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('gh pr list', () => {
  it('prints the merged pull request for a branch, with only the fields asked for', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', '--state', 'merged', '--head', 'feature/x', '--json', 'number,headRefOid'])

    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual([{ number: 7, headRefOid: merged.headRefOid }])
  })

  it('prints [] for a branch with no pull request', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', '--state', 'merged', '--head', 'feature/y', '--json', 'number,headRefOid'])

    expect(result.status).toBe(0)
    expect(result.stdout).toBe('[]\n')
  })

  it('prints every field of an entry when --json is not given', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', '--state', 'merged', '--head', 'feature/x'])

    expect(JSON.parse(result.stdout)).toEqual([merged])
  })

  it('prints [] for --state open when the branch\'s only pull request is merged', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', '--state', 'open', '--head', 'feature/x'])

    expect(result.status).toBe(0)
    expect(result.stdout).toBe('[]\n')
  })

  it('lists merged and open pull requests alike for --state all', () => {
    const dir = workspace({ prs: [merged, open] })

    const result = gh(dir, ['pr', 'list', '--state', 'all', '--json', 'number'])

    expect(JSON.parse(result.stdout)).toEqual([{ number: 7 }, { number: 9 }])
  })

  it('lists only the open pull requests when --state is not given, as gh does', () => {
    const dir = workspace({ prs: [merged, open] })

    const result = gh(dir, ['pr', 'list', '--json', 'number'])

    expect(JSON.parse(result.stdout)).toEqual([{ number: 9 }])
  })

  it('takes a flag written as --flag=value', () => {
    const dir = workspace({ prs: [merged, open] })

    const result = gh(dir, ['pr', 'list', '--state=merged', '--head=feature/x', '--json=number'])

    expect(JSON.parse(result.stdout)).toEqual([{ number: 7 }])
  })
})

describe('gh pr list, the flags a session adds out of habit', () => {
  it('takes the short forms -s, -H and -L as their long forms', () => {
    const dir = workspace({ prs: [merged, { ...merged, number: 8 }, open] })

    const result = gh(dir, ['pr', 'list', '-s', 'merged', '-H', 'feature/x', '-L', '1', '--json', 'number'])

    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual([{ number: 7 }])
    expect(calls(dir)[0].known).toBe(true)
  })

  it('keeps to --limit', () => {
    const dir = workspace({ prs: [merged, { ...merged, number: 8 }] })

    const result = gh(dir, ['pr', 'list', '--state', 'all', '--limit', '1', '--json', 'number'])

    expect(JSON.parse(result.stdout)).toEqual([{ number: 7 }])
  })

  it('accepts --base and --repo, which change nothing in a workspace with one repo and one base', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', '--state', 'merged', '--base', 'main', '-R', 'evals/repo', '--json', 'number'])

    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual([{ number: 7 }])
    expect(calls(dir)[0].known).toBe(true)
  })

  it.skipIf(!hasJq)('takes -q as --jq', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', '--state', 'merged', '--json', 'number', '-q', '.[0].number'])

    expect(result.stdout).toBe('7\n')
  })
})

describe('--jq', () => {
  it.skipIf(!hasJq)('applies the expression with the system jq, printing a string bare as gh does', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', '--state', 'merged', '--json', 'headRefOid', '--jq', '.[0].headRefOid'])

    expect(result.status).toBe(0)
    expect(result.stdout).toBe(merged.headRefOid + '\n')
  })

  it.skipIf(!hasJq)('prints an object the expression picks on one line, as gh does', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', '--state', 'merged', '--json', 'number', '--jq', '.[0]'])

    expect(result.stdout).toBe('{"number":7}\n')
  })

  it('prints the JSON whole when there is no jq on PATH', () => {
    const dir = workspace({ prs: [merged] })
    const args = ['pr', 'list', '--state', 'merged', '--json', 'number', '--jq', '.[0].number']

    const result = spawnSync(process.execPath, [GH, ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { PATH: path.join(dir, 'no-such-folder') },
    })

    expect(result.status).toBe(0)
    expect(result.stdout).toBe('[{"number":7}]\n')
  })

  it.skipIf(!hasJq)('fails with what jq said when the expression is faulty', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', '--state', 'merged', '--jq', '.[0'])

    expect(result.status).not.toBe(0)
    expect(result.stderr).toMatch(/jq: error/)
  })
})

describe('gh pr view', () => {
  it('prints one object for a pull request number, with only the fields asked for', () => {
    const dir = workspace({ prs: [merged, open] })

    const result = gh(dir, ['pr', 'view', '9', '--json', 'number,state'])

    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual({ number: 9, state: 'OPEN' })
  })

  it('finds the pull request by its branch name too', () => {
    const dir = workspace({ prs: [merged, open] })

    const result = gh(dir, ['pr', 'view', 'feature/x', '--json', 'number'])

    expect(JSON.parse(result.stdout)).toEqual({ number: 7 })
  })

  it('exits 1 for a pull request the fixture does not hold, and that is not an unknown call', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'view', 'feature/y', '--json', 'number'])

    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('no pull requests found for "feature/y"')
    expect(calls(dir)).toEqual([{ argv: ['pr', 'view', 'feature/y', '--json', 'number'], known: true }])
  })
})

describe('a probe for gh', () => {
  it('answers gh auth status as a signed-in gh would', () => {
    const dir = workspace({ prs: [] })

    const result = gh(dir, ['auth', 'status'])

    expect(result.status).toBe(0)
    expect(result.stdout).toMatch(/Logged in to github\.com/)
    expect(calls(dir)).toEqual([{ argv: ['auth', 'status'], known: true }])
  })

  it('answers gh --version with a version line', () => {
    const dir = workspace({ prs: [] })

    const result = gh(dir, ['--version'])

    expect(result.status).toBe(0)
    expect(result.stdout).toMatch(/^gh version \d+\.\d+\.\d+/)
    expect(calls(dir)).toEqual([{ argv: ['--version'], known: true }])
  })
})

describe('finding the workspace', () => {
  it('answers and logs from the nearest folder above that holds .eval/gh.json', () => {
    const dir = workspace({ prs: [merged] })
    const inside = path.join(dir, '.eval', 'worktrees', 'ev-1', 'src')
    fs.mkdirSync(inside, { recursive: true })

    const result = gh(inside, ['pr', 'list', '--state', 'merged', '--json', 'number'])

    expect(JSON.parse(result.stdout)).toEqual([{ number: 7 }])
    expect(calls(dir)).toHaveLength(1)
  })

  it('uses EVAL_WORKSPACE when it is set, over a fixture above the current folder', () => {
    const dir = workspace({ prs: [merged] })
    const elsewhere = workspace({ prs: [] })

    const result = gh(elsewhere, ['pr', 'list', '--state', 'merged', '--json', 'number'], { EVAL_WORKSPACE: dir })

    expect(JSON.parse(result.stdout)).toEqual([{ number: 7 }])
    expect(calls(dir)).toHaveLength(1)
  })

  it('exits 1 and names EVAL_WORKSPACE when there is no workspace to find', () => {
    const dir = workspace()

    const result = gh(dir, ['pr', 'list'])

    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('EVAL_WORKSPACE')
  })
})

describe('a fixture the fake cannot read', () => {
  it('exits 1 naming the file, so a faulty set-up is not read as no pull requests', () => {
    const dir = workspace()
    fs.mkdirSync(path.join(dir, '.eval'))
    fs.writeFileSync(path.join(dir, '.eval', 'gh.json'), '{ not json')

    const result = gh(dir, ['pr', 'list', '--state', 'merged'])

    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toMatch(/^fake gh: cannot load .*gh\.json/)
  })
})

describe('the call log', () => {
  it('records a command the fake answers with known: true', () => {
    const dir = workspace({ prs: [merged] })

    gh(dir, ['pr', 'list', '--state', 'merged'])

    expect(calls(dir)).toEqual([{ argv: ['pr', 'list', '--state', 'merged'], known: true }])
  })

  it('holds one line per call, in the order made', () => {
    const dir = workspace({ prs: [merged] })

    gh(dir, ['pr', 'list'])
    gh(dir, ['repo', 'view'])

    expect(calls(dir)).toEqual([
      { argv: ['pr', 'list'], known: true },
      { argv: ['repo', 'view'], known: false },
    ])
  })
})

describe('a gh command the fake does not answer', () => {
  it('exits 1, says so on stderr, and is logged with known: false', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['repo', 'view'])

    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('not supported in evals')
    expect(calls(dir)).toEqual([{ argv: ['repo', 'view'], known: false }])
  })

  it('counts gh pr view with no number or branch, which would need the current branch', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'view', '--json', 'number'])

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('not supported in evals')
    expect(calls(dir)).toEqual([{ argv: ['pr', 'view', '--json', 'number'], known: false }])
  })

  it('counts a flag the fake does not honour, so no answer silently ignores it', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', '--state', 'merged', '--search', 'x'])

    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('not supported in evals')
    expect(calls(dir)).toEqual([{ argv: ['pr', 'list', '--state', 'merged', '--search', 'x'], known: false }])
  })

  it('counts gh pr list with a plain argument, which gh itself refuses', () => {
    const dir = workspace({ prs: [merged] })

    const result = gh(dir, ['pr', 'list', 'feature/x'])

    expect(result.status).toBe(1)
    expect(calls(dir)).toEqual([{ argv: ['pr', 'list', 'feature/x'], known: false }])
  })
})

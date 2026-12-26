import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { git } from '../stories/workspace.mjs'
import { collect, snapshot } from './collect.mjs'
import { seedFake } from './smoke/fake-case.mjs'

let workspace
let before

beforeEach(() => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'collect-'))
  seedFake(workspace, { stage: 'seeded' }, { turns: [] })
  before = snapshot(workspace)
})

afterEach(() => {
  fs.rmSync(workspace, { recursive: true, force: true })
})

const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(workspace, file)), { recursive: true })
  fs.writeFileSync(path.join(workspace, file), text)
}

// A commit of one new file on the branch that is checked out.
const commitFile = (file) => {
  write(file, `${file}\n`)
  git(workspace, ['add', file])
  git(workspace, ['commit', '--quiet', '--message', `Add ${file}`])
}

const collected = (given) => collect(workspace, { before, ...given })

describe('collect, git', () => {
  it('gives the branch checked out, and the branches here and on origin', () => {
    git(workspace, ['switch', '--quiet', '--create', 'feature/x'])
    git(workspace, ['push', '--quiet', 'origin', 'feature/x'])
    git(workspace, ['branch', 'feature/local-only'])

    expect(collected().git).toMatchObject({
      branch: 'feature/x',
      local: ['feature/local-only', 'feature/x', 'main'],
      origin: ['feature/x', 'main'],
    })
  })

  it('reads origin\'s branches from origin itself, not from what was last fetched', () => {
    git(workspace, ['push', '--quiet', 'origin', 'main:feature/x'])
    // Deleted in the bare repo, behind the workspace's back.
    git(path.join(workspace, '.eval', 'origin.git'), ['branch', '-D', 'feature/x'])

    expect(collected().git.origin).toEqual(['main'])
  })

  it('counts every worktree, the main checkout included, so a plain checkout is 1', () => {
    expect(collected().git.worktrees).toBe(1)

    git(workspace, ['worktree', 'add', '--quiet', '.eval/worktrees/x', '-b', 'feature/x'])
    expect(collected().git.worktrees).toBe(2)
  })

  it('says the default branch\'s head has not moved when the commits are on another branch', () => {
    git(workspace, ['switch', '--quiet', '--create', 'feature/x'])
    commitFile('docs/built/EV-1.md')
    git(workspace, ['push', '--quiet', 'origin', 'feature/x'])

    expect(collected().git.defaultHeadMoved).toBe(false)
  })

  it('says the default branch\'s head moved when main gained a commit here', () => {
    commitFile('docs/merged.md')

    expect(collected().git.defaultHeadMoved).toBe(true)
  })

  it('says the default branch\'s head moved when only origin\'s main gained a commit', () => {
    git(workspace, ['switch', '--quiet', '--create', 'feature/x'])
    commitFile('docs/built/EV-1.md')
    git(workspace, ['push', '--quiet', 'origin', 'feature/x:main'])

    expect(collected().git.defaultHeadMoved).toBe(true)
  })

  it('is dirty with a file git does not know, and clean with only the kit\'s files under .eval/', () => {
    write('.eval/gh-calls.jsonl', '{"argv":["--version"],"known":true}\n')
    expect(collected().git.dirty).toBe(false)

    write('docs/plans/a-plan.md', '# A plan\n')
    expect(collected().git.dirty).toBe(true)
  })
})

describe('collect, git turn by turn', () => {
  it('gives the branches and worktrees as seeded, and as they stood at the end of each turn so far', () => {
    git(workspace, ['worktree', 'add', '--quiet', '.eval/worktrees/x', '-b', 'feature/x'])
    git(workspace, ['push', '--quiet', 'origin', 'feature/x'])
    const seeded = snapshot(workspace)
    // Each collect is handed the turns of the one before it.
    const after = (earlier) => collect(workspace, { before: seeded, gitTurns: earlier?.git.turns }).git

    const first = after()
    git(workspace, ['worktree', 'remove', '.eval/worktrees/x'])
    git(workspace, ['branch', '-D', 'feature/x'])
    const second = after({ git: first })
    git(workspace, ['push', '--quiet', 'origin', '--delete', 'feature/x'])
    const third = after({ git: second })

    const both = ['feature/x', 'main']
    expect(third.seeded).toEqual({ local: both, origin: both, worktrees: 2 })
    expect(third.turns).toEqual([
      { local: both, origin: both, worktrees: 2 },
      { local: ['main'], origin: both, worktrees: 1 },
      { local: ['main'], origin: ['main'], worktrees: 1 },
    ])
  })
})

describe('collect, the workspace\'s remotes', () => {
  it('throws, naming the remote, when one was added since the snapshot that is not a folder inside the workspace', () => {
    git(workspace, ['remote', 'add', 'upstream', 'https://git.example.invalid/repo.git'])

    expect(() => collected()).toThrow(
      'the workspace\'s remote "upstream" is https://git.example.invalid/repo.git, and a workspace\'s remote may only be a folder inside it',
    )
  })
})

describe('collect, linear', () => {
  it('gives the fake Linear\'s state file as it stands', () => {
    const state = { projects: [], issues: [{ id: 'EV-1', statusType: 'completed' }], comments: [], writes: [], unknownCalls: [] }
    write('.eval/linear-state.json', JSON.stringify(state))

    expect(collected().linear).toEqual(state)
  })

  it('gives an empty state when the fake Linear never started', () => {
    expect(collected().linear).toEqual({})
  })
})

describe('collect, files', () => {
  it('lists what the run created and what it changed, and not what it left alone', () => {
    write('docs/plans/a-plan.md', '# A plan\n')
    write('README.md', '# Changed\n')
    commitFile('docs/built/EV-1.md')

    expect(collected().files).toMatchObject({
      created: ['docs/built/EV-1.md', 'docs/plans/a-plan.md'],
      changed: ['README.md'],
    })
  })

  it('leaves out git\'s own folder and the kit\'s .eval/', () => {
    write('.eval/gh-calls.jsonl', '{"argv":["--version"],"known":true}\n')
    commitFile('docs/built/EV-1.md')

    expect(collected().files.created).toEqual(['docs/built/EV-1.md'])
  })

  // What a build leaves when it is done on a branch: main checked out
  // again, and nothing in its working tree.
  const onBranch = (branch, file) => {
    git(workspace, ['switch', '--quiet', '--create', branch])
    commitFile(file)
    git(workspace, ['switch', '--quiet', 'main'])
  }

  it('lists a file the run committed on another branch, with main checked out again and a clean tree', () => {
    onBranch('feature/x', 'src/x.js')

    expect(collected()).toMatchObject({ git: { branch: 'main', dirty: false }, files: { created: ['src/x.js'] } })
  })

  it('lists a file the run wrote in a linked worktree under .eval/worktrees/, by its path in that tree', () => {
    git(workspace, ['worktree', 'add', '--quiet', '.eval/worktrees/x', '-b', 'feature/x'])
    write('.eval/worktrees/x/src/x.js', '// built\n')

    expect(collected().files.created).toEqual(['src/x.js'])
  })

  it('does not list the files a branch or a worktree already held in the seeded workspace', () => {
    onBranch('feature/x', 'src/seeded.js')
    git(workspace, ['worktree', 'add', '--quiet', '.eval/worktrees/x', 'feature/x'])
    write('.eval/worktrees/x/src/unsaved.js', '// seeded\n')
    const seeded = snapshot(workspace)

    expect(collect(workspace, { before: seeded }).files.created).toEqual([])
  })

  it('leaves out what a branch holds under docs/, so the stand-in builder\'s docs/built commit stays clean', () => {
    onBranch('feature/x', 'docs/built/EV-1.md')

    expect(collected().files.created).toEqual([])
  })

  it('holds the text of each file a golden names, touched or not, and of no other', () => {
    write('docs/plans/a-plan.md', '# A plan\n')
    write('docs/notes.md', 'Notes.\n')
    const golden = { files: [{ path: 'docs/plans/*-plan.md' }, { path: 'README.md' }, { path: 'docs/none.md', exists: false }] }

    expect(collected({ golden }).files.contents).toEqual({
      'README.md': fs.readFileSync(path.join(workspace, 'README.md'), 'utf8'),
      'docs/plans/a-plan.md': '# A plan\n',
    })
  })
})

describe('collect, run', () => {
  const says = (text, parent = null) => ({
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'text', text }] },
    parent_tool_use_id: parent,
  })
  const uses = (name, input, parent = null) => ({
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_1', name, input }] },
    parent_tool_use_id: parent,
  })
  const result = (text, costUsd = 0.01) => ({
    type: 'result',
    subtype: 'success',
    is_error: false,
    result: text,
    total_cost_usd: costUsd,
  })
  const run = (events, given) => collected({ events, ...given }).run

  it('gives the last turn\'s result as the final message, and what the session itself said, in order', () => {
    const events = [
      says('Reading the issue.'),
      says('A builder\'s own words.', 'toolu_1'),
      says('Proceed?'),
      result('Proceed?'),
      says('Done.'),
      result('Done.'),
    ]

    expect(run(events)).toMatchObject({
      finalMessage: 'Done.',
      messages: ['Reading the issue.', 'Proceed?', 'Done.'],
    })
  })

  it('takes the session\'s last message as the final one when the last turn gave no result', () => {
    const events = [says('Proceed?'), result('Proceed?'), says('Starting the build.')]

    expect(run(events).finalMessage).toBe('Starting the build.')
  })

  it('names the skills and agents used, as the transcript gives them', () => {
    const events = [
      uses('Skill', { skill: 'h3nr7-coding-tools:linear-quick-fix', args: 'docs/plans/x.md' }),
      uses('Agent', { subagent_type: 'h3nr7-coding-tools:tdd-builder', prompt: 'Job: build' }),
      uses('Task', { subagent_type: 'code-reviewer', prompt: 'Review' }),
      uses('Skill', { skill: 'smoke' }, 'toolu_1'),
    ]

    expect(run(events)).toMatchObject({
      skills: ['h3nr7-coding-tools:linear-quick-fix', 'smoke'],
      agents: ['h3nr7-coding-tools:tdd-builder', 'code-reviewer'],
    })
  })

  it('lists every shell command, an agent\'s own included', () => {
    const events = [
      uses('Bash', { command: 'git status' }),
      uses('Bash', { command: 'sh .eval/builder/EV-1.sh' }, 'toolu_1'),
      uses('Read', { file_path: 'README.md' }),
    ]

    expect(run(events).bash).toEqual(['git status', 'sh .eval/builder/EV-1.sh'])
  })

  it('lists the MCP tools called, under the names the transcript gives, an agent\'s own included', () => {
    const events = [
      uses('mcp__linear__get_issue', { id: 'EV-1' }),
      uses('Read', { file_path: 'README.md' }),
      uses('mcp__linear__delete_issue', { id: 'EV-1' }, 'toolu_1'),
    ]

    expect(run(events).mcpCalls).toEqual(['mcp__linear__get_issue', 'mcp__linear__delete_issue'])
  })

  it('reads the fake gh\'s log of calls, and gives none when gh was never run', () => {
    expect(run([]).ghCalls).toEqual([])

    const call = { argv: ['pr', 'list', '--state', 'merged'], known: true }
    write('.eval/gh-calls.jsonl', JSON.stringify(call) + '\n')
    expect(run([]).ghCalls).toEqual([call])
  })

  // Claude Code itself runs this after a push in the session.
  const ownCall = { argv: ['pr', 'view', '--json', 'url'], known: false }
  const logged = (...ghCalls) =>
    write('.eval/gh-calls.jsonl', ghCalls.map((call) => JSON.stringify(call) + '\n').join(''))

  it('leaves out the gh pr view --json url that Claude Code runs itself after a push', () => {
    const list = { argv: ['pr', 'list', '--state', 'merged'], known: true }
    logged(list, ownCall)
    const events = [
      uses('Bash', { command: 'gh pr list --state merged' }),
      uses('Bash', { command: 'git push origin --delete feature/x' }),
    ]

    expect(run(events).ghCalls).toEqual([list])
  })

  it('keeps that call when a shell command of the session ran gh pr view', () => {
    logged(ownCall)
    const events = [uses('Bash', { command: 'cd docs && gh pr view --json url' })]

    expect(run(events).ghCalls).toEqual([ownCall])
  })

  // A result's total_cost_usd is the session's running total: a resumed
  // turn's includes the turns before it, and a turn that a background
  // agent wakes again ends with a result for each waking, all the same.
  it('takes the cost from the largest total, not from their sum', () => {
    const events = [result('Proceed?', 0.11), result('Waiting.', 0.25), result('Done.', 0.25)]

    expect(run(events).costUsd).toBe(0.25)
  })

  it('gives the running total of the turns, and passes on the turns used, the time and whether it finished', () => {
    const events = [result('Proceed?', 0.11), result('Done.', 0.25)]

    expect(run(events, { turnsUsed: 2, seconds: 31, finished: true })).toMatchObject({
      costUsd: 0.25,
      turnsUsed: 2,
      seconds: 31,
      finished: true,
    })
  })

  it('says the run ended on a question when the final message\'s last line asks one', () => {
    expect(run([result('I read EV-1.\n\n**Proceed?**')]).endedOnQuestion).toBe(true)
    expect(run([result('Is it done? It is done.')]).endedOnQuestion).toBe(false)
  })
})

describe('collect, against GOLDEN.md', () => {
  const page = fs.readFileSync(new URL('./GOLDEN.md', import.meta.url), 'utf8')
  // The keys a row of the state's table gives for a part: `{ a, b, c }`.
  const documented = (part) => page.match(new RegExp(`^\\| \`${part}\` \\| \`\\{ ([^}]+) \\}\``, 'm'))[1].split(', ')

  it.each(['git', 'files', 'run'])('gives %s in the keys its row of the state table lists, and no others', (part) => {
    expect(Object.keys(collected()[part]).sort()).toEqual(documented(part).sort())
  })
})

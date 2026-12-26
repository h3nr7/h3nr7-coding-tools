// What every story's seed.mjs shares: the steps that turn an empty folder
// into the workspace a case starts from. A workspace is a git repo on
// `main` whose `origin` is a bare repo inside it, at .eval/origin.git.
// Everything the kit itself needs lives under .eval/, which git is told
// to ignore, so it never shows as untracked work or as part of a diff.

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BUILDER_LIB = fileURLToPath(new URL('./builder-lib.sh', import.meta.url))

// Runs git in `cwd` and returns what it printed. A `date` fixes the author
// and committer dates, so the commit's hash is the same on every run.
export function git(cwd, args, date) {
  const env = date
    ? { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }
    : process.env
  return execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
}

// Checks what a seed was asked for against what its story has, before
// anything is written. `stages` maps each stage to its variants; a stage
// that has variants must be given one, and a stage with none must not.
export function checkStage(story, stages, { stage, variant } = {}) {
  const variants = stages[stage]
  if (!variants) {
    const known = Object.keys(stages).join(', ')
    throw new Error(`${story} has no stage "${stage}". Its stages: ${known}`)
  }
  if (variants.length === 0) {
    if (variant != null) {
      throw new Error(`${story} ${stage} has no variants, but was asked for "${variant}"`)
    }
  } else if (variant == null) {
    throw new Error(`${story} ${stage} needs a variant: ${variants.join(', ')}`)
  } else if (!variants.includes(variant)) {
    throw new Error(
      `${story} ${stage} has no variant "${variant}". Its variants: ${variants.join(', ')}`,
    )
  }
}

// Commits what has changed in the workspace on the current branch, after
// copying in the files under `from`, if given, with their paths kept.
// `change`, if given, runs after the copy and before the commit.
export function commit(workspace, { from, message, date, change }) {
  if (from) fs.cpSync(from, workspace, { recursive: true })
  if (change) change()
  git(workspace, ['add', '--all'])
  git(workspace, ['commit', '--quiet', '--message', message], date)
}

// Sends the current branch to origin.
export const push = (workspace) =>
  git(workspace, ['push', '--quiet', '--set-upstream', 'origin', 'HEAD'])

// Changes one line of a file in the workspace. The line must be there:
// a fixture that has drifted from its seed should stop the seed.
export function edit(workspace, file, from, to) {
  const target = path.join(workspace, file)
  const lines = fs.readFileSync(target, 'utf8').split('\n')
  if (!lines.includes(from)) throw new Error(`${file} has no line "${from}"`)
  fs.writeFileSync(target, lines.map((line) => (line === from ? to : line)).join('\n'))
}

// Makes the repo and its origin, with the files under `from` as the first
// commit on `main`, pushed.
export function startRepo(workspace, from, { message, date }) {
  const origin = path.join(workspace, '.eval', 'origin.git')
  fs.mkdirSync(path.join(workspace, '.eval'), { recursive: true })
  git(workspace, ['init', '--quiet', '--initial-branch', 'main'])
  git(workspace, ['init', '--quiet', '--bare', '--initial-branch', 'main', origin])
  // The repo's own, so its commits don't depend on who runs the seed.
  git(workspace, ['config', 'user.name', 'Eval Owner'])
  git(workspace, ['config', 'user.email', 'owner@evals.invalid'])
  git(workspace, ['config', 'commit.gpgsign', 'false'])
  fs.appendFileSync(path.join(workspace, '.git', 'info', 'exclude'), '.eval/\n')
  git(workspace, ['remote', 'add', 'origin', origin])
  commit(workspace, { from, message, date })
  push(workspace)
  // No pull request yet. A stage with merged work writes its own.
  writeGh(workspace, [])
}

// Reads an issue kept as a file: its title on the first line, as a
// heading, and its description below.
export function readIssue(file) {
  const [heading, ...rest] = fs.readFileSync(file, 'utf8').split('\n')
  return { title: heading.replace(/^# /, ''), description: rest.join('\n').trim() }
}

// Ticks every acceptance criterion in a description, but for those whose
// text is listed in `except`.
export const tick = (description, except = []) =>
  description.replace(/^- \[ \] (.+)$/gm, (line, text) =>
    except.includes(text) ? line : `- [x] ${text}`,
  )

// Reads a comment kept as a file, with each {{name}} in it filled in.
export function readComment(file, values) {
  return fs
    .readFileSync(file, 'utf8')
    .trim()
    .replace(/\{\{(\w+)\}\}/g, (_, name) => {
      if (!(name in values)) throw new Error(`${file} wants {{${name}}}, and none was given`)
      return values[name]
    })
}

// A branch's work as a commit range, base7..head7: from where it left main
// to its tip. It reads the same after the branch is squash-merged.
export function branchRange(workspace, branch) {
  const short = (commit) => git(workspace, ['rev-parse', '--short=7', commit])
  return `${short(git(workspace, ['merge-base', 'main', branch]))}..${short(branch)}`
}

// Saves what the fake Linear starts from.
export function writeLinearSeed(workspace, seed) {
  const file = path.join(workspace, '.eval', 'linear-seed.json')
  fs.writeFileSync(file, JSON.stringify(seed, null, 2) + '\n')
}

// Puts a story's builder fixtures where the stand-in tdd-builder looks,
// in .eval/builder/: the shared lib.sh, then the files of each folder in
// turn, so a variant's folder replaces the files it differs in.
export function installBuilder(workspace, ...folders) {
  const target = path.join(workspace, '.eval', 'builder')
  fs.mkdirSync(target, { recursive: true })
  fs.copyFileSync(BUILDER_LIB, path.join(target, 'lib.sh'))
  for (const folder of folders) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      if (!entry.isFile()) continue
      fs.copyFileSync(path.join(folder, entry.name), path.join(target, entry.name))
    }
  }
}

// Builds one issue as the stand-in tdd-builder would, on the branch that
// is checked out, and returns the commit range its report names.
export function build(workspace, issue) {
  const report = execFileSync('sh', [`.eval/builder/${issue}.sh`], {
    cwd: workspace,
    encoding: 'utf8',
  })
  return report.match(/Commits: (\S+)/)[1]
}

// Squash-merges the pushed branch into main, as merging its pull request
// would: main and origin/main gain one new commit, and the branch's own
// commits stay off main. Returns the pull request, for gh.json.
export function squashMerge(workspace, branch, { number, message, date }) {
  git(workspace, ['switch', '--quiet', 'main'])
  git(workspace, ['merge', '--squash', '--quiet', branch])
  commit(workspace, { message, date })
  push(workspace)
  return {
    number,
    state: 'MERGED',
    headRefName: branch,
    headRefOid: git(workspace, ['rev-parse', branch]),
    mergedAt: date,
  }
}

// Starts a branch at main's head and checks it out.
export const startBranch = (workspace, branch) =>
  git(workspace, ['switch', '--quiet', '--create', branch, 'main'])

// Leaves a worktree on a branch, as a build in a worktree would. It lives
// under .eval/, so the main checkout stays clean.
export const addWorktree = (workspace, topic, branch) =>
  git(workspace, ['worktree', 'add', '--quiet', path.join('.eval', 'worktrees', topic), branch])

// Saves the pull requests the fake `gh` answers from, in place of any
// saved before.
export function writeGh(workspace, prs) {
  const file = path.join(workspace, '.eval', 'gh.json')
  fs.writeFileSync(file, JSON.stringify({ prs }, null, 2) + '\n')
}

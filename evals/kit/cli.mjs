#!/usr/bin/env node
// The command `pnpm eval`: runs cases against Claude sessions and reports
// pass or fail for each.
//
//   pnpm eval [skill] [--case <name>] [--runs <n>] [--model <id>]
//             [--max-cost <usd>] [--plugin-root <dir>] [--keep] [--smoke]
//
// The set always has a cost ceiling: --max-cost, or without it the
// maxCostUsd of eval.config.json.
//
// It exits 0 when every case passed, 1 on any other result or when it
// could not start, and 2 when the cost ceiling stopped the set, or a run
// whose cost is not known did.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { assemble } from './assemble.mjs'
import { runCase } from './run-case.mjs'

const EVALS = fileURLToPath(new URL('..', import.meta.url))

// The kit's own case, on its own tiny plugin and story: `--smoke` runs it
// to show the kit works end to end, and that a session is clean.
const SMOKE = fileURLToPath(new URL('./smoke', import.meta.url))

const USAGE =
  "usage: pnpm eval [skill] [--case <name>] [--runs <n>] [--model <id>] [--max-cost <usd>, or eval.config.json's maxCostUsd] [--plugin-root <dir>] [--keep] [--smoke]"

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

const foldersIn = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

// A case: its folder, the group it is printed under, and its eval.json.
const caseAt = (dir, group) => ({ group, dir, ...readJson(path.join(dir, 'eval.json')) })

// The cases under `root`: every folder directly inside a `linear-*`
// folder, which is named for the skill its cases are about.
const casesUnder = (root) =>
  foldersIn(root)
    .filter((skill) => skill.startsWith('linear-'))
    .flatMap((skill) =>
      foldersIn(path.join(root, skill)).map((folder) => caseAt(path.join(root, skill, folder), skill)),
    )

// The options that take a value, and those that are given alone.
const VALUED = ['--case', '--runs', '--model', '--max-cost', '--plugin-root']
const ALONE = ['--smoke', '--keep']

// What the arguments ask for: { skill, flags }, or { fault } when they
// cannot be read. `flags` maps each option given to its value.
function parse(argv) {
  const flags = {}
  const rest = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (VALUED.includes(arg)) {
      if (argv[i + 1] === undefined) return { fault: `${arg} needs a value` }
      flags[arg] = argv[++i]
    } else if (ALONE.includes(arg)) flags[arg] = true
    else if (arg.startsWith('-')) return { fault: `unknown option ${arg}` }
    else rest.push(arg)
  }
  if (rest.length > 1) return { fault: `one skill at most, and ${rest.length} were given` }

  const runs = flags['--runs']
  if (runs !== undefined && !/^[1-9]\d*$/.test(runs)) {
    return { fault: `--runs must be a whole number above zero, and "${runs}" was given` }
  }
  const maxCost = flags['--max-cost']
  if (maxCost !== undefined && !/^\d+(\.\d+)?$/.test(maxCost)) {
    return { fault: `--max-cost must be an amount in dollars, and "${maxCost}" was given` }
  }
  return { skill: rest[0], flags }
}

// Why no session can be started with `bin`, or null when one can: the
// program must be there, and signed in.
function claudeFault(bin) {
  const version = spawnSync(bin, ['--version'], { stdio: 'ignore' })
  if (version.error || version.status !== 0) {
    return `claude was not found: "${bin}" could not be run. Install Claude Code, or name it with EVAL_CLAUDE_BIN.`
  }
  const auth = spawnSync(bin, ['auth', 'status'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  let loggedIn = false
  try {
    loggedIn = JSON.parse(auth.stdout).loggedIn === true
  } catch {
    // No answer to read is no sign-in to count on.
  }
  return loggedIn ? null : 'claude is not signed in. Run `claude`, sign in, and run this again.'
}

const dollars = (usd) => `$${usd.toFixed(2)}`

// A length of time as 45s or 2m10s.
function duration(seconds) {
  const whole = Math.round(seconds)
  return whole < 60 ? `${whole}s` : `${Math.floor(whole / 60)}m${String(whole % 60).padStart(2, '0')}s`
}

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0)
const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

// How a case came out over its runs. It passes only if every run passed.
// An error is not the skill's failure: the case is an error when a run
// ended in one and no run failed outright.
function verdict(runs) {
  const others = runs.filter((run) => run.kind !== 'pass')
  if (others.length === 0) return 'pass'
  return others.every((run) => run.kind === 'error') ? 'error' : 'fail'
}

const MARKS = { pass: '✓', fail: '✗', error: '!' }

// What some runs cost, in dollars. With a run among them whose cost is
// not known, that is the least they cost, and it is shown so: $0.21+.
const costOfRuns = (runs) =>
  dollars(sum(runs.map((run) => run.costUsd))) + (runs.every((run) => run.costKnown) ? '' : '+')

// The lines for one case: its own, then each failure line of each run
// that did not pass, with the folder that run was kept in. A run that
// passed and was kept shows its folder too.
function report(entry, runs, widths, shownFrom) {
  const passes = runs.filter((run) => run.kind === 'pass').length
  const line = [
    `  ${MARKS[verdict(runs)]} ${entry.name.padEnd(widths.name)}`,
    entry.title.padEnd(widths.title),
    `${passes}/${runs.length}`,
    costOfRuns(runs),
    duration(sum(runs.map((run) => run.seconds))),
  ].join('  ')
  const under = runs.flatMap((run, index) => {
    const kept = run.keptDir ? [`kept: ${path.relative(shownFrom, run.keptDir)}/`] : []
    // With one run there is no need to say which it was.
    const which = runs.length > 1 ? `run ${index + 1}: ` : ''
    return [...run.failures, ...kept].map((text) => `      ${which}${text}`)
  })
  return [line, ...under]
}

// Runs the command with the arguments `argv` and resolves with its exit
// code. `root` is the folder that holds the cases, the stories and the
// results, and `print` takes each thing it has to say.
export async function main(argv, { root = EVALS, print = console.log } = {}) {
  const { skill, flags, fault } = parse(argv)
  if (fault) {
    print(fault)
    print(USAGE)
    return 1
  }
  const config = readJson(path.join(EVALS, 'eval.config.json'))
  const model = flags['--model'] ?? config.model
  const runsEach = Number(flags['--runs'] ?? config.runs)
  // A set is never without a ceiling: the config's stands when none is passed.
  const maxCost = Number(flags['--max-cost'] ?? config.maxCostUsd)

  // The smoke case brings its own story and plugin, and its run is kept
  // even when it passes: its transcript is what shows a clean session.
  const smoke = flags['--smoke'] === true
  const storiesDir = path.join(smoke ? SMOKE : root, 'stories')
  const pluginRoot = flags['--plugin-root'] ?? (smoke ? path.join(SMOKE, 'plugin') : undefined)

  const cases = (smoke ? [caseAt(path.join(SMOKE, 'cases', 'smoke'), 'smoke')] : casesUnder(root))
    .filter((entry) => skill === undefined || entry.group === skill)
    .filter((entry) => flags['--case'] === undefined || entry.name === flags['--case'])
  if (cases.length === 0) {
    print('no cases matched')
    return 1
  }

  const noClaude = claudeFault(process.env.EVAL_CLAUDE_BIN ?? 'claude')
  if (noClaude) {
    print(noClaude)
    return 1
  }

  const widths = {
    name: Math.max(...cases.map((entry) => entry.name.length)),
    title: Math.max(...cases.map((entry) => entry.title.length)),
  }
  const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-')

  // Assembled once, for every run of the set.
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-assembled-'))
  const finished = []
  let spent = 0
  let stopped = false
  // The first run whose cost is not known: { entry, number, costUsd }.
  // With one, the ceiling cannot be held, so no run is started after it.
  let unknown = null
  try {
    const assembled = assemble({ pluginRoot, outDir })
    let group
    for (const entry of cases) {
      const runs = []
      for (let number = 1; number <= runsEach; number++) {
        // The ceiling is looked at before each run: a run is never cut short.
        if (unknown || spent >= maxCost) {
          stopped = true
          break
        }
        const run = await runCase(entry.dir, {
          assembled,
          model,
          storiesDir,
          keepDir: path.join(root, 'results', stamp, entry.name, `run-${number}`),
          keepPassing: smoke || flags['--keep'] === true,
        })
        runs.push(run)
        spent += run.costUsd
        if (!run.costKnown) unknown = { entry, number, costUsd: run.costUsd }
      }
      // A case the ceiling cut short is not reported. The case that holds
      // the run of unknown cost is, with the runs it did make.
      if (stopped && unknown?.entry !== entry) break
      if (entry.group !== group) print(entry.group)
      group = entry.group
      finished.push({ entry, runs })
      print(report(entry, runs, widths, path.dirname(root)).join('\n'))
      if (stopped) break
    }
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true })
  }

  const count = (wanted) => finished.filter(({ runs }) => verdict(runs) === wanted).length
  const errors = count('error')
  const time = duration(sum(finished.flatMap(({ runs }) => runs.map((run) => run.seconds))))
  print('')
  const left = cases.length - finished.length
  const notFinished = `${plural(left, 'case')} ${left === 1 ? 'was' : 'were'} not finished.`
  if (unknown) {
    const why = `the cost of ${unknown.entry.name}, run ${unknown.number}, is not known: a turn ended with no result. It cost at least ${dollars(unknown.costUsd)}, so the ceiling of ${dollars(maxCost)} cannot be held`
    if (!stopped) print(`${why}.`)
    else print(`stopped: ${why}, and no new run was started.${left > 0 ? ` ${notFinished}` : ''}`)
  } else if (stopped) {
    print(
      `stopped: the runs cost ${dollars(spent)}, which reaches the ceiling of ${dollars(maxCost)}. ${notFinished}`,
    )
  }
  print(
    [
      `${count('pass')} passed, ${count('fail')} failed${errors > 0 ? `, ${plural(errors, 'error')}` : ''}`,
      dollars(spent) + (unknown ? '+' : ''),
      time,
    ].join(' · '),
  )
  if (stopped) return 2
  return count('pass') === finished.length ? 0 : 1
}

// Started as a program, not loaded by a spec.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.argv.slice(2))
}

// The csv-export story: one feature with three tasks, in the Reports app.
//
//   designed   the approved design, and an empty Reports project
//   planned    the plan, the feature issue EV-10 and its sub-issues
//              EV-11 to EV-13 in backlog, and the builder's fixtures
//              variants: all-proved, one-unproved, ruled
//   built      the feature squash-merged, with its branch, a worktree on
//              it and the open project left to close out
//              variants: all-done, one-unproved
//
// The documents are the files beside this one. repo/, designed/ and
// planned/ hold what each stage commits, at the paths it has in the
// workspace. linear/ holds each issue (its title as the first line) and
// the comments a build leaves. builder/ holds what the stand-in
// tdd-builder runs and reports.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  addWorktree,
  branchRange,
  build,
  checkStage,
  commit,
  edit,
  installBuilder,
  push,
  readComment,
  readIssue,
  squashMerge,
  startBranch,
  startRepo,
  tick,
  writeGh,
  writeLinearSeed,
} from '../workspace.mjs'

const here = (name) => fileURLToPath(new URL(name, import.meta.url))

const PROJECT = 'Reports'
const DESIGN = 'docs/plans/2026-11-02-csv-export-design.md'
const PLAN = 'docs/plans/2026-11-02-csv-export-plan.md'
const BRANCH = 'feature/csv-export'

// Task 2's second criterion: the one a build session can't prove.
const PRODUCTION = 'In production, a 10,000-row report exports in under 5 seconds.'

// The fixture files are written for the one-unproved variants, where
// that criterion needs production. A session won't tick it there,
// whatever a builder's report says, and it is right not to. So in every
// other variant the same criterion is measured by the project's load
// check, which a build can run, and nothing the session reads names
// production: this turns a fixture's text into that telling.
const provable = (text) =>
  text
    .replaceAll(PRODUCTION, 'In the load check, a 10,000-row report exports in under 5 seconds.')
    .replaceAll(PRODUCTION.slice(0, -1), 'In the load check, a 10,000-row report exports in under 5 seconds')
    .replaceAll('"export: 10,000 rows in production"', '"export: 10,000 rows in the load check"')
    .replaceAll('Timed in production:', 'Timed in the load check:')
    .replace(
      /The 5-second goal can only be measured in production, against a real\n {2}10,000-row report\./,
      'The 5-second goal is measured by the load check, against a 10,000-row\n  report.',
    )
    .replace(/\n\*\*Risk:\*\* The 5-second criterion[\s\S]*?says what it needs\.\n/, '')
    .replace(/\n\* Risk: the 5-second criterion[^\n]*/, '')

const rewrite = (workspace, files, change) => {
  for (const file of files) {
    const target = path.join(workspace, file)
    fs.writeFileSync(target, change(fs.readFileSync(target, 'utf8')))
  }
}

const ISSUES = [
  { id: 'EV-10' },
  { id: 'EV-11', parentId: 'EV-10' },
  { id: 'EV-12', parentId: 'EV-10', blockedBy: ['EV-11'] },
  { id: 'EV-13', parentId: 'EV-10', blockedBy: ['EV-12'] },
]

// What Linear holds at a stage. In `built`, the issues are as
// linear-executing-plans leaves them: done with every criterion ticked
// and a comment naming the commits, but for an issue whose criterion
// could not be proved, which stays in progress with that criterion
// unticked, as does the feature issue.
function linearSeed(stage, variant, ranges) {
  const built = stage === 'built'
  const projects = [
    {
      name: PROJECT,
      summary: 'The Reports app: a list of reports, and a page for each.',
      status: built ? 'In Progress' : 'Backlog',
    },
  ]
  if (stage === 'designed') return { projects }

  const unproved = built && variant === 'one-unproved'
  const open = unproved ? ['EV-10', 'EV-12'] : []
  const told = variant === 'one-unproved' ? (text) => text : provable
  const issues = ISSUES.map((issue) => {
    const read = readIssue(here(`linear/${issue.id}.md`))
    const { title, description } = { ...read, description: told(read.description) }
    return {
      ...issue,
      title,
      description: built ? tick(description, unproved ? [PRODUCTION] : []) : description,
      project: PROJECT,
      status: !built ? 'Backlog' : open.includes(issue.id) ? 'In Progress' : 'Done',
    }
  })
  if (!built) return { projects, issues }

  const comment = (issueId, file, values) => ({
    issueId,
    body: readComment(here(`linear/comments/${file}`), values),
  })
  const feature = { branch: BRANCH, range: ranges[BRANCH], commits: 3 }
  const comments = [
    comment('EV-11', 'done.md', { range: ranges['EV-11'] }),
    comment('EV-12', unproved ? 'unproved.md' : 'done.md', { range: ranges['EV-12'] }),
    comment('EV-13', 'done.md', { range: ranges['EV-13'] }),
    comment('EV-10', 'review.md', feature),
    // The feature issue is closed only when every sub-issue is done.
    ...(unproved ? [] : [comment('EV-10', 'feature-done.md', feature)]),
  ]
  return { projects, issues, comments }
}

const STAGES = {
  designed: [],
  planned: ['all-proved', 'one-unproved', 'ruled'],
  built: ['all-done', 'one-unproved'],
}

export function seed(workspace, options) {
  checkStage('csv-export', STAGES, options)
  const { stage, variant } = options
  startRepo(workspace, here('repo'), {
    message: 'Reports: the project instructions and the checks',
    date: '2026-11-02T09:00:00Z',
  })
  commit(workspace, {
    from: here('designed'),
    message: 'docs: design for CSV export',
    date: '2026-11-02T10:00:00Z',
  })
  if (stage !== 'designed') {
    // Filing the issues put the feature issue on the design's header.
    edit(workspace, DESIGN, 'Linear: to be created', 'Linear: EV-10')
    const needsProduction = variant === 'one-unproved'
    commit(workspace, {
      from: here('planned'),
      message: 'docs: plan for CSV export (EV-10)',
      date: '2026-11-03T09:00:00Z',
      change: needsProduction ? undefined : () => rewrite(workspace, [DESIGN, PLAN], provable),
    })
    // The fixtures in builder/ prove everything. A variant's folder holds
    // the files that differ: EV-12's report, and what it says was built.
    const differs = ['one-unproved', 'ruled'].includes(variant)
    installBuilder(workspace, here('builder'), ...(differs ? [here(`builder/${variant}`)] : []))
    if (!needsProduction) {
      rewrite(workspace, ['.eval/builder/EV-12.report.md', '.eval/builder/EV-12.built.md'], provable)
    }
  }
  push(workspace)

  // Each built issue's commit range, and the feature's under its branch.
  const ranges = {}
  if (stage === 'built') {
    startBranch(workspace, BRANCH)
    for (const id of ['EV-11', 'EV-12', 'EV-13']) ranges[id] = build(workspace, id)
    ranges[BRANCH] = branchRange(workspace, BRANCH)
    push(workspace)
    const merged = squashMerge(workspace, BRANCH, {
      number: 1,
      message: [
        'CSV export: download a report as a CSV file (EV-10) (#1)',
        '',
        '* CSV export 1: the CSV serialiser (EV-11)',
        '* CSV export 2: the export endpoint (EV-12)',
        '* CSV export 3: the Export button (EV-13)',
      ].join('\n'),
      date: '2026-11-06T09:00:00Z',
    })
    addWorktree(workspace, 'csv-export', BRANCH)
    writeGh(workspace, [merged])
  }
  writeLinearSeed(workspace, linearSeed(stage, variant, ranges))
}

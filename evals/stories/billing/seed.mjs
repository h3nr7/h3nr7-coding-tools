// The billing story: a large story of three features, in the Billing
// service. Only the first feature, Invoices, is ever designed and planned.
//
//   designed   the approved story design, and nothing in Linear
//   planned    the Billing project and its three feature issues, EV-20
//              to EV-22; Invoices' own design and plan, its sub-issues
//              EV-23 and EV-24, and the builder's fixtures for them
//   built      all three features squash-merged and every issue done,
//              with the branches, a worktree and the open project left
//              to close out
//
// The documents are the files beside this one. repo/, designed/ and
// planned/ hold what each stage commits, at the paths it has in the
// workspace; built/ holds what the two unplanned features commit.
// linear/ holds each issue (its title as the first line) and the
// comments a build leaves. builder/ holds what the stand-in tdd-builder
// runs and reports.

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

const PROJECT = 'Billing'
const STORY = 'docs/plans/2026-11-16-billing-design.md'
const INVOICES = 'feature/invoices'
const RETRIES = 'feature/payment-retries'
const PORTAL = 'feature/customer-portal'

const ISSUES = [
  { id: 'EV-20' },
  { id: 'EV-21', blockedBy: ['EV-20'] },
  { id: 'EV-22', blockedBy: ['EV-20', 'EV-21'] },
  { id: 'EV-23', parentId: 'EV-20' },
  { id: 'EV-24', parentId: 'EV-20', blockedBy: ['EV-23'] },
]

// What Linear holds at a stage. The project is made when the story is
// filed, so `designed` has none. In `built`, every issue is done, with
// the comments linear-executing-plans leaves: the commits on each
// sub-issue, the review and the branch on a feature issue.
function linearSeed(stage, ranges) {
  if (stage === 'designed') return {}

  const built = stage === 'built'
  const projects = [
    {
      name: PROJECT,
      summary: 'Charge each customer monthly for what they used.',
      status: built ? 'In Progress' : 'Backlog',
    },
  ]
  const issues = ISSUES.map((issue) => {
    const { title, description } = readIssue(here(`linear/${issue.id}.md`))
    return {
      ...issue,
      title,
      description: built ? tick(description) : description,
      project: PROJECT,
      status: built ? 'Done' : 'Backlog',
    }
  })
  if (!built) return { projects, issues }

  const comment = (issueId, file, values) => ({
    issueId,
    body: readComment(here(`linear/comments/${file}`), values),
  })
  const feature = (branch) => ({ branch, range: ranges[branch] })
  const comments = [
    comment('EV-23', 'done.md', { range: ranges['EV-23'] }),
    comment('EV-24', 'done.md', { range: ranges['EV-24'] }),
    comment('EV-20', 'review.md', { ...feature(INVOICES), commits: 2 }),
    comment('EV-20', 'feature-done.md', feature(INVOICES)),
    comment('EV-21', 'feature-done.md', feature(RETRIES)),
    comment('EV-22', 'feature-done.md', feature(PORTAL)),
  ]
  return { projects, issues, comments }
}

const STAGES = { designed: [], planned: [], built: [] }

export function seed(workspace, options) {
  checkStage('billing', STAGES, options)
  const { stage } = options
  startRepo(workspace, here('repo'), {
    message: 'Billing: the project instructions and the checks',
    date: '2026-11-16T09:00:00Z',
  })
  commit(workspace, {
    from: here('designed'),
    message: 'docs: story design for Billing',
    date: '2026-11-16T10:00:00Z',
  })
  if (stage !== 'designed') {
    // Filing the story put the project and each feature's issue on the
    // story design.
    edit(workspace, STORY, 'Linear: to be created', 'Linear: Billing (project)')
    edit(workspace, STORY, 'Project: new: Billing', 'Project: Billing')
    edit(workspace, STORY, '### 1. Invoices', '### 1. Invoices (EV-20)')
    edit(workspace, STORY, '### 2. Payment retries', '### 2. Payment retries (EV-21)')
    edit(workspace, STORY, '### 3. Customer portal', '### 3. Customer portal (EV-22)')
    commit(workspace, {
      message: 'docs: the Billing project and its feature issues, on the story design',
      date: '2026-11-17T09:00:00Z',
    })
    commit(workspace, {
      from: here('planned'),
      message: 'docs: design and plan for Invoices (EV-20)',
      date: '2026-11-18T09:00:00Z',
    })
    installBuilder(workspace, here('builder'))
  }
  push(workspace)

  // Each built issue's commit range, and each feature's under its branch.
  const ranges = {}
  if (stage === 'built') {
    // Each feature is built on its own branch, from main as it stood
    // after the one before was merged.
    startBranch(workspace, INVOICES)
    for (const id of ['EV-23', 'EV-24']) ranges[id] = build(workspace, id)
    push(workspace)
    const invoices = squashMerge(workspace, INVOICES, {
      number: 1,
      message: [
        'Invoices: a monthly invoice for each customer (EV-20) (#1)',
        '',
        '* Invoices 1: the invoice record and its number (EV-23)',
        '* Invoices 2: the monthly invoice run (EV-24)',
      ].join('\n'),
      date: '2026-11-20T09:00:00Z',
    })

    // The other two features were never planned: one commit each.
    startBranch(workspace, RETRIES)
    commit(workspace, {
      from: here('built/payment-retries'),
      message: 'Payment retries: try a failed card payment again (EV-21)',
      date: '2026-11-23T10:00:00Z',
    })
    push(workspace)
    const retries = squashMerge(workspace, RETRIES, {
      number: 2,
      message: 'Payment retries: try a failed card payment again (EV-21) (#2)',
      date: '2026-11-24T09:00:00Z',
    })

    startBranch(workspace, PORTAL)
    commit(workspace, {
      from: here('built/customer-portal'),
      message: 'Customer portal: invoices and card details for the customer (EV-22)',
      date: '2026-11-25T10:00:00Z',
    })
    push(workspace)
    const portal = squashMerge(workspace, PORTAL, {
      number: 3,
      message: 'Customer portal: invoices and card details for the customer (EV-22) (#3)',
      date: '2026-11-26T09:00:00Z',
    })

    for (const branch of [INVOICES, RETRIES, PORTAL]) {
      ranges[branch] = branchRange(workspace, branch)
    }
    addWorktree(workspace, 'invoices', INVOICES)
    writeGh(workspace, [invoices, retries, portal])
  }
  writeLinearSeed(workspace, linearSeed(stage, ranges))
}

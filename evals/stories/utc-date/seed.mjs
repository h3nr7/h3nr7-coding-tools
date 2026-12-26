// The utc-date story: one small change, in the Reports app.
//
//   designed   the approved small-change design
//   bare       the same repo with no design at all, for a request that
//              arrives as a sentence
//
// Linear holds the Reports project and no issue at either stage.

import { fileURLToPath } from 'node:url'
import { checkStage, commit, push, startRepo, writeLinearSeed } from '../workspace.mjs'

const here = (name) => fileURLToPath(new URL(name, import.meta.url))

const STAGES = { designed: [], bare: [] }

export function seed(workspace, options) {
  checkStage('utc-date', STAGES, options)
  const { stage } = options
  startRepo(workspace, here('repo'), {
    message: 'Reports: the project instructions and the checks',
    date: '2026-11-09T09:00:00Z',
  })
  if (stage === 'designed') {
    commit(workspace, {
      from: here('designed'),
      message: "docs: design for report dates in the viewer's time zone",
      date: '2026-11-09T10:00:00Z',
    })
    push(workspace)
  }
  writeLinearSeed(workspace, {
    projects: [
      {
        name: 'Reports',
        summary: 'The Reports app: a list of reports, and a page for each.',
        status: 'In Progress',
      },
    ],
  })
}

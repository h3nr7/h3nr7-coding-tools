// The smoke story: the least a workspace needs for the kit to try itself
// out on the tiny plugin beside it.
//
//   ready   `main` and a branch, feature/smoke, with one commit of its
//           own, both here and on origin; a merged pull request for the
//           branch; and the issue EV-1 in backlog, with the script the
//           stand-in builder runs for it.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  checkStage,
  commit,
  git,
  push,
  startBranch,
  startRepo,
  writeGh,
  writeLinearSeed,
} from '../../../../stories/workspace.mjs'

const here = (name) => fileURLToPath(new URL(name, import.meta.url))
const REPO = here('../../repo')

const STAGES = { ready: [] }

export function seed(workspace, options) {
  checkStage('smoke', STAGES, options)
  startRepo(workspace, REPO, {
    message: 'Smoke: a workspace to try the kit in',
    date: '2026-12-01T09:00:00Z',
  })

  startBranch(workspace, 'feature/smoke')
  commit(workspace, {
    from: here('branch'),
    message: 'Smoke: work that is not on main (EV-1)',
    date: '2026-12-01T10:00:00Z',
  })
  push(workspace)
  const headRefOid = git(workspace, ['rev-parse', 'feature/smoke'])
  git(workspace, ['switch', '--quiet', 'main'])
  writeGh(workspace, [
    {
      number: 1,
      state: 'MERGED',
      headRefName: 'feature/smoke',
      headRefOid,
      mergedAt: '2026-12-01T11:00:00Z',
    },
  ])

  writeLinearSeed(workspace, {
    issues: [
      {
        id: 'EV-1',
        title: 'Try the eval kit',
        description: 'A run of the smoke skill sets this issue to the status the stand-in builder names.',
        status: 'Backlog',
      },
    ],
  })
  fs.cpSync(here('builder'), path.join(workspace, '.eval', 'builder'), { recursive: true })
}

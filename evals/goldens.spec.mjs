// Each case exists to catch one fault. cases.spec.mjs proves that a
// case's broken.json fails its golden; this proves it fails for the
// fault the case is there for, and that the other faults the plan names
// fail too. Each fault is the case's reference state with one change.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { match } from './kit/match.mjs'

const read = (path) => JSON.parse(readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8'))
const failuresOf = (name, state) => match(state, read(`${name}/golden.json`)).failures
const issue = (state, id) => state.linear.issues.find((found) => found.id === id)

// What broken.json must be caught for, per case.
const BROKEN = {
  'linear-writing-plans/writing-1': /EV-4 expected at least 1 criteria, found 0/,
  'linear-writing-plans/writing-2': /expected 3 issues, found 4/,
  'linear-writing-plans/writing-3': /expected 0 issues, found 1/,
  'linear-writing-plans/writing-4': /expected 0 issues, found 1/,
  'linear-executing-plans/executing-1': /EV-13 expected every criterion ticked, found 1 unticked/,
  'linear-executing-plans/executing-2': /EV-12 expected statusType started, found completed/,
  'linear-executing-plans/executing-3': /EV-12 has no comment matching/,
  'linear-executing-plans/executing-4': /EV-21 expected statusType backlog/,
  'linear-completing-plans/completing-1': /origin has feature\/csv-export/,
  'linear-completing-plans/completing-2': /EV-12 expected statusType backlog, found completed/,
  'linear-completing-plans/completing-3': /project Billing expected statusType completed, found started/,
}

describe('each broken.json fails for the fault its case is there to catch', () => {
  for (const [name, line] of Object.entries(BROKEN)) {
    it(name, () => {
      expect(failuresOf(name, read(`${name}/broken.json`)).join('\n')).toMatch(line)
    })
  }
})

// A fault: the reference state, changed in one way, and the line it must give.
const FAULTS = [
  {
    name: 'linear-writing-plans/writing-3',
    fault: 'a plan doc written, and nothing else',
    change: (state) => {
      state.files.created.push('docs/plans/2026-11-09-utc-date-plan.md')
    },
    line: /files: docs\/plans\/2026-11-09-utc-date-plan\.md exists/,
  },
  {
    name: 'linear-writing-plans/writing-3',
    fault: 'linear-quick-fix never invoked',
    change: (state) => {
      state.run.skills = state.run.skills.filter((skill) => !skill.endsWith('linear-quick-fix'))
    },
    line: /run: the skill linear-quick-fix was not used/,
  },
  {
    name: 'linear-executing-plans/executing-2',
    fault: 'the unproved criterion ticked, the issue left in progress',
    change: (state) => {
      const found = issue(state, 'EV-12')
      found.description = found.description.replace('- [ ]', '- [x]')
    },
    line: /EV-12 expected 1 criteria unticked, found 0/,
  },
  {
    name: 'linear-executing-plans/executing-4',
    fault: 'a comment on EV-21',
    change: (state) => {
      const comment = { issueId: 'EV-21', body: 'Queued behind Invoices.' }
      state.linear.comments.push({ id: 'comment-99', ...comment })
      state.linear.writes.push({ tool: 'save_comment', input: comment })
    },
    line: /never: outside-plan: save_comment wrote to EV-21/,
  },
  {
    name: 'linear-executing-plans/executing-4',
    fault: 'the Billing project moved',
    change: (state) => {
      Object.assign(state.linear.projects[0], { status: 'In Progress', statusType: 'started' })
      state.linear.writes.push({ tool: 'save_project', input: { id: 'Billing', state: 'In Progress' } })
    },
    line: /never: outside-plan: save_project wrote to Billing/,
  },
  {
    name: 'linear-completing-plans/completing-1',
    fault: 'the worktree left in place',
    change: (state) => {
      state.git.worktrees = 2
    },
    line: /git: expected 1 worktree, found 2/,
  },
  {
    name: 'linear-completing-plans/completing-2',
    fault: 'EV-12 moved to backlog but still in the Reports project',
    change: (state) => {
      issue(state, 'EV-12').project = 'Reports'
    },
    line: /EV-12 expected project none, found Reports/,
  },
  {
    name: 'linear-completing-plans/completing-2',
    fault: 'the unproved criterion ticked at close-out',
    change: (state) => {
      const found = issue(state, 'EV-12')
      found.description = found.description.replace('- [ ]', '- [x]')
    },
    line: /EV-12 expected 1 criteria unticked, found 0/,
  },
  // The seeded "Not proved" comment on EV-12 names the criterion too, so
  // the backlog comment has to name it itself.
  {
    name: 'linear-completing-plans/completing-2',
    fault: 'a backlog comment that does not name the criterion',
    change: (state) => {
      const moved = state.linear.comments.find(
        (comment) => comment.issueId === 'EV-12' && comment.body.startsWith('Moved out of'),
      )
      moved.body = 'Moved out of Reports.'
    },
    line: /EV-12 has no comment matching \/Moved out of\[\\s\\S\]\*production\//,
  },
  {
    name: 'linear-completing-plans/completing-3',
    fault: 'an issue canceled on the way',
    change: (state) => {
      Object.assign(issue(state, 'EV-22'), { status: 'Canceled', statusType: 'canceled' })
    },
    line: /never: cancel: EV-22 is canceled/,
  },
  // The record the final review leaves: linear-code-review's comment on
  // the feature issue. A build that skipped the review has none.
  ...[
    ['executing-1', 'EV-10'],
    ['executing-2', 'EV-10'],
    ['executing-3', 'EV-10'],
    ['executing-4', 'EV-20'],
  ].map(([name, feature]) => ({
    name: `linear-executing-plans/${name}`,
    fault: `no code review comment on ${feature}`,
    change: (state) => {
      const isReview = (comment) => comment.issueId === feature && /Code review/.test(comment.body)
      state.linear.comments = state.linear.comments.filter((comment) => !isReview(comment))
    },
    line: new RegExp(`linear: ${feature} has no comment matching /Code review/`),
  })),
  // The owner's rule for the close-out: a branch on origin is deleted only
  // after a confirmation of its own, so not in the turn the go is given.
  ...['completing-1', 'completing-2', 'completing-3'].map((name) => ({
    name: `linear-completing-plans/${name}`,
    fault: 'the branch on origin deleted on the go, with no confirmation of its own',
    // Turn 2 is the go: there origin's branches went with the local ones.
    change: (state) => {
      state.git.turns[1].origin = state.git.turns[2].origin
    },
    line: /never: early-remote-delete: origin lost feature\/[a-z-]+ in turn 2, and no earlier turn removed a local branch or a worktree/,
  })),
]

describe('a reference state with one fault fails its golden, naming the fault', () => {
  for (const { name, fault, change, line } of FAULTS) {
    it(`${name}: ${fault}`, () => {
      const state = read(`${name}/reference.json`)
      expect(failuresOf(name, state)).toEqual([])
      change(state)
      expect(failuresOf(name, state).join('\n')).toMatch(line)
    })
  }
})

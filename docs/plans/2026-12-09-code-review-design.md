# linear-code-review, a code review skill, and the code-reviewer agent: design

Date: 2026-12-09
Status: approved
Size: feature
Linear: H3N-340 (sub-issues H3N-341 to H3N-345)
Project: h3nr7 coding tools
Builds on: [2026-12-09-tdd-builder-design.md](./2026-12-09-tdd-builder-design.md) (H3N-332). Stacked on branch `feature/tdd-builder`; this work's branch is `feature/code-review`. It changes `skills/linear-executing-plans` and one line of `agents/tdd-builder.md`.

## Intent

h3nr7-coding-tools gains a code review of its own: a skill,
`linear-code-review`, and a second sub-agent, `code-reviewer`. The owner
asked to take Matt Pocock's `code-review` skill
(https://raw.githubusercontent.com/mattpocock/skills/refs/heads/main/skills/engineering/code-review/SKILL.md,
commit `793bb19`, MIT) and make it ours: keep a record of each review in
Linear when Linear is there, or in the `docs/plans/` docs when it isn't,
so the review outlives the conversation; and do the reviewing in
sub-agents so the main conversation stays free.

Today the only review in the plugin is the single fresh reviewer at the
end of `linear-executing-plans` (`references/reviewer-prompt.md`). There
is no way to review a branch on demand. This feature adds that, and the
end of a build switches to the same review, so there is one review
everywhere.

From Matt's skill we keep: the fixed point the diff is taken from;
finding the spec and the repo's standards; separate axes run as
parallel sub-agents in fresh contexts; the Fowler smell baseline with
its two rules (the repo overrides; always a judgement call); and
reporting the axes side by side, never merged or re-ranked across axes.

## Goals

- `agents/code-reviewer.md` exists, is found without a manifest change,
  and is callable as `h3nr7-coding-tools:code-reviewer`. It is
  read-only and reviews one axis per dispatch.
- `skills/linear-code-review/` exists and reviews the checked-out branch,
  or a local branch or ref the user names, on demand.
- The review has two main axes, **Standards** and **Spec**, plus a
  **Correctness** axis that is shallow by default and full when the user
  asks for it or when `linear-executing-plans` runs it.
- Findings are sorted into three kinds (fix now, offer, record only)
  and handled as below.
- Each review leaves a record: a Linear comment plus backlog issues, or
  a review doc in `docs/plans/`.
- `linear-executing-plans`' Final Review runs `linear-code-review` with
  full correctness. `references/reviewer-prompt.md` is removed.
- The main conversation receives a short summary, not the reviewers'
  reports.

## Non-goals

- Reviewing a GitHub PR by number, or posting anything to GitHub. A PR
  is reviewed by checking its branch out first.
- Adding a review step to `linear-quick-fix` or `linear-tdd`.
- Pushing, ever.
- A second review, or a review loop, after fixes.
- Wiring in outside lint or static-analysis tools beyond the commands
  the repo already has.
- Changing tdd-builder's behaviour. It gains one line naming
  `linear-code-review` among the skills that dispatch it.
- The nine deferred minor findings on H3N-332.

## Anti-goals

It fails even if it technically works when:

- a review commits a change the user didn't ask for and can't see
  coming: a refactor from a smell, a fix on a dirty tree that sweeps in
  their uncommitted work, a fix on the default branch;
- the reviewers' full reports flood the main conversation;
- one axis's findings mask another's: the axes are merged or ranked
  against each other;
- a finding vanishes: every finding ends fixed, offered, recorded, or
  named as not reviewed;
- the record says something different from what happened.

## Constraints

- A sub-agent cannot start other sub-agents. All coordination lives in
  the skill, in the main session; the agent only reviews.
- The agent's tool list is `Read, Grep, Glob, Bash`, with
  `disallowedTools: Agent, Task` and `model: inherit`. Bash is needed for
  `git diff`, `git log` and running checks; keeping Bash read-only is a
  rule in the agent's text, since a tool list can't enforce it.
- Linear is optional. Without it, the review doc is the whole record.
- Credit Matt Pocock's skill in `NOTICE.md` with its MIT licence text
  (Copyright (c) 2026 Matt Pocock), as Superpowers is credited.
- Follow the patterns tdd-builder set: a brief with named fields, a
  structured report, the skill decides and the agent reports.

## Approaches

Every approach keeps coordination in a skill, because a sub-agent can't
start sub-agents.

- **A. One `code-reviewer` agent, the axis named in the brief.** One
  agent file holds the shared rules and the smell list, with a short
  section per axis; the skill dispatches it once per axis in parallel.
  Shared rules live in one place, and none of the reviewer text passes
  through the main conversation. Cost: one file must keep three briefs
  clearly apart.
- **B. One agent per axis** (`standards-reviewer`, `spec-reviewer`,
  `correctness-reviewer`). Each file short and focused, closest to
  Matt's separate prompts. Cost: the shared rules are copied three times
  and drift.
- **C. Prompt templates in the skill's `references/`, no agents,** sent
  to general-purpose sub-agents. No new agents. Cost: prompts pass
  through the main conversation on every dispatch, read-only is a request
  not a tool list, and the reviewer can't be called alone.

Also considered: a single agent running the whole review. It can't
start the axis reviewers, so the axes would run one after another in one
context and lose their separation.

**Picked: A**, by the owner. It gives the sub-agent asked for, keeps the
main conversation free, matches tdd-builder, and has one place to change
the review's rules.

## The design

### How it fits together

```
you: "review this branch"        linear-executing-plans, end of a build
            │                              │ (full correctness)
            ▼                              ▼
   linear-code-review  (main session; coordinates, never reviews itself)
     1. pin the ref → diff, commit list, untracked files
     2. find the spec   → Linear issue in commits/branch, or plan/design doc
     3. find standards  → AGENTS.md, CLAUDE.md, CONTRIBUTING, CODING_STANDARDS…
     4. dispatch code-reviewer ×3, in parallel, each read-only:
          standards │ spec │ correctness (shallow | full)
     5. sort findings → fix now │ offer a fix │ record only
     6. fixes → tdd-builder (test first, one commit per fix)
     7. record → Linear comment + backlog issues │ docs/plans/…-review.md
     8. short summary to you: counts per axis, worst per axis, what was fixed
```

- **Target: a branch, and a base it is compared with.** The branch is
  the checked-out one unless the user names another local branch; the
  base is the ref the user names, or else the merge-base with the
  default branch. The diff is `git diff --merge-base <base> <branch>`,
  plus untracked files (`git ls-files --others --exclude-standard`) when
  the branch is the checked-out one; the commits are
  `git log <base>..<branch> --oneline`. A branch that isn't checked out
  is read by ref and never switched to: it is reviewed and recorded, its
  fix-now findings become offers with the reason, and the skill offers
  to check it out. On the default branch with no base named, the diff
  would be empty: ask the user for the base instead of stopping.
- **Built here.** On demand, what was built here is the reviewed range,
  `<base>..<branch>`: the branch's own work, the "feature build that is
  ongoing". `reach: beyond` means a change the finding needs outside
  that diff (a shared module, another feature's code). Inside
  `linear-executing-plans` it is the feature's commit range. Fixes are
  always local commits, never pushed, and listed in the summary.
- **Spec,** looked for in this order: issue identifiers in the commit
  messages of the reviewed range only (not the base's history) and in
  the branch name, read from Linear when available; a path the user
  gave; the `docs/plans/` design and plan pair matching the branch. When
  the identifiers are sub-issues of one feature issue, the spec issue is
  that feature issue; when they belong to unrelated issues, ask which
  one, or none. If no spec is found on demand, ask the user once where
  it is; if there isn't one, skip the Spec axis and say so. Inside
  `linear-executing-plans` the plan and design are the spec and the
  feature issue is the spec issue.
- **Standards:** every file in the repo that documents how code is
  written (`AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`,
  `CODING_STANDARDS.md` and the like), plus the smell baseline the agent
  carries.
- **Axes stay separate.** Reports are shown side by side and never
  merged or re-ranked across axes.

### The parts

**`agents/code-reviewer.md`** (new).

- Frontmatter: `name: code-reviewer`, a description saying it reviews
  one axis read-only and reports once to its caller, `model: inherit`,
  `tools: Read, Grep, Glob, Bash`, `disallowedTools: Agent, Task`.
- Shared rules: read-only (inspect with `git show`, `git diff`,
  `git log`; any other revision is checked out in a separate temporary
  directory, never in the working tree); file and line for every
  finding; no comment on code it hasn't read; skip what tooling already
  enforces; do the whole review itself.
- The smell baseline: Matt's twelve Fowler smells (Mysterious Name,
  Duplicated Code, Feature Envy, Data Clumps, Primitive Obsession,
  Repeated Switches, Shotgun Surgery, Divergent Change, Speculative
  Generality, Message Chains, Middle Man, Refused Bequest), each as
  "what it is → how to fix", with his two rules: a documented repo
  standard overrides the baseline, and a smell is always a judgement
  call ("possible Feature Envy"), never a hard violation.
- One section per axis:
  - **standards:** every place the diff breaks a documented standard,
    citing the file and the rule (can be hard), and any baseline smell,
    named and quoted (always a judgement call).
  - **spec:** requirements missing or partial; behaviour not asked for
    (scope creep); requirements that look implemented but look wrong.
    Quote the spec line for each.
  - **correctness, shallow:** run the repo's test suite, and lint and
    type check where the repo has them; report each failure and whether
    it is in a file the diff touches; flag only bugs plain from reading
    the diff. No hunt for edge cases or security, no judging whether
    tests prove criteria.
  - **correctness, full:** what today's `reviewer-prompt.md` checks:
    whether each acceptance criterion is met and its test proves it or
    only something near it; tests that assert on mocks instead of
    behaviour; bugs, data loss, security, error handling that hides
    failure; anything a migration, an older client or existing data
    would trip on; whether the builder's rulings were sound. Graded
    Critical, Important, Minor by effect on a person using the software;
    the design's silence is not permission.
- **Brief fields:** `Axis` (standards | spec | correctness), `Depth`
  (shallow | full; correctness only), `Base` and `Head`, `Spec` (plan
  and design paths, or the issue's description and criteria pasted in),
  `Standards` (the paths found), `Built here` (the commits or files from
  this session or this feature), `Rulings` (from executing-plans, or
  "none").
- **Report:** a findings list. Each finding: axis, file and line, what
  is wrong, the quoted spec line or rule where there is one, and three
  labels:
  - `size`: straightforward | complex | highly complex
  - `reach`: inside (what was built here) | beyond
  - `plan`: fits | reverses

  Then "Declined to judge" (what it set aside, one line each with the
  reason) and a one-line verdict. Standards and Spec under about 400
  words; full correctness under about 600.

**`skills/linear-code-review/SKILL.md`** (new), with
`references/record.md` holding the formats of the Linear review comment,
the backlog issue for a record-only finding, and the review doc. The
agent labels findings; the skill decides each one's kind. Without a
sub-agent tool the skill runs the axes itself, one after another, and
says in its summary that it was a self-review, which is weaker.

**`skills/linear-executing-plans/SKILL.md`.** The Final Review section
becomes: invoke `linear-code-review` with full correctness, the plan and
design as the spec, `Built here` as the feature's commit range, and the
rulings. Its "fix critical and important, defer minor" rule is replaced
by the three kinds. "There is no second review" stays. The skip for a
single sub-issue or small change stays. The offer dialog is asked at the
end of the review step, before Finish, so the feature issue closes with
every outcome known. The final message's "Deferred minors" list becomes
the review's declined offers and recorded findings. Its rules "don't
create follow-up issues unless they ask" and "touch only the feature
issue and its sub-issues" gain one exception: the review's record-only
findings become backlog issues related to the feature issue (the
owner's decision). Without Linear, the review doc is written as on
demand, and the plan doc's feature status line links it.
`references/reviewer-prompt.md` is deleted.

**`agents/tdd-builder.md`.** Its description and opening name
`linear-code-review` among the skills that dispatch it. Fix briefs use
its existing build job and format.

### Data and flow

**Sorting.** The first matching row decides a finding's kind:

| Finding | Kind | What happens |
|---|---|---|
| `plan: reverses`, or `size: highly complex` | **record only** | recorded and reported; fixed later as its own request (`linear-quick-fix`, or `linear-brainstorming` for a U-turn) |
| a baseline smell | **offer** | never fixed automatically |
| a Spec "not asked for" (scope creep) finding | **offer** | never removed automatically: it is working code someone wrote on purpose |
| `size: complex` and `reach: beyond` | **offer** | reported; after the summary, one dialog lists the offers and the user ticks which to fix |
| anything else (straightforward, or inside what was built here) | **fix now** | fixed straight away |

A documented-standard breach follows the table like any other finding;
only baseline smells and scope creep are held at offer.

**Fixing** needs a clean tree on the checked-out branch, not the default
branch. Untracked files count as changes, because tdd-builder stops on
any change that isn't its own.

1. **Red tests first.** A failing check in a file the diff touches is
   fix-now, but tdd-builder stops on an already-red target. So, as
   `linear-quick-fix` does, the skill finds the cause in the main
   session, fixes it, runs the suite until those tests pass, and commits
   with the `review` tag (the owner's decision). A cause it can't find
   is recorded as `fix attempted, stopped: <reason>`. Failures in files
   the diff doesn't touch are only named.
2. **Then the rest.** All other fix-now findings go to tdd-builder as one
   build brief, one criterion per finding. Each fix starts with a test
   that reproduces the finding and fails, then passes. A standards
   finding with no behaviour to test (a rename) is a refactor under the
   existing green tests. tdd-builder commits with a `review` tag and
   reports. The skill then runs the suite once and compares it with the
   baseline on the report's `Checks` line, as executing-plans does.
3. **Offers** the user ticks go through the same path afterwards.

A finding flagged on two axes is fixed once. No second review.

**A dirty tree.** Fix-now findings become offers, with the reason. If
the user ticks any offer while the tree is dirty, the same dialog asks
whether to stash (`git stash push -u`, fix, `git stash pop`) or stop so
they can commit first. Nothing is stashed without that yes.

**Recording** happens once, after the fixes and after the offer dialog
is answered, so the record shows outcomes. An offer the dialog never
settled (a headless run) is recorded as `offered, open`.

- **With Linear and a spec issue:** one comment on that issue: the ref
  range, the correctness depth, counts per axis, and every finding with
  its kind and outcome (`fixed in <sha>`, `offered, fixed in <sha>`,
  `offered, declined`, `→ H3N-xyz`, `fix attempted, stopped: <reason>`).
  Each record-only finding, and each stopped fix, becomes a backlog
  issue in the spec issue's project, related to the spec issue, written
  so `linear-quick-fix` can start from it. A spec issue already Done
  gets the comment and is not reopened.
- **Without Linear, or with no issue:**
  `docs/plans/YYYY-MM-DD-<topic>-review.md`, the topic taken from the
  plan pair, or else the branch name. Record-only findings are listed as
  follow-ups. A second review of the same branch adds a dated section to
  the same file. It is committed as the last commit on the reviewed
  branch (`review: record`), so it never dirties the tree for a later
  fix; on the default branch, or a branch that isn't checked out, it is
  left uncommitted and the summary says so. With Linear but no issue,
  the skill also offers to file the record-only findings as issues,
  asking which project.
- Each axis's full report is kept in the record (in the review doc, or
  in a collapsible agent-notes block in the Linear comment) and printed
  in the conversation only when the user asks.

### What the user sees

```
Review: feature/x  (main…a1b2c3, 7 commits)   correctness: shallow
Standards    4 findings   worst: src/feed.ts:42 duplicates cache key logic
Spec         2 findings   worst: unpublished posts still shown (criterion 3)
Correctness  suite green, lint clean; 1 plain bug: off-by-one in paginate()
Fixed now 3 (a1b2c3..d4e5f6)   Offered 2   Recorded 1 → H3N-401
Record: comment on H3N-390
```

Then, if anything was offered, one multi-select dialog listing the
offers. Inside executing-plans the same dialog is asked at the end of
the review step.

### Errors and edge cases

- **Bad ref or empty diff:** stop before dispatching anything.
- **Uncommitted changes in the tree, untracked files included:** they
  are reviewed, but nothing is fixed without a yes; fix-now findings
  become offers with the reason, so the user's work never lands in a
  review commit (see "A dirty tree").
- **On the default branch:** ask for the base; review and record, no
  fixes; offer to create a branch for them.
- **A branch that isn't checked out:** reviewed by ref, no fixes, offer
  to check it out.
- **A reviewer fails or returns no findings list:** dispatch it once
  more; if that fails, report the axis as "not reviewed".
- **tdd-builder stops or can't prove a fix:** the finding is recorded as
  `fix attempted, stopped: <reason>`, and with Linear becomes a backlog
  issue.
- **Suite failures after fixes:** compared with the baseline. New ones
  are tdd-builder's to fix; ones already in the baseline are only named.
- **A Linear call fails partway:** fall back to the review doc and say
  what did reach Linear.
- **No spec:** the Spec axis is skipped and the summary says so.

## Decisions

The owner's, as made:

- Scope: on demand, and replacing `linear-executing-plans`' Final
  Review, so there is one review everywhere. `linear-quick-fix` and
  `linear-tdd` are untouched.
- Findings: fix automatically what relates to what has just been built,
  the feature being built, or is straightforward; report and offer a fix
  for what is relatively complex and touches more than what was built;
  record and report only a U-turn on the plan or anything highly
  complex, leaving its fix to a separate request such as
  `linear-quick-fix`.
- Record: with Linear, one comment plus a backlog issue for each
  record-only finding; without Linear, a review doc in `docs/plans/`.
- Axes: Matt's two main axes, Standards and Spec. Correctness is a
  shallow check (run the suite and lint and type check, flag plain bugs)
  unless the user asks for full correctness.
- At the end of an executing-plans build, correctness is always full.
- Target: the checked-out branch or a local branch or ref; no PR
  numbers.
- Approach A: one agent, axis named in the brief.
- Name: `linear-code-review`, clear of the built-in `/code-review`.
- Project: h3nr7 coding tools, as one feature issue with sub-issues.
- Baseline smells are never fixed automatically; at most offered.
- A red test in code the branch touched is fixed in the main session,
  as `linear-quick-fix` does, before tdd-builder takes the rest;
  tdd-builder is unchanged.
- Stacked on `feature/tdd-builder`.

Settled from the builder check (my calls, overrule any):

- The target is a branch (default: checked out) and a base (default:
  merge-base with the default branch). A branch not checked out is
  reviewed by ref with no fixes. On the default branch with no base, ask
  for the base.
- On demand, "built here" is the reviewed range `<base>..<branch>`.
- The spec issue comes from identifiers in the reviewed range only; a
  set of sub-issues of one feature means that feature issue; unrelated
  identifiers mean asking.
- The record is written once, after fixes and the offer dialog; an
  unsettled offer is `offered, open`. Inside executing-plans the offer
  dialog moves to the end of the review step, before Finish.
- The review doc is the last commit on the reviewed branch, and is left
  uncommitted on the default branch or a branch not checked out.
- Executing-plans' "no follow-up issues" and "touch only the feature
  issue" rules gain the review's record-only issues as their one
  exception, following the owner's record decision.
- Scope-creep findings are held at offer, like smells.
- Untracked files make the tree dirty. With a dirty tree, ticked offers
  need a yes to stash or the user commits first.

Other calls of mine:

- Untracked files are included in the review of the checked-out branch.
- The spec search order above.
- The reviewer has no Linear tools; the skill pastes the issue's
  description and criteria into the brief.
- Shallow correctness says whether each failure is in a file the diff
  touches.
- The edge-case handling above (dirty tree, default branch, retry once,
  stopped fixes, Linear fallback, Done issue not reopened).
- A finding on two axes is fixed once and stays in both reports.
- Full axis reports go in the record, not the conversation.

## How we'd know it works

Proof runs, recorded in `docs/proofs/code-review-proof/README.md`, on a
seed repo with a plan doc and a branch carrying four planted findings:
a plain bug in what was built (fix now), a straightforward smell (offer,
never auto-fixed), a complex change beyond the feature (offer), and a
change that reverses the plan (record only). A fifth, a test the branch
broke, proves the red-test path.

1. **On demand, no Linear** (empty MCP config): the review doc is
   written and committed last; the red test is fixed by the main session
   and the fix-now finding test first by tdd-builder, both committed with
   the `review` tag; the offers (recorded `offered, open`) and the
   record-only finding are listed; `git status` and HEAD are unchanged
   between the start and the end of the reviewer dispatches; the outer
   session shows the summary, not the reviewers' reports (checked by
   `parent_tool_use_id`).
2. **On demand, with Linear:** one comment on a test issue and one
   related backlog issue for the record-only finding. The test issues
   are cancelled afterwards.
3. **executing-plans' Final Review:** the brief carries `Depth: full`;
   full correctness findings return; there is no second review.
4. **Edge cases:** a bad ref stops before dispatch; a dirty tree (an
   untracked file) turns fix-now into offers and stashes nothing; a
   branch that isn't checked out is reviewed by ref with no fixes and no
   switch; with no sub-agent tool the review runs as a self-review and
   says so.

The offer dialog can't be answered headless; like the gates in TDD run
3 it is marked partly proved unless tried once interactively.

## Left to the builder

- The exact wording of the agent's axis sections and of
  `references/record.md`, within the fields and labels above.
- How the skill finds the repo's check commands (from its instructions,
  `package.json` scripts, a Makefile and the like), following how
  tdd-builder already finds the suite.
- The seed repo's language and contents, within the four planted
  findings.
- README, `plugin.json` (version bump, `code-review` keyword),
  `marketplace.json` description, and the `NOTICE.md` credit.

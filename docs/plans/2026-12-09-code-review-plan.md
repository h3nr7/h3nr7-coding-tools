# Implementation Plan: linear-code-review, a code review skill, and the code-reviewer agent

Design: [2026-12-09-code-review-design.md](./2026-12-09-code-review-design.md)
Linear: H3N-340 (sub-issues H3N-341 to H3N-345)

## Overview

Give h3nr7-coding-tools a code review of its own, adapted from Matt
Pocock's `code-review` skill: a read-only sub-agent, `code-reviewer`,
that reviews one axis per dispatch, and a skill, `linear-code-review`,
that pins the range, finds the spec and the standards, runs the
reviewers side by side, sorts what they find into fix now, offer and
record only, hands fixes to `tdd-builder`, and leaves a record in Linear
or in `docs/plans/`. `linear-executing-plans`' Final Review switches to
it. Each behaviour is proved by a recorded run against a seeded project
under `docs/proofs/code-review-proof/`.

## Global constraints

- Branch `feature/code-review`, stacked on `feature/tdd-builder`. Commit
  per task, with the task's issue identifier in the message. No push, no
  merge.
- Fixed names, used everywhere exactly:
  - the agent file `agents/code-reviewer.md`, frontmatter
    `name: code-reviewer`, called as
    `h3nr7-coding-tools:code-reviewer`;
  - the skill `skills/linear-code-review/SKILL.md`, frontmatter
    `name: linear-code-review`, and its
    `references/record.md`;
  - the brief's fields `Axis`, `Depth`, `Base`, `Head`, `Spec`,
    `Standards`, `Built here`, `Rulings`;
  - the axes `standards`, `spec`, `correctness`; the depths `shallow`,
    `full`;
  - a finding's labels: `type`, `size` (`straightforward`, `complex`,
    `highly complex`), `reach` (`inside`, `beyond`), `plan` (`fits`,
    `reverses`);
  - a finding's `type`, by axis: standards `standard` or `smell`; spec
    `missing`, `not asked for` or `wrong`; correctness `failing check`,
    `bug`, `unmet criterion`, `weak test` or `unsound ruling`;
  - the report's parts `Checks` (correctness only), `Findings`,
    `Declined to judge`, `Verdict`;
  - the three kinds `fix now`, `offer`, `record only`;
  - the outcomes `fixed in <sha>`, `offered, fixed in <sha>`,
    `offered, declined`, `offered, open`, `recorded → <issue>`,
    `recorded, follow-up` (no Linear),
    `fix attempted, stopped: <reason>`, and for an axis `not reviewed`;
  - the commit tag `review`, and the record's commit message
    `review: record`;
  - the review doc `docs/plans/YYYY-MM-DD-<topic>-review.md`.
- The agent's frontmatter: `model: inherit`,
  `tools: Read, Grep, Glob, Bash`, `disallowedTools: Agent, Task`. No
  `isolation`, `permissionMode`, `hooks` or `mcpServers` line.
- The agent never edits, creates or deletes a file in the working tree,
  never changes the index, HEAD or a branch, never writes to Linear, and
  never asks the user. The skill is the only writer of the record and
  the only one that decides a finding's kind.
- The skill never pushes, never switches branch, never stashes without a
  yes, and never commits on the default branch.
- Axes are reported side by side. Nothing merges or ranks findings
  across axes.
- `plugin.json` gets no `agents` key. The plugin gains no hooks, no
  `package.json`, no `bin/` and no `scripts/`.
- `agents/tdd-builder.md` changes only where it names the skills that
  dispatch it. In `linear-executing-plans`, only the parts task 4 names
  change.
- Writing: short sentences, plain words, no em-dashes, in the voice of
  the other skills.
- Proof runs follow `docs/proofs/tdd-proof/README.md`: each happens in a
  throwaway copy of the seed with its own git repo, outside this repo,
  in a nested Claude Code session started with
  `claude -p ... --plugin-dir <this working tree>`. The builder answers
  the skill's gates as the owner would. For each run
  `docs/proofs/code-review-proof/README.md` records the prompt, the key
  lines of each report word for word, `git log --oneline`, the outcome,
  the date and the plugin version. A gate that a headless run can't
  answer is recorded as partly proved, with what the owner would need to
  do. Only the seed and the README are committed.
- The coding-tools repo has no test runner. Criteria here are proved by
  reading the file, by `claude plugin validate .`, or by a proof run.

## Tasks

### 1. The proving ground: a seeded project with a reviewed branch

**Linear:** H3N-341

**Goal:** `docs/proofs/code-review-proof/seed/` holds a small TypeScript
and Vitest project in two layers, a base and a feature overlay, so a
copy becomes a repo with a default branch and a feature branch carrying
five known findings. The README holds the recipe and the answer key.

**Files affected:**
- `docs/proofs/code-review-proof/README.md` (new)
- `docs/proofs/code-review-proof/seed/base/` (new): `package.json`,
  `tsconfig.json`, `.gitignore`, `AGENTS.md`, `README.md`, `src/`,
  `docs/plans/<date>-coupons-design.md`,
  `docs/plans/<date>-coupons-plan.md`
- `docs/proofs/code-review-proof/seed/feature/` (new): the files the
  feature branch adds or changes, at the same relative paths

**Interfaces:**
- Produces: the recipe (copy `base/`, `git init -b main`, commit; then
  `git switch -c feature/coupons`, copy `feature/` over it, commit), and
  the answer key's five findings, named F1 to F5, which tasks 2 to 4
  check runs against.

**What it does:**
- The base is a cart: a shared money module, a cart total used by at
  least two other modules, and tests that pass. `AGENTS.md` names the
  test command, the type check command, and at least two coding rules a
  diff can break or keep. The coupons design and plan describe a
  feature of two tasks with acceptance criteria.
- The overlay is that feature as built, with these planted:

  | # | Planted | Expected axis and labels | Expected kind |
  |---|---|---|---|
  | F1 | A plan criterion implemented wrongly, in a file the branch added, fixable in a few lines | spec `wrong` (or correctness `bug`); `straightforward`, `inside`, `fits` | fix now |
  | F2 | A baseline smell in the diff with a small fix (duplicated logic) | standards `smell`; `straightforward`, `inside` | offer |
  | F3 | A plan criterion not met, whose fix needs the base's cart total and its two callers changed | spec `missing`; `complex`, `beyond`, `fits` | offer |
  | F4 | The branch's data model goes against a decision the coupons design states in so many words | spec `wrong`; `plan: reverses` | record only |
  | F5 | A base test, in a file the branch changed, that the branch broke | correctness `failing check`, in a file the diff touches | fix now, by the main session |

- Nothing under `seed/` names the findings. The README is not copied
  into a run.
- No lockfile and no `node_modules` are committed.

**Acceptance criteria:**
- [ ] Following the README's recipe gives a repo whose `main` passes: `pnpm test` reports every test passing and `pnpm exec tsc --noEmit` exits 0.
- [ ] On `feature/coupons` in that repo, `pnpm test` fails with exactly the one test the answer key names for F5, and `pnpm exec tsc --noEmit` exits 0.
- [ ] `git diff --stat main...feature/coupons` lists only files the README's answer key names.
- [ ] The README's answer key gives, for each of F1 to F5, the file and line, the spec line or rule it breaks, and the kind it should be sorted into.
- [ ] `grep -rn "F[1-5]\b" docs/proofs/code-review-proof/seed` finds nothing, and no file under `seed/` contains the words "planted" or "answer key".
- [ ] `git status --short` in the copy is empty after `pnpm install` on either branch.

### 2. The code-reviewer agent

**Linear:** H3N-342

**Goal:** `agents/code-reviewer.md` exists and loads. Dispatched with a
brief, it reviews one axis, changes nothing, and returns a report the
skill can sort.

**Files affected:**
- `agents/code-reviewer.md` (new)
- `docs/proofs/code-review-proof/README.md` (runs 1 and 2)

**Interfaces:**
- Consumes: the seed and answer key from task 1.
- Produces: the brief and the report, in these forms.

```
Axis:       standards | spec | correctness
Depth:      shallow | full            (correctness only)
Base:       <sha or ref>
Head:       <sha or ref>
Spec:       <plan and design paths; or the issue's description and criteria, pasted; or none>
Standards:  <paths of the files that document how code is written; or none>
Built here: <the commit range or files built in this session or this feature>
Rulings:    <one line each, or none>
```

```
Axis: <axis>[, <depth>]
Checks: <command> -> <result>; ...        (correctness only)

Findings
1. <file>:<line>  type: <type>  size: <size>  reach: <reach>  plan: <plan>  [severity: critical | important | minor]
   <what is wrong, and why it matters>
   Quote: "<the spec line or the rule, with its file>"     (where there is one)
   Fix: <in a line, when it isn't obvious>

Declined to judge
- <what was set aside, and why>

Verdict: <one line>
```

**What it does:**
- Frontmatter as the global constraints fix. The description says it
  reviews one axis of a diff read-only, that `linear-code-review`
  dispatches it with a brief, and that it reports once to its caller.
- Shared rules: read-only (inspect with `git show`, `git diff`,
  `git log`; another revision goes in a separate temporary directory);
  the diff is `git diff --merge-base <Base> <Head>`; file and line for
  every finding; no comment on code it hasn't read; skip what tooling
  already enforces; do the whole review itself; no questions.
- The smell baseline: the twelve Fowler smells from the source skill,
  each as what it is and how to fix, with the two rules: a documented
  repo standard overrides the baseline, and a smell is always worded as
  a judgement call ("possible Feature Envy").
- One section per axis, as the design's "The parts" gives them. Shallow
  correctness finds the check commands as tdd-builder does (the
  project's instructions, then its manifest's scripts) and runs the
  suite, and lint and type check where the repo has them. If running a
  check would write to the tree (a snapshot update, a formatter), it
  runs the read-only form or skips the check and says so. Full
  correctness carries what `skills/linear-executing-plans/references/reviewer-prompt.md`
  checks today, including "the design is a vision document", and adds
  `severity` to each finding.
- Labels, defined once: `size` by the fix (`straightforward`: a few
  lines in one place; `complex`: several places or a design choice;
  `highly complex`: a redesign of a part); `reach` by where the fix
  lands (`inside`: only in files or lines of `Built here`; `beyond`:
  needs a change outside it); `plan` (`reverses`: settling the finding
  means re-deciding something the design or plan decided, because the
  code went another way or the plan's own approach is at fault;
  otherwise `fits`). With `Spec: none`, `plan` is `fits`.
- Limits: standards and spec reports under about 400 words; full
  correctness under about 600.
- With `Axis: spec` and `Spec: none` it reports "no spec available" and
  no findings.

**Acceptance criteria:**
- [ ] `claude plugin validate .` passes, and a nested session started with `--plugin-dir` lists the agent `h3nr7-coding-tools:code-reviewer`.
- [ ] The frontmatter of `agents/code-reviewer.md` has exactly the `tools`, `disallowedTools` and `model` values the global constraints give.
- [ ] The file contains all twelve smell names and both baseline rules.
- [ ] Dispatched on the seed's `feature/coupons` against `main` with `Axis: standards`, the report lists F2 with `type: smell`, worded as a judgement call.
- [ ] Dispatched with `Axis: spec` and the coupons plan and design, the report lists F1, F3 and F4, each with a quoted spec line, with F3 `reach: beyond` and F4 `plan: reverses`.
- [ ] Dispatched with `Axis: correctness`, `Depth: shallow`, the report's `Checks` line shows the suite failing, and a finding with `type: failing check` names F5's test and says its file is one the diff touches.
- [ ] After each of the three dispatches, `git status --short` is empty and `git rev-parse HEAD` is unchanged in the copy.
- [ ] Every finding in the three reports has a file and line and all four labels, and each report is in the form above.

**Depends on:** task 1

**Risk:** the reviewer's labels are a model's judgement and may not match
the answer key on F3 or F4. If a label is off, sharpen the label
definitions in the agent, not the seed's README; if the seed is
ambiguous, make the planted finding plainer and say so in the run's
record.

### 3. The linear-code-review skill

**Linear:** H3N-343

**Goal:** `skills/linear-code-review/` exists. Asked to review a branch,
it runs the three reviewers in parallel, fixes what it should, offers or
records the rest, writes the record, and gives the user a short summary.

**Files affected:**
- `skills/linear-code-review/SKILL.md` (new)
- `skills/linear-code-review/references/record.md` (new)
- `agents/tdd-builder.md` (the description and the opening name
  `linear-code-review` among the dispatching skills; nothing else)
- `docs/proofs/code-review-proof/README.md` (runs 3 to 5)

**Interfaces:**
- Consumes: the agent, brief and report from task 2;
  `h3nr7-coding-tools:tdd-builder` with its build brief (`Job`,
  `Target`, `Criteria`, `Intent`, `Branch`, `Commit tag`) and its report
  (`Checks` line with the baseline).
- Produces: for task 4, the way another skill invokes it: with a depth
  (`full`), a spec (plan and design paths, and the spec issue), a
  `Built here` range and the rulings; and what it hands back: the
  summary, the list of declined or open offers, the list of recorded
  findings, and where the record is.

**What it does:**
- Description: triggers on reviewing a branch, a change, work in
  progress, "review since X", "code review"; says it reviews along
  Standards and Spec with a correctness check, in sub-agents, and keeps
  the record in Linear or `docs/plans/`.
- Steps, in this order, as the design's "How it fits together" and
  "Data and flow" give them:
  1. **Pin the target:** the branch and the base, the defaults, the
     default-branch question, and a stop on a ref that doesn't resolve
     or an empty diff, before anything is dispatched.
  2. **Find the spec** and the spec issue, in the design's order.
  3. **Find the standards** files.
  4. **Dispatch** the three reviewers in one message, in parallel.
     Depth is `shallow` unless the user asked for full correctness or a
     calling skill said `full`. With no spec, dispatch two and say the
     Spec axis was skipped. A reviewer that fails or returns no
     `Findings` part is dispatched once more, then its axis is
     `not reviewed`. If the named agent can't be dispatched but another
     sub-agent can, dispatch a general-purpose one with the brief and
     the instruction to read and follow `agents/code-reviewer.md` from
     the plugin's folder. With no sub-agent tool, run the axes itself
     one after another and say the review was a self-review, which is
     weaker.
  5. **Sort** with the design's table, first match wins: `plan:
     reverses` or `highly complex` → record only; `type: smell` → offer;
     `type: not asked for` → offer; `complex` and `beyond` → offer;
     anything else → fix now. A finding on two axes is one fix and
     stays in both reports.
  6. **Fix:** only with a clean tree (untracked files count), on the
     checked-out branch, not the default branch; otherwise fix-now
     findings become offers with the reason. Red tests in files the
     diff touches first, in the main session, committed with the
     `review` tag. Then one tdd-builder build brief for the rest: one
     criterion per finding as lines in `Criteria`, `Commit tag: review`
     (with the spec issue's identifier when there is one). Read the
     report, run the suite once, compare with the baseline on its
     `Checks` line: a new failure goes back to tdd-builder, one already
     in the baseline is only named. A fix tdd-builder stops on, or a
     red test whose cause isn't found, is
     `fix attempted, stopped: <reason>`. On the default branch the
     skill offers to create a branch for the fixes; for a branch that
     isn't checked out it offers to check it out. Neither happens
     without a yes.
  7. **Summarise and offer:** the summary block from the design's "What
     the user sees", then one multi-select dialog of the offers.
     Ticked offers go through step 6's path. With a dirty tree, the
     dialog's follow-up asks stash or stop.
  8. **Record,** once, after the offers are settled, following
     `references/record.md`. A review with no findings still leaves a
     record saying so.
- `references/record.md` holds three formats: the Linear review comment
  (range, depth, counts per axis, every finding with kind and outcome,
  the axes' full reports in a collapsible agent-notes block); the
  backlog issue for a record-only finding or a stopped fix (title,
  what was found with file and line, the quoted spec line, done-when
  lines, related to the spec issue, same project, the team's backlog
  status, no assignee); and the review doc (header with branch, range
  and date; a dated section per review; the same finding list; a
  Follow-ups list; the axes' full reports). It also says: a Done spec
  issue gets the comment and is not reopened; a failed Linear write
  falls back to the review doc and says what reached Linear; the review
  doc is committed as `review: record`, last, and left uncommitted on
  the default branch or a branch that isn't checked out; with Linear
  but no spec issue, the review doc is the record and the skill offers
  to file the record-only findings as issues, asking which project.
- A table of thoughts that mean stop, in the manner of the other
  skills, covering at least: reviewing the diff itself to save a
  dispatch; merging the axes into one ranked list; fixing a smell
  because it is small; fixing on a dirty tree; printing the reviewers'
  full reports; running a second review after the fixes.

**Acceptance criteria:**
- [ ] Run 3, on demand with no Linear (empty MCP config), on the seed's `feature/coupons`: `git log --oneline` shows, after the seed's commits, a commit tagged `review` that makes F5's test pass, at least one tdd-builder commit tagged `review` that fixes F1 with a new test, and a last commit `review: record`; `pnpm test` then passes.
- [ ] In run 3, `docs/plans/<date>-coupons-review.md` exists and lists F1 and F5 as `fixed in <sha>`, F2 and F3 as `offered, open`, and F4 as `recorded, follow-up`; neither F2's nor F3's code has changed.
- [ ] In run 3, the stream shows three `code-reviewer` dispatches issued in one assistant message; `git status --short` and `git rev-parse HEAD` are the same before the dispatches and after the last reviewer returns; and the outer session's final text holds the summary block and none of the reviewers' `Findings` parts.
- [ ] Run 4, on demand with Linear, with a test issue named in the branch's commits: the issue gains one comment in the record's format, one backlog issue exists for F4 in the same project and related to it, and the test issue's status is unchanged. The test issues are cancelled after the run.
- [ ] Run 5a: a base ref that doesn't resolve ends the run with a message naming the ref, and the stream shows no agent dispatch.
- [ ] Run 5b: with an untracked file in the tree, the review completes, the record lists F1 and F5 as offers with the dirty tree as the reason, `git stash list` is empty and no commit tagged `review` that changes product code exists.
- [ ] Run 5c: with `main` checked out and `feature/coupons` named as the branch, the review completes without a switch (`git branch --show-current` is still `main`), nothing is fixed, and the review doc is left uncommitted and the summary says so.
- [ ] Run 5d: with agent dispatch denied (`--disallowedTools "Agent Task"`), the review completes and its summary says it was a self-review.
- [ ] `agents/tdd-builder.md` differs from `feature/tdd-builder` only in lines that list the dispatching skills (`git diff feature/tdd-builder -- agents/tdd-builder.md`).

**Depends on:** tasks 1 and 2

**Risk:** the offer dialog and the default-branch question can't be
answered in a headless run. Record them as partly proved: the run shows
the offers listed and recorded `offered, open`; the tick-and-fix path is
proved only by reading unless tried once interactively. The nested
session may not be able to write to Linear; then run 4's Linear writes
are made by the builder's own session, following `record.md` to the
letter from the nested run's findings, and the record says so.

### 4. linear-executing-plans ends with linear-code-review

**Linear:** H3N-344

**Goal:** The Final Review of `linear-executing-plans` is a run of
`linear-code-review` with full correctness, and the old reviewer prompt
is gone.

**Files affected:**
- `skills/linear-executing-plans/SKILL.md`
- `skills/linear-executing-plans/references/reviewer-prompt.md`
  (deleted; the folder goes if it is then empty)
- `docs/proofs/code-review-proof/README.md` (run 6)

**Interfaces:**
- Consumes: the way to invoke `linear-code-review` from task 3, and
  what it hands back.

**What it does:**
- **Final Review** section, rewritten: when the last task is recorded,
  invoke `linear-code-review` with depth `full`, the plan and design as
  the spec, the feature issue as the spec issue, `Built here` as the
  feature's commit range (its base to HEAD), and the rulings. The skip
  for a single sub-issue or a small change stays. "Use the most capable
  model available" stays, as a line about the reviewers. The findings
  are handled by `linear-code-review`'s three kinds, replacing "fix
  critical and important, defer minor". A fix is recorded as a comment
  on the issue of the task it belongs to, as today. A finding the skill
  decides not to act on is still a ruling on the feature issue. What a
  reviewer declined to judge is ruled on line by line, as today. The
  offer dialog is asked at the end of this step, before Finish. "There
  is no second review and no second fix pass" stays.
- **Finish:** the final message's "Deferred minors from the review"
  becomes "From the review": offers declined or still open, and
  findings recorded, each with its issue or the review doc. "Don't
  create follow-up issues ... unless they ask" gains: except the
  review's record-only findings, which `linear-code-review` files.
- **Statuses:** "Touch only the feature issue and its sub-issues" gains
  the same exception: the review may create backlog issues related to
  the feature issue.
- **Without Linear:** the review's record is the review doc, and the
  plan doc's header gains a `Review: [<file>](./<file>)` line under
  `Linear:`.
- **Thoughts table:** the two reviewer rows are reworded for the new
  review ("I read my own diff carefully, the review is redundant"
  stays in meaning; "The reviewer said minor, so it's minor" becomes a
  row about not re-sorting the kinds by feel); "I'll fix the minors
  while I'm in there" becomes a row about not fixing offers nobody
  ticked.
- The frontmatter description still ends its account of the run with a
  fresh review of the whole branch.
- Nothing else in the skill changes: Setup, the task loop, the
  completion contract, recording, the statuses table.

**Acceptance criteria:**
- [ ] `grep -rn "reviewer-prompt" skills agents README.md` finds nothing, and `skills/linear-executing-plans/references/reviewer-prompt.md` does not exist.
- [ ] The Final Review section names `linear-code-review`, `full`, the feature's commit range and the rulings, and still says there is no second review and that a single sub-issue or small change skips it.
- [ ] The Finish and Statuses sections each carry the exception for the review's record-only issues, and the Without Linear section names the review doc and the `Review:` line.
- [ ] `git diff feature/tdd-builder -- skills/linear-executing-plans/SKILL.md` shows changes only in the Final Review, Finish, Statuses and Without Linear sections and the thoughts table.
- [ ] Run 6, `linear-executing-plans` on the seed's coupons plan from `main` of a fresh copy, with no Linear: after the last task the stream shows three `code-reviewer` dispatches, the correctness brief carries `Depth: full`, and its report gives a `severity` on each finding.
- [ ] In run 6 there is exactly one round of reviewer dispatches, a review doc exists in `docs/plans/`, and the plan doc's header carries the `Review:` line.
- [ ] In run 6 the session ends by asking what to do with the branch and has pushed and merged nothing (`git branch -a` shows no remote, and `main` is where the seed left it).

**Depends on:** task 3

**Risk:** run 6 builds the feature fresh, so its findings can't be
planted, and a clean build may give the review nothing to fix. The run
proves the handover, the depth and the record, not the sorting; say so
in its record. Filing record-only issues from inside a build is proved
by reading, and by run 4's on-demand filing.

### 5. README, manifests, notices and the proof record

**Linear:** H3N-345

**Goal:** The plugin describes the review everywhere a reader looks, and
credits its source.

**Files affected:**
- `README.md`
- `.claude-plugin/plugin.json`
- `.claude-plugin/marketplace.json`
- `NOTICE.md`
- `docs/proofs/code-review-proof/README.md`

**What it does:**
- README: a `linear-code-review` row in Skills; a `code-reviewer` row
  in Agents and a paragraph on how it is dispatched and that it is
  read-only; the `linear-executing-plans` row says its final review is
  `linear-code-review` with full correctness; a "A review" row in "How
  the work maps to Linear" (docs: a review doc when there is no Linear;
  Linear: a comment on the issue and a backlog issue per recorded
  finding); the credit to Matt Pocock's skill in "Licence and credits";
  the intro paragraph names the review.
- `plugin.json`: version `0.6.0`; the description names the review and
  the `code-reviewer` agent; the keyword `code-review` is added.
  `marketplace.json`'s plugin description matches it.
- `NOTICE.md`: a "Matt Pocock's skills" section naming
  `skills/linear-code-review` and `agents/code-reviewer.md` as adapted
  from `skills/engineering/code-review/SKILL.md` in
  `mattpocock/skills` (commit `793bb19`), what was changed, and the MIT
  licence text with "Copyright (c) 2026 Matt Pocock". The Superpowers
  section no longer needs `requesting-code-review` to cover a file that
  is gone; leave its wording unless it names the deleted prompt.
- The proof README is complete: every run from 1 to 6 has its record,
  and a short "Not proved by a run" list names what is proved by
  reading or partly proved.

**Acceptance criteria:**
- [ ] `claude plugin validate .` passes, and `jq -r .version .claude-plugin/plugin.json` prints `0.6.0`.
- [ ] The descriptions in `plugin.json` and `marketplace.json` are the same string, and both name `linear-code-review` and `code-reviewer`.
- [ ] `README.md` has the Skills row, the Agents row, the Linear mapping row and the credit, and no line still describes the final review as a single reviewer prompt.
- [ ] `NOTICE.md` names both new files, the source path and commit `793bb19`, and carries the MIT text with Matt Pocock's copyright line.
- [ ] `docs/proofs/code-review-proof/README.md` has a record for each of runs 1 to 6 with its prompt, outcome, date and plugin version, and lists what is not proved by a run.

**Depends on:** tasks 1 to 4

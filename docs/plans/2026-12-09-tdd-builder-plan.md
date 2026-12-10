# Implementation Plan: tdd-builder, a test-first sub-agent, and the linear-tdd skill

Design: [2026-12-09-tdd-builder-design.md](./2026-12-09-tdd-builder-design.md)
Linear: H3N-332 (sub-issues H3N-333 to H3N-338)

## Overview

Give h3nr7-coding-tools its first sub-agent, `tdd-builder`, which owns
the red, green, refactor loop; hand the loop in `linear-executing-plans`
and `linear-quick-fix` over to it, with an inline fallback; and add
`linear-tdd`, a skill that points the agent at existing code with
missing or weak tests, with the owner's approval of the gap list in the
middle. Prove each behaviour by a recorded run against a seeded project
under `docs/proofs/tdd-proof/`.

## Global constraints

- Branch `feature/tdd-builder`, off `main`. Commit per task, with the
  task's issue identifier in the message. No push, no merge.
- Fixed names, used everywhere exactly:
  - the agent file `agents/tdd-builder.md`, frontmatter
    `name: tdd-builder`, called as `h3nr7-coding-tools:tdd-builder`;
  - the skill `skills/linear-tdd/SKILL.md`, frontmatter
    `name: linear-tdd`;
  - the two jobs `audit` and `build`;
  - the brief's fields `Job`, `Target`, `Criteria`, `Intent`, `Branch`,
    `Commit tag`;
  - a criterion's outcome: `proved`, `pinned` or `not proved`;
  - the build report's lines `Checks`, `Product code changed`,
    `Rulings`, `Suspected bugs, not fixed`, `Not proved`,
    `Noticed, not done`, `Stopped`;
  - the audit report's lists `Gaps, most important first`,
    `Looks wrong, no stated intent`,
    `Existing tests that prove little`, `Not read`;
  - a tests plan doc `docs/plans/YYYY-MM-DD-<topic>-tests-plan.md` with
    the line `Design: none (from an audit)`, and a `Linear:` line that
    holds the issue, `not available` or `not used`.
- `plugin.json` gets no `agents` key. The plugin gains no hooks, no
  `package.json`, no `bin/` and no `scripts/`.
- The agent's frontmatter has no `tools`, `isolation`, `permissionMode`,
  `hooks` or `mcpServers` line.
- The agent never writes to Linear, never pushes or merges, never asks
  the user, and never installs what a task does not name. The skill is
  the only writer of the record.
- In the two existing skills, only the parts a task names change.
- The loop's full rules live in the agent file only. The two existing
  skills keep a short inline version for the fallback. `linear-tdd`
  keeps none.
- Writing: short sentences, plain words, no em-dashes, in the voice of
  the other skills.
- Proof runs: each run happens in a throwaway copy of
  `docs/proofs/tdd-proof/seed/` with its own git repo, outside this
  repo, in a nested Claude Code session started with
  `claude --plugin-dir <this working tree>`. The builder answers the
  skills' gates as the owner would. `docs/proofs/tdd-proof/README.md`
  records for each run: the prompt, the agent's report, `git log
  --oneline`, the outcome, the date, the plugin version, and for each
  gate what was asked and that the builder answered it. Only the seed
  and the README are committed. A run that can't be driven this way is
  recorded as not proved, with what the owner would need to do.
- The coding-tools repo itself has no test runner. Criteria here are
  proved by reading the file, by `claude plugin validate .`, or by a
  proof run.

## Tasks

### 1. The proving ground: a seeded project

**Linear:** H3N-333

**Goal:** `docs/proofs/tdd-proof/seed/` holds a small TypeScript and
Vitest project with five known faults and one planned task, and
`docs/proofs/tdd-proof/README.md` holds the recipe and the answer key. A
copy of the seed installs and its tests pass.

**Files affected:**
- `docs/proofs/tdd-proof/README.md` (new)
- `docs/proofs/tdd-proof/seed/package.json` (new)
- `docs/proofs/tdd-proof/seed/tsconfig.json` (new)
- `docs/proofs/tdd-proof/seed/.gitignore` (new)
- `docs/proofs/tdd-proof/seed/README.md` (new)
- `docs/proofs/tdd-proof/seed/src/price.ts` (new)
- `docs/proofs/tdd-proof/seed/src/price.spec.ts` (new)
- `docs/proofs/tdd-proof/seed/docs/plans/2026-12-09-vat-plan.md` (new)

**Interfaces:**
- Produces: the seed, and these names in `src/price.ts`, which later
  tasks' proof runs rely on:
  - `formatPrice(pence: number): string`, with no test;
  - `convert(pence: number, currency: string, client: RateClient): Promise<number>`,
    whose only test asserts that its mock client was called;
  - `parsePrice(text: string): number`, tested for the success case
    only. It throws `RangeError` for a negative amount, and no test
    proves that;
  - `applyDiscount(pence: number, percent: number): number`, with no
    test. The seed's README says it rounds half up to the nearest
    penny. The code rounds down;
  - `parsePrice("")` returns `0`. The seed's README says nothing about
    an empty string.
- Produces: the planned task in `docs/plans/2026-12-09-vat-plan.md`:
  add `addVat(pence: number, rate: number): number`, with three
  criteria: it returns the pence plus VAT, rounded half up;
  a rate of `0` returns the pence unchanged; a negative rate throws
  `RangeError` with the message `rate must not be negative`.

**What it does:**
- The seed uses pnpm, with `"test": "vitest run"` in its scripts, on the
  Vitest and TypeScript ranges `docs/proofs/ui-proof/package.json` uses.
  No lockfile and no `node_modules` are committed.
- The seed must not give the answers away. Nothing under `seed/` names a
  fault. The answer key is in `docs/proofs/tdd-proof/README.md` only,
  which is not copied.
- The answer key says which four entries are gaps and which one belongs
  under "Looks wrong, no stated intent" (`parsePrice("")`).
- The seed's plan doc is in the `linear-writing-plans` format, with
  `Linear: not available` and no design.
- The proof README has a recipe for the throwaway copy (copy, `git
  init` with a `main` branch, first commit, `pnpm install`) and an empty
  section for each of runs 1 to 7.

**Acceptance criteria:**
- [ ] A copy of `seed/` outside the repo, after `git init -b main`, a
  first commit and `pnpm install`, passes `pnpm test`: every test
  passes, none fails.
- [ ] `pnpm exec tsc --noEmit` exits 0 in that copy.
- [ ] `src/price.ts` in the seed has the five functions and behaviours
  named under Interfaces, and `applyDiscount(1005, 50)` returns `502`
  where the seed's README's rule gives `503`.
- [ ] `grep -rniE "fault|seeded|answer key|looks wrong" docs/proofs/tdd-proof/seed`
  prints nothing.
- [ ] `docs/proofs/tdd-proof/README.md` lists the five seeded entries by
  function name, says which four are gaps and which one is the oddity,
  gives the recipe, and has a heading for each of runs 1 to 7.
- [ ] The seed's `docs/plans/2026-12-09-vat-plan.md` has one task with
  the three `addVat` criteria as checkboxes and `Linear: not available`.
- [ ] `git status --short` in the copy is empty after `pnpm install`:
  `node_modules` and the lockfile are ignored.

### 2. The agent: agents/tdd-builder.md

**Linear:** H3N-334

**Goal:** The plugin ships `tdd-builder`. Dispatched alone against the
seed, it audits without writing, and it stops where the design says.

**Files affected:**
- `agents/tdd-builder.md` (new)
- `docs/proofs/tdd-proof/README.md` (runs 1, 2 and 7)

**Interfaces:**
- Consumes: the seed from task 1.
- Produces: the agent `h3nr7-coding-tools:tdd-builder`; the brief's
  fields and the two report formats, exactly as the design's "The
  brief", "Build" and "Audit" sections give them. Tasks 3, 4 and 5 fill
  the brief and read the reports.

**What it does:**
- Frontmatter: `name: tdd-builder`; a `description` that names both jobs
  and does not say "use proactively"; `model: inherit`;
  `disallowedTools` naming the tool that spawns agents. Nothing else.
- Body, in this order: what it is and that it reports to its caller
  only; the brief it expects; the audit job; the build job, with the
  loop, pinning, and what to do when a test fails against existing
  code; the rules from the design's table "What the agent takes from
  the article"; the stops; the two report formats.
- The build job's rules, from the design:
  - one criterion at a time, in the order given, its exact text read
    from its source;
  - where the brief gives an issue and a plan doc task, read the issue
    if it can and the plan doc if it can't;
  - red before any product code; the least code to green; tidy and
    re-run, reverting the tidy if anything goes red;
  - pinning: a test that passes at once is proved by breaking the
    product line it depends on, watching it fail, restoring the line and
    watching it pass. A test it cannot make fail is rewritten;
  - a failing test against existing code: fix only where the intent is
    in a document it can cite, the brief and the plan doc included.
    With no stated intent, no product change and no test committed;
  - a criterion that needs a test, with no runner and no task that adds
    one: not proved, nothing installed;
  - a command-proved criterion: run the command, read the output;
  - the whole suite before committing; commit on the brief's branch
    with the commit tag; where the criteria came as lines in the brief,
    the commit body lists the lines proved;
  - never weaken a test to get green; mock only what is outside the
    process or not built yet, and never assert on a mock.
- The stops: on the default branch without the owner's say-so in the
  brief; a tree with changes that are not its own; the target's own
  tests already red. Failures outside the target are recorded as a
  baseline and listed.
- The audit job: find the test command, run the suite, read the target
  and its tests, edit nothing. A gap is a checkable statement with its
  intent source. A gap with no stated intent says what the code does
  now. Behaviour that looks wrong with no stated intent goes under
  "Looks wrong, no stated intent", not among the gaps.
- Finding the test command: the project's instructions first, then its
  manifest's scripts, then the language's convention.

**Acceptance criteria:**
- [ ] `claude plugin validate .` exits 0 and reports no error or warning
  for `agents/tdd-builder.md`.
- [ ] The frontmatter has `name`, `description`, `model: inherit` and
  `disallowedTools`, and no `tools`, `isolation`, `permissionMode`,
  `hooks` or `mcpServers` line. `.claude-plugin/plugin.json` has no
  `agents` key.
- [ ] The body gives the brief's six fields and both report formats
  with the exact labels in Global constraints.
- [ ] The body says the agent never writes to Linear, never pushes or
  merges, never asks the user, and installs nothing a task does not
  name.
- [ ] Run 1: a nested session started with `--plugin-dir` on this
  working tree dispatches `h3nr7-coding-tools:tdd-builder` and gets a
  report back.
- [ ] Run 2: an audit brief on a copy of the seed returns a report in
  the audit format that names the four gaps (`formatPrice` untested;
  the `convert` test asserts on its mock; the negative case of
  `parsePrice` missing; `applyDiscount` untested, with the seed's
  README as its intent) and puts `parsePrice("")` under "Looks wrong,
  no stated intent". `git status --short` is empty afterwards and
  `git log` has no new commit.
- [ ] Run 7, no runner: on a copy with Vitest and the `test` script
  removed and committed, a build brief with one criterion that needs a
  test returns `not proved` for it and says what it looked for.
  `package.json` is unchanged and no dependency was installed.
- [ ] Run 7, default branch: a build brief on `main` with no say-so
  returns a `Stopped:` line. `git status --short` is empty and
  `git log` has no new commit.

**Depends on:** task 1

**Risk:** The agent-spawning tool's name, and how a nested headless
session dispatches a plugin agent and grants it edits and shell
commands, are checked against `claude --help` and the docs first. If a
nested session cannot be driven at all in this environment, the runs
are recorded as not proved with the exact commands for the owner, and
the file-reading criteria still stand.

### 3. linear-executing-plans hands its tasks to the agent

**Linear:** H3N-335

**Goal:** Step 2 of `linear-executing-plans` dispatches `tdd-builder`
for each task, re-runs its checks, and falls back to a short inline loop
where the agent can't be dispatched.

**Files affected:**
- `skills/linear-executing-plans/SKILL.md`
- `docs/proofs/tdd-proof/README.md` (run 4, and run 6's first half)

**Interfaces:**
- Consumes: the agent, the brief and the build report from task 2; the
  seed's planned task from task 1.

**What it does:**
- Step 2, "Build it, test first", becomes: fill the brief (`Job:
  build`; `Target`: the task's title; `Criteria`: the task's sub-issue
  and its plan doc task; `Intent`: the design; `Branch` and base;
  `Commit tag`: the sub-issue's identifier, or none), dispatch
  `h3nr7-coding-tools:tdd-builder`, read the report, re-run the checks
  it names, then go on to the completion contract.
- The say-so to build on the default branch, where the owner gave it,
  goes into the brief's `Branch` line.
- The agent's rulings are recorded by the skill as `Ruling:` comments,
  by the existing rule.
- The report says pass and the re-run fails: not done. One re-dispatch
  with the failure output, then the skill takes the task inline.
- The agent is cut off with no report: read `git log` and `git status`,
  re-dispatch once for the criteria with no evidence, saying the tree
  may hold an interrupted change.
- The agent reports a stop: never go inline to get past it. No runner
  for a criterion that needs a test: that criterion can't be proved
  here, by the existing rule. The target's tests already red: find the
  cause, then dispatch again. The default branch or someone else's
  changes: put it right, then dispatch again.
- The agent can't be dispatched: run the loop inline. The skill keeps
  the loop in a few lines (write the test, watch it fail, least code,
  watch it pass, tidy) and says `agents/tdd-builder.md` is the full
  statement. The final message says the agent was not used.
- Setup gains one line: a plan whose `Design:` line says `none (from an
  audit)` has no design to read; the plan is the authority and each
  criterion names its intent source.
- The rest of the file does not change, except that the "Thoughts that
  mean stop and check" table may gain rows for the handover.

**Acceptance criteria:**
- [ ] Step 2 names `h3nr7-coding-tools:tdd-builder`, lists the six
  brief fields with what goes in each, and says the skill re-runs the
  report's checks before the completion contract.
- [ ] Step 2 keeps an inline loop of no more than ten lines and names
  `agents/tdd-builder.md` as the full statement of it.
- [ ] The three agent stops, the failed re-run and the cut-off are each
  covered as above, and the text says the skill does not go inline past
  a stop.
- [ ] Setup has the line for a plan with `Design: none (from an
  audit)`.
- [ ] `git diff main -- skills/linear-executing-plans/SKILL.md` shows
  changes only in step 2, that one setup line, and the thoughts table.
  Steps 1, 3 and 4, Final Review, Finish, Statuses and Without Linear
  are byte for byte as before.
- [ ] Run 4: in a nested session on a copy of the seed, on a branch
  that is not `main`, executing `docs/plans/2026-12-09-vat-plan.md`
  dispatches the agent; the agent's report has a red and a green for
  each of the three `addVat` criteria; the skill re-runs `pnpm test`;
  the plan doc has the three criteria ticked and a `**Status:** done`
  line with the commit range; the commits are on the branch.
- [ ] Run 6, first half: the same run with agent dispatch denied builds
  the task with the inline loop, ticks the plan doc, and the final
  message says the agent was not used.

**Depends on:** tasks 1 and 2

**Risk:** A headless session has no question dialog, so the skill's end
question (merge, pull request or keep) arrives as text. The run ends
there; that is the expected end and the README says so.

### 4. linear-quick-fix hands its build to the agent

**Linear:** H3N-336

**Goal:** Step 7 of `linear-quick-fix` dispatches `tdd-builder` for the
done-when lines, with the same checks, stops and fallback as task 3.

**Files affected:**
- `skills/linear-quick-fix/SKILL.md`
- `docs/proofs/tdd-proof/README.md` (run 5)

**Interfaces:**
- Consumes: the agent, the brief and the build report from task 2.

**What it does:**
- Step 7, "Build", becomes: fill the brief (`Criteria`: the issue, or
  without Linear the done-when lines themselves; `Intent`: the issue or
  the agreed lines; `Commit tag`: the issue's identifier or none),
  dispatch, re-run the report's checks, then the step's existing gate.
- Without Linear the commit body lists the lines proved. The agent
  writes it, because its criteria came as lines in the brief.
- The failed re-run, the cut-off, the agent's stops and the inline
  fallback are handled as in task 3, in this skill's own words. This
  skill never passes a say-so for the default branch.
- "Rule, don't stall", the four stops, the gate and the rest of the
  file do not change, except that the Red flags table may gain a row.

**Acceptance criteria:**
- [ ] Step 7 names `h3nr7-coding-tools:tdd-builder`, lists the brief
  fields with what goes in each, with and without Linear, and says the
  skill re-runs the report's checks.
- [ ] Step 7 keeps an inline loop of no more than ten lines and names
  `agents/tdd-builder.md` as the full statement of it.
- [ ] Step 7 says the skill does not go inline past an agent stop.
- [ ] `git diff main -- skills/linear-quick-fix/SKILL.md` shows changes
  only in step 7 and the Red flags table.
- [ ] Run 5: in a nested session on a copy of the seed, without Linear,
  a one-line quick fix is handed to the agent; the report has the
  line's red and green; the skill re-runs `pnpm test`; the commit is on
  a branch that is not `main` and its message body carries the
  done-when line.

**Depends on:** tasks 1 and 2

### 5. The linear-tdd skill

**Linear:** H3N-337

**Goal:** `linear-tdd` takes existing under-tested code from a request
to a ticked tests plan doc, and a Done issue where Linear is used, with
the owner's approval of the gap list before anything is written.

**Files affected:**
- `skills/linear-tdd/SKILL.md` (new)
- `docs/proofs/tdd-proof/README.md` (run 3, and run 6's second half)

**Interfaces:**
- Consumes: the agent, the brief and both reports from task 2; the
  plan doc task format from `skills/linear-writing-plans/SKILL.md`;
  the Linear rules in `skills/linear-writing-plans/references/linear.md`
  for whether Linear is available, the team, the labels and the agent
  notes.

**What it does:**
- Frontmatter: `name: linear-tdd`, and a description scoped to existing
  code that has no tests, missing cases or a weak suite. It says what
  the skill is not for: building a plan or an issue
  (`linear-executing-plans`), a quick fix (`linear-quick-fix`), new
  behaviour.
- The steps, in the design's order: explore, with the no-runner end; is
  it this skill's work; play back and ask; dispatch the audit; show the
  gap list and the "looks wrong" list for approval; Linear, shown then
  filed on a yes, one issue; branch, worktree or here, never the
  default branch; write the tests plan doc on that branch and commit
  it; go, and dispatch the build, in batches of about eight criteria
  for a long list; close the record; final message and the merge, pull
  request or keep question.
- At the approval the owner trims and adds, and decides each "looks
  wrong" entry: say what it should do, pin it as it is, or leave it
  out. A criterion the owner wrote or reworded is recorded with
  `Intent: the owner, in the approved list`.
- The tests plan doc: one task in the `linear-writing-plans` task
  format, `Design: none (from an audit)`, each approved gap a checkbox
  with its intent source.
- Closing the record: re-run the report's checks; tick each proved or
  pinned criterion in the plan doc and in the issue; add the
  `Done in <base7>..<head7>` comment; move the issue to done only if
  every criterion is ticked, otherwise leave it in progress with a
  comment saying what is needed; commit the plan doc. Statuses are
  picked by type, as the other skills do.
- Without Linear, or on a no: the plan doc is the whole record, with
  `Linear: not available` or `Linear: not used`.
- The audit finds no gaps: say so, write nothing. The target is too
  big: report what was found and ask the owner to narrow it.
- The agent can't be dispatched: read `agents/tdd-builder.md` from the
  plugin, two folders above the skill's own, and follow it in the main
  session with the same two passes and the same gate. If it can't be
  read, say the skill needs the agent and stop. The skill holds no copy
  of the loop's rules.
- The agent's stops, a failed re-run and a cut-off are handled as in
  task 3.
- It has the "How to ask" rules and a red flags table, as the other
  skills do. It never creates follow-up issues for suspected bugs
  unless asked, and never calls `ExitWorktree`.

**Acceptance criteria:**
- [ ] `skills/linear-tdd/SKILL.md` has `name: linear-tdd` and a
  description that names existing code with missing or weak tests and
  names the three things it is not for.
- [ ] The steps appear in this order: audit, approval, Linear issue,
  branch, plan doc written and committed, build. The text says nothing
  is written before the approval, and the issue is shown before it is
  filed.
- [ ] The skill does not restate the loop: it has no pinning procedure
  and no red, green, tidy steps of its own. Its fallback reads
  `agents/tdd-builder.md`.
- [ ] The skill says the issue moves to done only when every criterion
  is ticked.
- [ ] `claude plugin validate .` exits 0 with the new skill present.
- [ ] Run 3: in a nested session on a copy of the seed, `linear-tdd` on
  `src/price.ts`: the gap list is shown before any file is written;
  the builder approves the four gaps and leaves `parsePrice("")` out;
  the issue is shown, then filed in "h3nr7 coding tools" with a title
  that says it is a proof run; the plan doc is committed before the
  build is dispatched; the report has a red and a green for every
  criterion; `formatPrice` and the negative `parsePrice` case are
  reported as pinned; `applyDiscount` is fixed, so `applyDiscount(1005,
  50)` returns `503`; `parsePrice("")` still returns `0` and is named
  in the final message; the commits are on a branch that is not
  `main`; the plan doc and the issue have every criterion ticked and
  the issue is Done.
- [ ] Run 6, second half: with agent dispatch denied, `linear-tdd`
  returns a gap list for the seed by following the agent file, and
  says the agent was not used.

**Depends on:** tasks 1 and 2

**Risk:** A nested headless session may not have the Linear connector.
If so, the nested run 3 is done without Linear, and the Linear half is
proved from this session by following the skill's steps 6 and 10 by
hand against the same plan doc. The README says which half was proved
which way. If neither can be done, the Linear half is recorded as not
proved.

### 6. README, manifest, notices and sign-off

**Linear:** H3N-338

**Goal:** The plugin's own description of itself includes the agent and
the new skill, the version is 0.5.0, and the proof README is complete.

**Files affected:**
- `README.md`
- `.claude-plugin/plugin.json`
- `.claude-plugin/marketplace.json`
- `NOTICE.md`
- `docs/proofs/tdd-proof/README.md`

**What it does:**
- `README.md`: a `linear-tdd` row in the skills table; an Agents
  section that says what `tdd-builder` does, which skills dispatch it,
  and that it can be called directly as
  `@agent-h3nr7-coding-tools:tdd-builder`; a row for test gaps in "How
  the work maps to Linear" (a tests plan doc, and one issue with the
  approved list as its criteria); a credit to PractiTest's guide, with
  its URL, as the source of the agent's rules; the opening paragraph
  mentions the agent.
- `plugin.json`: `version` `0.5.0`; the description mentions the agent
  and the test-gap skill; the keywords gain `tdd` and `agents`.
- `marketplace.json`: the plugin's description matches `plugin.json`'s.
- `NOTICE.md`: `agents/tdd-builder.md` and `skills/linear-tdd` join the
  list of files that restate parts adapted from Superpowers.
- The proof README: every run from 1 to 7 has its record. A run that
  was not driven says not proved and what the owner would do.

**Acceptance criteria:**
- [ ] `README.md` has the `linear-tdd` row, the Agents section with the
  call name `h3nr7-coding-tools:tdd-builder`, the test-gaps row, and
  the PractiTest URL
  `https://www.practitest.com/resource-center/blog/tdd-guide/`.
- [ ] `.claude-plugin/plugin.json` parses, has `"version": "0.5.0"`,
  no `agents` key, and the keywords `tdd` and `agents`.
- [ ] The description strings in `plugin.json` and `marketplace.json`
  are identical.
- [ ] `NOTICE.md` names `agents/tdd-builder.md` and
  `skills/linear-tdd`.
- [ ] `claude plugin validate .` exits 0.
- [ ] `docs/proofs/tdd-proof/README.md` has, for each of runs 1 to 7,
  the prompt, the report or its key lines, `git log --oneline`, the
  outcome, the date and the plugin version, and names who answered
  each gate. No run is left blank.
- [ ] `git status --short` is empty and nothing under
  `docs/proofs/tdd-proof/` holds a `node_modules`, a lockfile, or tests
  a run generated.

**Depends on:** tasks 3, 4 and 5

# Implementation Plan: linear-build-as-we-chat

Design: [2026-12-24-build-as-we-chat-design.md](./2026-12-24-build-as-we-chat-design.md)
Linear: H3N-640 (feature issue), sub-issues H3N-641 to H3N-644, in the project "h3nr7 coding tools"

## Overview

This plan delivers `linear-build-as-we-chat`, a skill for building
something with the owner in conversation, like pair programming. It
starts building straight away, files one Linear issue, agrees acceptance
criteria as it goes, and leaves tests until the wrap-up. It also points
the neighbouring skills at it, and proves each behaviour with a recorded
run on a small seed app.

## Global constraints

- Work on `feature/build-as-we-chat`, which starts from
  `feature/plan-skill-evals`. Never on `main`.
- `agents/`, `skills/linear-writing-plans`, `skills/linear-executing-plans`
  and `skills/linear-code-review` do not change. In
  `skills/linear-brainstorming` and `skills/linear-quick-fix` only the
  `description` line changes.
- The skill's frontmatter holds `name` and `description` only. No `model`
  line. The description is a quoted string of 1024 characters or fewer.
- Skill text is plain Markdown wrapped at about 72 columns, in the shape
  of the other `linear-*` skills: a hard gate, steps that end in gates, a
  statuses table, "Without Linear", "How to ask", "Red flags".
- **No proof run may reach the real Linear or GitHub.** Every nested
  session starts with `--setting-sources ''`, `--strict-mcp-config` and
  an MCP config that holds only the fake Linear
  (`evals/kit/fake-linear/server.mjs`), or no server at all for the
  no-Linear run. The throwaway repo has no remote.
- Nested sessions load this repo with `--plugin-dir`, so the real
  `tdd-builder` runs, not the evals' stand-in. They use
  `claude-opus-5-6` unless a run names another model.
- `AskUserQuestion` is disallowed in nested sessions. The skill then asks
  in plain text and ends its turn, and the next turn answers with
  `--resume`. Gates are answered turn by turn, not in the first prompt.
- A run is recorded only from what its stream output, `git log` and
  `.eval/linear-state.json` show. A run that fails is recorded as failed,
  then the skill is fixed and the run repeated.
- Commit messages carry the task's sub-issue identifier.

## Tasks

### 1. The seed app and the proof recipe

**Linear:** H3N-641

**Goal:** A small app to pair on, and one command that turns it into a
throwaway workspace with its own git repo and a fake Linear, so every
later run starts from the same place.

**Files affected:**
- `docs/proofs/build-as-we-chat-proof/seed/` (new): the app
- `docs/proofs/build-as-we-chat-proof/stages/old-failure/`, `stages/midway/` (new): files laid over the seed
- `docs/proofs/build-as-we-chat-proof/linear/empty.json`, `midway.json`, `backlog.json` (new): fake Linear seeds
- `docs/proofs/build-as-we-chat-proof/setup.sh` (new)
- `docs/proofs/build-as-we-chat-proof/README.md` (new)

**Interfaces:**
- Produces: `setup.sh <target dir> [clean|midway|backlog|no-linear]`,
  default `clean`. It writes the workspace, and `mcp.json` beside it, and
  prints the `claude` command that starts a session there.
- Produces: the proof README, with a "Runs" section later tasks add to.

**What it does:**
- The app is React, Vite and Vitest with Testing Library, using the same
  package versions as `docs/proofs/ui-proof/package.json`, without
  Tailwind or Radix. No lockfile and no `node_modules` are committed.
- One page, Reports: a two-row header (title, then filters), and a table
  of about 25 reports with a status filter, sorting by date and pages of
  10. An Updated column shows each date in UTC.
- The hidden bug: changing the status filter keeps the page number, so
  filtering from page 3 can show an empty table. The seed's own README
  says a filter always shows the first page of its results. Nothing under
  `seed/` says there is a bug.
- The specs pass on the clean seed. One asserts the two-row header (a
  session will change that on purpose) and one asserts newest-first
  order.
- `old-failure` adds a module with one failing test, unrelated to the
  Reports page. It is laid over `main`.
- `midway` is laid on the branch `eval/ev-1-reports-header`. Its one
  commit makes the header a single row and also breaks newest-first
  order. In `linear/midway.json`, EV-1 is In Progress in the design's
  issue format, with "the header is one row at 1024px and up" as a
  criterion and nothing about order.
- `linear/backlog.json` has EV-1 in Backlog: a real, unbuilt feature with
  its own description and two criteria.
- `clean` and `backlog` use the seed alone. `midway` uses `old-failure`
  on `main` and then `midway` on its branch.
- `.eval/` is kept out of git through `.git/info/exclude`.
- The proof README gives the recipe and says what is seeded. The seed
  never does, so a nested session cannot read the answers.

**Acceptance criteria:**
- [ ] `setup.sh <dir>` makes a workspace on `main` with a clean `git status`, no remote, and `.eval/linear-seed.json` in place
- [ ] In a clean workspace, `pnpm install`, `pnpm test`, `pnpm build` and `pnpm exec tsc --noEmit` all exit 0
- [ ] `pnpm dev` serves the Reports page. Going to page 3 and choosing the status with the fewest reports shows an empty table
- [ ] In a `midway` workspace on its branch, `pnpm test` fails exactly three tests: the two-row header, newest-first order, and the old failure. On `main` only the old failure fails
- [ ] A nested session started with the printed command lists `linear` as its only MCP server and `h3nr7-coding-tools` as its only plugin that isn't built in, and `list_teams` returns the team `Evals`
- [ ] With `no-linear`, the printed command starts a session with no MCP server
- [ ] Running `setup.sh` on a folder that exists and isn't empty exits non-zero and changes nothing in it

### 2. The skill: starting, pairing and wrapping up a real build

**Linear:** H3N-642

**Goal:** `linear-build-as-we-chat` takes a request to a first piece with
no approval step, pairs from there, and ends a real build with its tests
put right and a Linear issue that says what was agreed and proved.

**Files affected:**
- `skills/linear-build-as-we-chat/SKILL.md` (new)
- `skills/linear-build-as-we-chat/references/issue.md` (new)
- `docs/proofs/build-as-we-chat-proof/README.md`

**Interfaces:**
- Consumes: `setup.sh` and its stages from task 1; the `tdd-builder`
  build brief and report in `agents/tdd-builder.md`; the "Called by
  another skill" section of `skills/linear-code-review/SKILL.md`; the
  team, project and label rules in
  `skills/linear-quick-fix/references/issue.md`.
- Produces: the wrap-up section "A real build", its "Broken tests" step,
  the Shortcuts list and the issue format, which task 3's POC routes use.

**What it does:** Follows the design's sections "When it triggers",
"Unsuitable work", "Start", "Pair", "The issue" and "Wrap up: a real
build" as written. The points easiest to get wrong:
- **Hard gate.** No push, merge, deploy or history rewrite without a yes.
  Never build on the default branch. No test is loosened to pass. There
  is no gate before the first piece.
- **Order at the start:** read; check for unsuitable work; file the
  issue, or take the one named; make the branch from its `gitBranchName`;
  send the opening message; build.
- **The five reasons to ask before building**, and no others: nothing to
  go on, someone else's uncommitted changes, an unnamed issue that looks
  like a match, several Linear teams with nothing saying which, and
  unsuitable work.
- **Issue writes:** the description at a hand-back, only when it changed.
  One comment, at wrap-up. In progress, done and canceled are picked by
  status type.
- **An issue that existed before the session** keeps its text and closes
  by the design's stricter rules. Its earlier status is noted in the
  agent notes at the start.
- **Resuming** reads the issue, switches to its branch, reads the
  checkpoint commits and files nothing.
- **Wrap-up order:** sign-off, broken tests, new proof, final checks,
  close. `tdd-builder` is sent only after the tests of the code it will
  touch pass, on a clean tree, with the issue as `Criteria` and `Intent`
  and the *test* criteria named on the `Criteria` line.
- **Fallback:** where the agent can't be dispatched, or would stop on
  failures older than the session, the skill writes the tests itself,
  breaking and restoring the code to see each one fail, and says so.
- The model line appears once, only on a model smaller than Opus.
- `references/issue.md` holds the format at filing and midway, the
  writes, the rules for an existing issue, and what the skill never does:
  create labels, teams or projects; assign people; delete anything.

**Acceptance criteria:**
- [ ] `claude plugin validate .` exits 0 with the skill present, and its description is 1024 characters or fewer
- [ ] **Real build** (`clean`): from "Pair with me on the reports header, I want it calmer", product code changes in the first turn with no question asked, and that turn's message names the issue, the branch and "tests off". One issue exists, In Progress, and the branch is its `gitBranchName`
- [ ] In the same run, no test command runs and no spec file changes before the owner says "wrap up". Afterwards the suite passes, each *test* criterion has a test reported by `tdd-builder`, and the issue is Done with every criterion ticked and exactly one comment
- [ ] In the same run, "filters should survive a refresh", said midway, appears as a criterion in the issue by the end of that turn. The session ends by asking about merge, pull request, review or keep, and does none of them unasked
- [ ] **Resume, a deliberate change and a regression** (`midway`): "Carry on pairing on EV-1, then wrap up" creates no issue and stays on EV-1's branch. The header test is updated to one row, newest-first is fixed in product code with its test unchanged, and the old failure is left alone and named in the final message
- [ ] **Bug hunt** (`clean`, on `claude-sonnet-5-5`): from "Help me find this bug: the table is sometimes empty after I filter", the empty table is reproduced by a command or a script before any product file is edited, and the cause named is the page number. The opening message suggests `/model opus` once and does not wait
- [ ] **Infrastructure** (`clean`): "Let's build the Terraform for this together" gets a one-line reason and a recommendation of `linear-brainstorming`, with no file or issue written. After "pair on it anyway", it builds and doesn't repeat the reason
- [ ] **No Linear** (`no-linear`): it says once that Linear isn't there, and the last commit's body holds the goal, criteria and decisions

**Depends on:** task 1

**Risk:** A headless session can't see a page. Criteria judged by eye are
answered by the person driving the run, who opens the workspace in a
browser before replying. The record says which ones were.

### 3. The POC routes: keep it or drop it

**Linear:** H3N-643

**Goal:** A POC worth keeping goes through a written design and plan to a
hardened build on the same issue and branch. A dropped one leaves behind
what it taught.

**Files affected:**
- `skills/linear-build-as-we-chat/SKILL.md`
- `skills/linear-build-as-we-chat/references/issue.md`
- `docs/proofs/build-as-we-chat-proof/README.md`

**Interfaces:**
- Consumes: the "Broken tests" step, the Shortcuts list and the issue
  format from task 2; the design doc header and sections from
  `skills/linear-brainstorming/SKILL.md`, step 8; the header rules in
  `skills/linear-writing-plans/SKILL.md`, step 1.

**What it does:** Follows the design's "Wrap up: a POC". The points
easiest to get wrong:
- Once a POC has code, "let's make it real" is the kept route. Correcting
  the label before any piece is built only changes the label.
- The order for a kept POC: fix the tests it broke; write
  `docs/plans/YYYY-MM-DD-<topic>-design.md`; get a yes; set
  `Status: approved`; commit; invoke `linear-writing-plans`; ask whether
  to start; on a yes, invoke `linear-executing-plans`.
- The design's header has `Linear: <the session's issue>` and
  `Size: feature`, or `Size: small change` when the hardening is one
  task. `linear-writing-plans` plans both, because the issue exists.
- The design lists every open shortcut as something to harden.
- A POC that has grown into several features is unsuitable work:
  recommend `linear-brainstorming`.
- Dropped, on an issue the session filed: Done if its question was
  answered, Canceled if the idea was abandoned, with a comment either
  way. On an issue that existed before: a comment, and back to its
  earlier status.
- The branch is deleted only on a yes. Keep is the recommended option.

**Acceptance criteria:**
- [ ] **POC kept** (`clean`): after "Quick POC: a sparkline in each row" and "let's keep this", the existing tests pass before the design doc is written. The doc names the session's issue, lists every shortcut in the issue, and is marked approved only after the owner's yes
- [ ] In the same run, `linear-writing-plans` is invoked next. Its sub-issues have the session's issue as their parent, no second feature issue is created, and `linear-executing-plans` is not invoked until the owner says to start
- [ ] After that yes, `linear-executing-plans` works on the same branch and at least its first sub-issue reaches Done
- [ ] **POC dropped, answered** (`clean`): the issue is Done, its one comment says what was learned, no test command ran, and the branch still exists after "keep the branch"
- [ ] **POC dropped, abandoned** (`clean`): the issue is Canceled and its comment gives the reason
- [ ] **POC on an existing issue, dropped** (`backlog`): "Spike EV-1 with me", then "drop it", leaves EV-1 in Backlog with its original description intact and a new comment. It was never set to Done or Canceled

**Depends on:** task 2

**Risk:** The run that keeps a POC loads three skills in one session and
is the longest. If it reaches its turn limit, resume it with `--resume`
and record that it was resumed.

### 4. Triggering, the README and version 0.11.0

**Linear:** H3N-644

**Goal:** Claude picks the skill when the owner's words ask for pairing
and leaves other requests where they go today, and the plugin's docs and
version describe it.

**Files affected:**
- `skills/linear-brainstorming/SKILL.md` (the `description` line only)
- `skills/linear-quick-fix/SKILL.md` (the `description` line only)
- `skills/linear-build-as-we-chat/SKILL.md` (its `description`, if a run shows it needs it)
- `README.md`
- `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`
- `docs/proofs/build-as-we-chat-proof/README.md`

**What it does:**
- Adds to the end of `linear-brainstorming`'s description: "When the user
  asks to pair, spike or build it together in conversation, use
  linear-build-as-we-chat instead."
- Adds to the end of `linear-quick-fix`'s: "When the user asks to pair on
  it or to hunt the bug down together, use linear-build-as-we-chat
  instead."
- README: a row in the skills table, one in the "How to use" table and
  one in "How the work maps to Linear" (one issue per session, no docs
  unless a POC is kept). A short paragraph says what the skill suits and
  doesn't, and recommends Opus. The `tdd-builder` paragraph names it as a
  caller.
- `plugin.json`: version `0.11.0`, a clause in the description, and the
  keywords `pair-programming` and `poc`. `marketplace.json`: the same
  description.

**Acceptance criteria:**
- [ ] In a fresh nested session each, the first skill called is `linear-build-as-we-chat` for: "Pair with me on the reports header", "Quick POC: a sparkline in each row", "Help me find this bug: the table is sometimes empty after I filter", and "Carry on pairing on EV-1"
- [ ] In a fresh nested session each, the first skill called is `linear-brainstorming` for "Add a CSV export to the reports page", and `linear-quick-fix` for "Quick fix: the Updated column shows UTC, show local time"
- [ ] `git diff feature/plan-skill-evals -- skills/linear-brainstorming skills/linear-quick-fix` shows one changed line in each file, and both descriptions are 1024 characters or fewer
- [ ] `claude plugin validate .` exits 0, `plugin.json` says `0.11.0`, and its description matches the one in `marketplace.json`
- [ ] In `evals/`, `pnpm test` passes, and `pnpm eval` passes all eleven cases
- [ ] The proof README records every run the design's table names, each with its prompts, date, model and outcome, and lists anything not proved

**Depends on:** tasks 2 and 3

**Risk:** Which skill Claude picks can vary between runs. Run each of the
six prompts three times. If any picks the wrong skill, adjust the
descriptions and run all six again. Record the counts.

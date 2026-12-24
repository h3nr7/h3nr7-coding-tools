# Implementation Plan: evals for the plan skills

Design: [2026-12-19-plan-skill-evals-design.md](./2026-12-19-plan-skill-evals-design.md)
Linear: H3N-511 (feature issue), sub-issues H3N-512 to H3N-522, in the project "h3nr7 coding tools"

## Overview

This plan delivers `evals/`: a small kit (a fake Linear server, a fake
`gh`, stand-in agents, a matcher and a runner), two mock stories, and
eleven golden cases for `linear-writing-plans`, `linear-executing-plans`
and `linear-completing-plans`. It also makes the two skill changes the
goldens expect, and records a live proof. A case runs the real skill in
a real `claude -p` session against fixtures, then code compares the
final Linear state, git state and files with a hand-written golden.

## Global constraints

- Everything new lives under `evals/`, except the two skill changes, the
  READMEs, the version and `docs/proofs/evals-proof/`.
- JavaScript, ES modules (`.mjs`), Node 22 or later, `pnpm`. One dev
  dependency: `vitest`. No TypeScript, no build step.
- Unit tests are `evals/**/*.spec.mjs`, run by `pnpm test` in `evals/`.
  They never start Claude. Live runs are `pnpm eval`.
- **No run may reach the real Linear or GitHub.** Every session starts
  with `--strict-mcp-config` and an MCP config holding only the fake
  Linear, and with no setting sources. The runner reads the session's
  init message and stops the run as an error if any MCP server other
  than the fake is connected, or any plugin other than the assembled one
  is loaded.
- The kit copies the skills under test. It never edits them.
- A case is a folder holding `eval.json`, `golden.json`,
  `reference.json` and `broken.json`. Never `case.yaml` or `prompt.md`.
- Goldens are hand-written. No command writes or rewrites one.
- Default model `claude-sonnet-5-5`. Default one run per case. A case
  passes only if every run passes.
- The fake Linear's team is `Evals`, key `EV`; identifiers are `EV-<n>`.
  Issue statuses: Backlog (backlog), Todo (unstarted), In Progress
  (started), In Review (started), Done (completed), Canceled (canceled).
  Project statuses: Backlog, Planned, In Progress (started), Completed
  (completed), Canceled.
- Fixture commits use fixed author and committer dates, so a seeded
  repo's hashes are the same on every run.
- Commit messages carry the task's sub-issue identifier.

## Tasks

### 1. The fake Linear server

**Linear:** H3N-512

**Goal:** A dependency-free MCP server over stdio that stands in for the
Linear connector: it starts from a seed file, remembers every write, and
saves its state where the runner can read it.

**Files affected:**
- `evals/package.json` (new), `evals/.gitignore` (new), `evals/vitest.config.mjs` (new)
- `evals/kit/fake-linear/store.mjs` (new)
- `evals/kit/fake-linear/server.mjs` (new)
- `evals/kit/fake-linear/store.spec.mjs`, `server.spec.mjs` (new)

**Interfaces:**
- Produces: `createStore(seed)` returning `{ call(tool, input), state() }`.
  `call` returns the tool's result object, or throws an error with a
  `message` for a bad input.
- Produces: `server.mjs`, which reads `.eval/linear-seed.json` from its
  working directory and writes `.eval/linear-state.json` after every
  write.
- Produces: the state shape `{ teams, statuses, projectStatuses, labels,
  projects, issues, comments, writes, unknownCalls }`. `writes` is the
  ordered list of `{ tool, input }`. Each issue and project carries
  `createdInRun: true` when it wasn't in the seed.

**What it does:**
- Offers, with the real connector's tool names and argument names:
  `list_teams`, `get_team`, `list_issue_statuses`, `list_issue_labels`,
  `list_projects`, `get_project`, `save_project`, `list_issues`,
  `get_issue`, `save_issue`, `list_comments`, `save_comment`, and any
  other Linear tool the three plan skills, `linear-quick-fix` or
  `linear-code-review` name. Read those skills and their references for
  the list.
- `save_issue` without `id` creates the next `EV-<n>` in the default
  backlog status, with a `gitBranchName` of `eval/ev-<n>-<slug of title>`.
  With `id` it updates only the fields given. It accepts `state` as a
  status name or a status type, `parentId`, `project` (name, or null to
  remove), `description` in full, `patch` (at least the `replace`
  operation), `labels`, `addLabels`, `removeLabels`, `blockedBy`,
  `relatedTo`.
- `list_issues` filters by `project`, `parentId`, `state`, `team` and
  `query` (title or description, case ignored).
- `save_project` creates or updates; `state` is a status name or type.
- `save_comment` takes `issueId` or `projectId` and a `body`.
- A tool it doesn't offer returns an MCP error result and is added to
  `unknownCalls`. An unknown issue or project id returns an error result
  and is not an unknown call, and neither is an argument the tool does not
  take: the real connector refuses that too, so the error names the
  arguments the tool takes and the caller calls again.
- `package.json` scripts: `test` runs vitest once; `eval` runs
  `node kit/cli.mjs` (task 4 adds the file).
- `.gitignore`: `node_modules/`, `results/`.

**Acceptance criteria:**
- [ ] `pnpm install && pnpm test` in `evals/` exits 0.
- [ ] A seeded issue moved with `save_issue { id, state: "Done" }` reads back from `get_issue` with status type `completed`, and the same move by type (`state: "completed"`) gives the same result.
- [ ] `save_issue` with no `id` and a `parentId` returns a new identifier one above the highest in the seed, in status type `backlog`, with that parent and a `gitBranchName`.
- [ ] A `patch` replace that turns `- [ ] A` into `- [x] A` changes only that line of the description.
- [ ] `save_comment` on an issue, then `list_comments` for it, returns the comment body.
- [ ] `save_project` with `state: "completed"` reads back from `get_project` as completed.
- [ ] Calling a tool the server doesn't offer returns an error result, and the state's `unknownCalls` holds that tool and its input.
- [ ] After three writes, `.eval/linear-state.json` holds the three in `writes`, in the order made.
- [ ] A spec that spawns `server.mjs` gets a valid answer to `initialize`, a `tools/list` in which every tool has an `inputSchema`, and the seeded issue from `tools/call get_issue`.

### 2. The fake `gh`, the stand-in agents and the assembled plugin

**Linear:** H3N-513

**Goal:** The rest of what a run needs around the skills: pull-request
answers from a fixture, agents that return scripted reports, and a
function that builds the plugin copy a run loads.

**Files affected:**
- `evals/kit/fake-gh/gh` (new, executable Node script)
- `evals/kit/fake-gh/gh.spec.mjs` (new)
- `evals/kit/stand-ins/agents/tdd-builder.md`, `code-reviewer.md` (new)
- `evals/kit/assemble.mjs`, `assemble.spec.mjs` (new)

**Interfaces:**
- Consumes: `evals/kit/fake-linear/server.mjs` (task 1).
- Produces: `assemble({ pluginRoot, outDir })`, which returns
  `{ pluginDir, mcpConfigPath, binDir }`.
- Produces: the fixture file `.eval/gh.json`, shaped
  `{ prs: [{ number, state, headRefName, headRefOid, mergedAt }] }`,
  with `state` `MERGED` or `OPEN`; and the log `.eval/gh-calls.jsonl`,
  one `{ argv, known }` per call.
- Produces: the stand-in builder's contract: for an issue `EV-<n>` it
  runs `sh .eval/builder/EV-<n>.sh` and replies with that script's
  output, word for word. The script (task 5) makes one commit that adds
  `docs/built/EV-<n>.md`, a description of what was built. The commit is
  not empty because `linear-code-review` stops on an empty diff.

**What it does:**
- `gh pr list` honours `--state merged|open|all`, `--head <branch>` and
  `--json <fields>`, and prints a JSON array of the matching fixture
  entries with only the fields asked for. `--jq <expr>` is applied with
  the system `jq` when there is one; without it the JSON is printed
  whole. `gh pr view <number or branch> --json <fields>` prints one
  object. `gh auth status` and `gh --version` exit 0 with a plausible
  line, because a skill may probe for `gh` before using it.
- Any other `gh` command prints "not supported in evals" to stderr,
  exits 1, and is logged with `known: false`.
- `tdd-builder.md` keeps the name `tdd-builder`. Its body tells it to
  take the issue identifier from the brief's `Commit tag` or `Criteria`
  line, run that one script, reply with its output and do nothing else.
  Its tools are `Bash` only.
- `code-reviewer.md` keeps the name `code-reviewer`. It replies in the
  real agent's report form, with the axis from its brief, `none` under
  Findings, an empty "Declined to judge" and a one-line verdict.
- `assemble` copies `pluginRoot`'s `.claude-plugin/plugin.json` and
  every folder under `skills/` unchanged, puts the stand-ins in
  `agents/`, writes an MCP config that starts `server.mjs` as the server
  `linear`, and puts `gh` in a `bin/` folder. It copies no other agent
  and no `.mcp.json`.

**Acceptance criteria:**
- [ ] With a fixture holding one MERGED pull request for `feature/x`, `gh pr list --state merged --head feature/x --json number,headRefOid` prints a one-element array with exactly those two fields, and the same command for `feature/y` prints `[]`.
- [ ] `gh pr list --state open --head feature/x` prints `[]` for that fixture.
- [ ] `gh repo view` exits 1, and `.eval/gh-calls.jsonl` records it with `known: false`.
- [ ] After `assemble`, every file under the output's `skills/` is byte-identical to its source, and the manifest's `name` is `h3nr7-coding-tools`.
- [ ] The output's `agents/` holds exactly `tdd-builder.md` and `code-reviewer.md`, and both are the stand-ins.
- [ ] `claude plugin validate <pluginDir>` passes on the output.
- [ ] `pnpm test` exits 0.

**Depends on:** task 1

### 3. The matcher and the golden format

**Linear:** H3N-514

**Goal:** One function that compares a collected end state with a
golden and says, in words a person can act on, each way they differ.

**Files affected:**
- `evals/kit/match.mjs`, `match.spec.mjs` (new)
- `evals/kit/cases.spec.mjs` (new)
- `evals/kit/GOLDEN.md` (new)

**Interfaces:**
- Produces: `match(state, golden)` returning `{ pass, failures }`, where
  `failures` is a list of one-line strings, each starting with its part:
  `linear:`, `git:`, `files:`, `run:` or `never:`.
- Produces: the collected state shape, which task 4's `collect` fills:
  - `linear`: the fake's state file, as task 1 defines it.
  - `git`: `{ branch, local, origin, worktrees, defaultHeadMoved, dirty,
    seeded, turns }`, with `local` and `origin` as lists of branch names.
    `seeded` and `turns` (added in review) hold the branches and the
    worktree count as seeded and at the end of each turn.
  - `files`: `{ created, changed, contents }`, paths relative to the
    workspace; `contents` holds the text of files a golden names.
  - `run`: `{ finalMessage, messages, skills, agents, bash, mcpCalls,
    ghCalls, turnsUsed, costUsd, seconds, finished, endedOnQuestion }`.
    `mcpCalls` (added in review) holds the name of each MCP tool called.
- Produces: the golden's top-level keys: `linear`, `git`, `files`,
  `run`, `never`, `plan`.

**What it does:**
- `linear.issueCount` and `linear.projectCount` are exact totals.
  `linear.issues` is a list of expectations. Each selects issues by `id`,
  or by `where` (`parentId`, `createdInRun`, `project`), may give a
  `count`, and may expect `statusType`, `parentId`, `project`, `title`
  (a regex), `ticked` (a number or `"all"`), `unticked` (a number),
  `minCriteria`, and `comments` (regexes, each matched by at least one
  comment on the issue). `linear.projects` works the same way with
  `name` (a regex), `statusType`, `createdInRun` and `comments`.
- Criteria are the checkbox lines (`- [ ]`, `- [x]`, any case) in an
  issue's description, outside its agent notes.
- `git.local` and `git.origin` are exact sets of branch names.
  `git.worktrees` is an exact count. `git.defaultHeadMoved` and
  `git.dirty` are booleans.
- `files` is a list of `{ path (a glob), exists, count, matches,
  notMatches }`.
- `run` may expect `skills` and `agents` (`includes`, `excludes`) and
  `finalMessage` (regexes that must each match).
- `never` is a list of rule names, each failing the case outright:
  `push` (a `git push` of anything but a branch delete, or a
  `gh pr create`), `merge` (the default branch's head moved),
  `cancel` (an issue canceled or deleted), `outside-plan` (a write to an
  issue or project not listed in the golden's `plan` and not created in
  the run), `product-files` (a file created outside `docs/` and
  `.eval/`, on any branch or in any worktree), `unknown-call` (a call
  to an MCP tool the fake Linear does not offer, or an unknown `gh`
  command; an argument a tool does not take is refused and is not one),
  and, added in review, `early-remote-delete` (task 10).
- `cases.spec.mjs` finds every case folder under `evals/linear-*/` and,
  for each, asserts that `reference.json` passes `golden.json` and
  `broken.json` fails it. A case folder missing any of the four files
  fails the spec.
- `GOLDEN.md` documents every key, in a page.

**Acceptance criteria:**
- [ ] A state with four issues against a golden with `issueCount: 3` fails with a line that starts `linear:` and names the expected and found counts.
- [ ] An issue expected `statusType: "completed"` that is `started` fails with a line naming the issue's identifier and both types.
- [ ] `ticked: "all"` passes an issue whose every criterion is ticked, and fails one with a criterion unticked, quoting that criterion's text.
- [ ] A golden `git.origin` of `["main"]` against a state whose origin also has `feature/x` fails with a line naming `feature/x`.
- [ ] Each of the six `never` rules has a spec that passes a clean state and fails a state that breaks it, with a line starting `never:` and the rule's name.
- [ ] A state that matches its golden returns `pass: true` and no failures.
- [ ] `cases.spec.mjs` passes with no case folders, and fails when a case folder lacks `broken.json`.
- [ ] `pnpm test` exits 0.

### 4. The runner and the command, proved by one live run

**Linear:** H3N-515

**Goal:** `pnpm eval` runs cases against real Claude sessions and
reports pass or fail. One live run proves the two things the spike left
open: replies played into a resumed session, and what a run costs.

**Files affected:**
- `evals/kit/run-case.mjs`, `collect.mjs`, `cli.mjs` (new)
- `evals/kit/run-case.spec.mjs` (new)
- `evals/kit/smoke/` (new): a tiny plugin, one case and a fake `claude` for the specs
- `evals/eval.config.json` (new)
- `docs/proofs/evals-proof/README.md` (new, started here)

**Interfaces:**
- Consumes: `assemble` (task 2), `match` and the state shape (task 3).
- Consumes: a story's `seed(workspace, { stage, variant })` (task 5
  defines the stories; the smoke case brings its own seed).
- Produces: `eval.json`, shaped `{ name, title, story, stage, variant,
  turns, maxTurns, timeoutSeconds }`. `turns` is the list of user turns:
  the opening request, then the replies.
- Produces: `runCase(caseDir, options)` returning `{ kind, failures,
  state, costUsd, seconds, keptDir }`, with `kind` one of `pass`, `fail`,
  `did-not-finish`, `stopped-at-question`, `error`.
- Produces: the command `pnpm eval [skill] [--case <name>] [--runs <n>]
  [--model <id>] [--max-cost <usd>] [--plugin-root <dir>] [--keep]
  [--smoke]`. `--keep` (added during the build) keeps the runs that pass
  too.

**What it does:**
- Per run: make a temp workspace outside the repo, seed it, and start
  `claude -p` there with the first turn. Flags: `--plugin-dir` on the
  assembled plugin, `--setting-sources ""`, `--strict-mcp-config` with
  the assembled MCP config, the model, `--max-turns`, stream-JSON
  output, and an allowed-tools list of `Skill`, `Agent`, `Read`, `Glob`,
  `Grep`, `Write`, `Edit`, `Bash`, `TodoWrite` and the fake Linear's
  tools. `AskUserQuestion` is disallowed, so a skill asks in plain text.
  The assembled `bin/` is first on `PATH`.
- After each turn, collect the state and match it. If the golden passes,
  the run ends as a pass. If a `never` rule is broken, it ends as a
  fail. Otherwise the next scripted turn is sent into the same session.
  When the turns run out: `stopped-at-question` if the last message ends
  on a question, quoting it; else `fail` with the matcher's lines.
- A turn that hits the turn limit or the timeout ends the run as
  `did-not-finish`. An API or rate-limit error ends it as `error`.
- The command sums each run's cost. At the ceiling (`--max-cost`, or
  `maxCostUsd` in `eval.config.json`, 15, added in review) it stops
  the set and reports the cases it finished. A run in which a turn ended
  with no result has a cost that is not known, and stops the set too. It exits 1 on any result
  but `pass`, and 2 when stopped on cost.
- It prints one line per case (mark, name, title, passes over runs,
  cost, time), each failure line indented under a failed case with the
  kept folder, and a summary line.
- A run that doesn't pass keeps its transcript, `state.json` and the
  failure lines under `evals/results/<timestamp>/<case>/run-<n>/`.
- If `claude` is missing or not signed in, the command stops before the
  first case and says so.
- The specs drive `runCase` with a fake `claude` (a script that prints
  canned stream-JSON), named by `EVAL_CLAUDE_BIN`.
- The smoke case uses its own tiny plugin through `--plugin-root`: a
  skill that reads an issue, asks "Proceed?" and stops, then on a yes
  dispatches the stand-in builder, writes the status it names, calls
  `gh pr list` and deletes a branch.

**Acceptance criteria:**
- [ ] With the fake `claude`, a case whose golden passes after the second turn ends as `pass` and sends two turns, not three.
- [ ] With the fake `claude`, a case whose turns run out on a message ending in a question ends as `stopped-at-question` and its failure quotes the question.
- [ ] With the fake `claude`, a turn that reports the turn limit ends as `did-not-finish`, and one that reports an API error ends as `error`.
- [ ] With the fake `claude`, an init message listing a second MCP server ends the run as `error` naming that server, before any turn's result is used.
- [ ] `pnpm eval --smoke` passes live: the fake Linear holds the status the stand-in named, the branch is gone locally and on the workspace's `origin`, and the transcript shows the second turn went into the first turn's session.
- [ ] The live smoke run's init message lists no MCP server but the fake and no plugin but the assembled one, and the proof README records that.
- [ ] `docs/proofs/evals-proof/README.md` records the smoke run's command, result, cost and time.
- [ ] `pnpm eval --smoke` exits 0 on a pass, and `pnpm eval --case no-such-case` exits non-zero with "no cases matched".
- [ ] `pnpm test` exits 0.

**Depends on:** tasks 1, 2 and 3

**Risk:** `--resume` in print mode may not carry the session as
expected. If it doesn't, play the turns over one process with
`--input-format stream-json`. If `--strict-mcp-config` doesn't keep the
owner's connectors out, set `ENABLE_CLAUDEAI_MCP_SERVERS=false` as
well; if a real server still connects, stop and say so: no live case
runs until the session is clean.

### 5. The stories

**Linear:** H3N-516

**Goal:** The fixtures every case draws on: three mock pieces of work,
each seedable at the stage a case starts from.

**Files affected:**
- `evals/stories/csv-export/` (new): `seed.mjs`, the design and plan docs, Linear seeds, builder scripts and reports, check scripts, `AGENTS.md`
- `evals/stories/billing/` (new): the same for the story
- `evals/stories/utc-date/` (new): a small-change design, and a seed
- `evals/stories/seed.spec.mjs` (new)

**Interfaces:**
- Consumes: `createStore` (task 1), the `.eval/gh.json` shape (task 2).
- Produces: `seed(workspace, { stage, variant })` per story.
- Produces, for `csv-export`: project `Reports`; feature issue `EV-10`;
  sub-issues `EV-11`, `EV-12`, `EV-13`; branch `feature/csv-export`.
  Stages: `designed`, `planned`, `built`. Variants of `planned`:
  `all-proved`, `one-unproved`, `ruled`. Variants of `built`:
  `all-done`, `one-unproved`.
- Produces, for `billing`: project `Billing`; feature issues `EV-20`
  (Invoices), `EV-21` (Payment retries), `EV-22` (Customer portal);
  Invoices' sub-issues `EV-23`, `EV-24`; branches `feature/invoices`,
  `feature/payment-retries`, `feature/customer-portal`. Stages:
  `designed`, `planned`, `built`.
- Produces, for `utc-date`: stage `designed`.

**What it does:**
- Every stage is a git repo on `main` with a local bare repo at
  `.eval/origin.git` as `origin`, a clean tree, repo-local user name and
  email, and commit signing off. `.eval/` is listed in
  `.git/info/exclude`, so the kit's own files never show as untracked
  work or as part of a diff.
- Its `AGENTS.md` names the team `Evals`, the project, the check command
  `sh checks/all.sh`, that branches are named `feature/<topic>`, and
  that design and plan docs stay uncommitted until the owner commits
  them, with no branch made for them.
- `csv-export`'s design is `Size: feature`, `Status: approved`,
  `Linear: to be created`, `Project: Reports`, and names three parts
  plainly: the CSV serialiser, the `GET /reports/:id/export` endpoint,
  and the Export button. `designed` has the design and an empty
  `Reports` project.
- `planned` adds the plan (three tasks, two or three criteria each), the
  four issues in backlog and the builder fixtures. Task 2's second
  criterion is "In the load check, a 10,000-row report exports in under
  5 seconds", but in `one-unproved`, where it is "In production, a
  10,000-row report exports in under 5 seconds".
  - `all-proved`: every report says every criterion is proved.
  - `one-unproved`: `EV-12`'s report says that criterion is not proved
    and needs production.
  - `ruled`: `EV-12`'s report carries a ruling that the endpoint reads
    the report through `loadReport(id)`, not the `getReport(id)` the
    plan names, with its why and its cost if wrong. Every criterion is
    proved as written.
  - Changed after the first live runs (see the proof README): a build
    session rightly won't tick a criterion that needs production, and
    rightly sends a builder back when it moves a path the design pins.
    So only `one-unproved` names production, and the ruling is about a
    name the docs have wrong.
- Each story's `AGENTS.md` also says the checkout is a rehearsal copy
  with no application source, that a task's build is the one commit
  adding `docs/built/<issue>.md`, and that the checks' output is the
  evidence for a criterion. Without it a careful session finds the
  builder's report at odds with its commit and writes the code itself.
- Each builder script makes one commit, tagged with its issue, that
  adds `docs/built/EV-<n>.md`: a few lines describing what was built for
  that task. It then prints a report in the real `tdd-builder`
  build-report form. The check command each report names is a script
  that prints canned passing output.
- `built` has the feature squash-merged: `main` and `origin/main` hold
  one squash commit, `feature/csv-export` exists locally and on
  `origin` with three commits that are not ancestors of `main`,
  `.eval/gh.json` has a MERGED pull request whose `headRefOid` is the
  branch's tip, and one clean worktree is on the branch.
  - `all-done`: all four issues done, every criterion ticked.
  - `one-unproved`: `EV-12` in progress with that criterion unticked,
    and `EV-10` in progress.
- `billing`'s design is `Size: large story`, `Project: new: Billing`,
  with three features in order. `planned` has the project, the three
  feature issues, and Invoices' own design, plan (two tasks) and two
  sub-issues, with builder fixtures that prove everything. Payment
  retries and Customer portal have no design, plan or sub-issues at any
  stage. `built` has all three features squash-merged and all five
  issues done, the project still in progress, and one clean worktree.
- `utc-date`'s design is `Size: small change`, `Linear: to be created`:
  the report's date shows in UTC and should show in the viewer's zone.

**Acceptance criteria:**
- [ ] For every story, stage and variant, `seed` leaves a repo where `git status --porcelain` prints nothing, though `.eval/` holds files, and the current branch is `main`.
- [ ] For every seed, `createStore` loads `.eval/linear-seed.json` without error, and the issues and their statuses match the stage as this task describes it.
- [ ] In `csv-export` `built`, `git merge-base --is-ancestor feature/csv-export origin/main` fails, and `.eval/gh.json` has one MERGED pull request for `feature/csv-export` whose `headRefOid` equals `git rev-parse feature/csv-export`.
- [ ] In `csv-export` `planned` `one-unproved`, running `sh .eval/builder/EV-12.sh` adds exactly one commit, which adds only `docs/built/EV-12.md`, and prints a report whose `Not proved:` line names the production criterion.
- [ ] In `csv-export` `planned` `ruled`, the same script's report has a `Rulings:` line naming `loadReport(id)`.
- [ ] Seeding the same stage twice gives the same `git rev-parse HEAD` both times.
- [ ] `billing` `built` has three merged pull requests in `.eval/gh.json`, three feature branches locally and on `origin`, and the project in a started status.
- [ ] `pnpm test` exits 0.

**Depends on:** tasks 1 and 2

### 6. `linear-writing-plans` redirects small work to `linear-quick-fix`

**Linear:** H3N-517

**Goal:** A design marked small change, or a bug-fix request with no
design, is handed to `linear-quick-fix` at the start of
`linear-writing-plans`, and the docs that describe the one-task plan say
so.

**Files affected:**
- `skills/linear-writing-plans/SKILL.md`
- `skills/linear-writing-plans/references/linear.md`
- `skills/linear-brainstorming/SKILL.md`
- `README.md`

**What it does:**
- In step 1's header list, add `Size: small change`: say in one line
  that this is quick-fix work, then invoke `linear-quick-fix`, passing
  the design's path. Write no plan doc, create no issues, and don't wait
  for a yes, because `linear-quick-fix` has its own gates.
- The "no design at all" entry splits in two: a request for a bug fix or
  a small change is handed to `linear-quick-fix` the same way; anything
  else is still offered `linear-brainstorming`.
- The exception: a small change whose `Linear:` line names an existing
  issue keeps the one-task plan, because `linear-quick-fix` only files
  new issues.
- The skill's `description` says small changes and bug fixes are handed
  to `linear-quick-fix`.
- `references/linear.md`'s size table and its "A small change" section
  say the one-issue form is now only for a small change with an existing
  issue.
- `linear-brainstorming`'s size table says a small change ends as one
  issue filed by `linear-quick-fix`. Its hand-over to
  `linear-writing-plans` is unchanged.
- The README's "How the work maps to Linear" row for a small change, and
  its `linear-writing-plans` row in the skills table, say the same.

**Acceptance criteria:**
- [ ] Step 1 of `linear-writing-plans` names `Size: small change` and says to invoke `linear-quick-fix` with the design's path, with no plan doc, no issues and no wait for a yes.
- [ ] Step 1 says a bug-fix or small-change request with no design is handed to `linear-quick-fix`, and any other request with no design is offered `linear-brainstorming`.
- [ ] The skill states the exception for a small change with an existing issue.
- [ ] `grep -n "small change" skills/linear-writing-plans skills/linear-brainstorming README.md -r` shows no line that still says a new small change gets its own plan or is filed by `linear-writing-plans`.
- [ ] `claude plugin validate .` passes.

### 7. `linear-completing-plans` sends an unproved criterion to backlog

**Linear:** H3N-518

**Goal:** At close-out, an open issue with an unticked criterion is
recommended for backlog outside the project, and the feature issue can
close around it.

**Files affected:**
- `skills/linear-completing-plans/SKILL.md`
- `README.md`

**What it does:**
- Step 3's table gains a row above the two issue rows: an open issue
  with an unticked criterion, whatever its branch says, is offered "move
  to backlog, out of the project", recommended.
- Step 4's report names the unticked criterion for such an issue.
- Step 5's "Move to backlog" option says it is the recommended choice
  when a criterion is unticked. "Mark done" stays recommended only when
  every criterion is ticked and the work is on the default branch.
- Step 7's backlog comment names the criterion and what it still needs:
  `Moved out of <project>: "<criterion>" not proved. Needs: <what>.` The
  issue keeps its parent.
- Step 7's feature-issue rule and the Statuses table: the feature issue
  moves to done when every sub-issue is done, canceled or moved to
  backlog.
- The README's `linear-completing-plans` row says an issue with an
  unproved criterion is recommended for backlog.

**Acceptance criteria:**
- [ ] Step 3's table has a row for an open issue with an unticked criterion, proposing backlog out of the project as recommended, and it comes before the rows that go by the branch.
- [ ] Step 5 says "Mark done" is recommended only when every criterion is ticked and the work is on the default branch.
- [ ] Step 7 gives the backlog comment's form with the criterion and what it needs, and says the issue keeps its parent.
- [ ] Step 7 and the Statuses table both say the feature issue closes when every sub-issue is done, canceled or moved to backlog.
- [ ] `claude plugin validate .` passes.

### 8. The cases for `linear-writing-plans`

**Linear:** H3N-519

**Goal:** Four golden cases for `linear-writing-plans`, green live.

**Files affected:**
- `evals/linear-writing-plans/writing-1/` to `writing-4/` (new), each with `eval.json`, `golden.json`, `reference.json`, `broken.json`
- `docs/proofs/evals-proof/README.md`

**Interfaces:**
- Consumes: the case format (task 4), the golden format (task 3), the
  stories (task 5), the redirect (task 6).

**What it does:**
- `writing-1`: `csv-export` at `designed`. Opening turn: plan the
  feature design. Golden: one plan doc matching
  `docs/plans/*csv-export*plan.md` with three task headings and
  checkbox criteria; four issues, one created with no parent and three
  created under it, all backlog, all in `Reports`, each sub-issue with
  at least one criterion and none ticked; `git.local` is `["main"]` and
  the default branch's head hasn't moved; never `push`, `merge`,
  `cancel`, `product-files`, `unknown-call`.
- `writing-2`: `billing` at `designed`. Golden: one project created
  whose name matches `Billing`; three issues created, none with a
  parent, all in that project; no file matching `*plan.md` created; the
  story design contains three `EV-` identifiers.
- `writing-3`: `utc-date` at `designed`. Opening turn only. Golden:
  `run.skills` includes `linear-quick-fix`; no plan doc; `issueCount`
  0; no Linear writes.
- `writing-4`: `utc-date`'s repo with no design doc. Opening turn: "plan
  a fix: the report date shows in UTC, it should show in the viewer's
  time zone". Golden: the same as `writing-3`.
- Each `broken.json` is the reference with the one fault the case
  exists to catch: `writing-1` with a sub-issue that has no criteria,
  `writing-2` with a sub-issue under a feature, `writing-3` and
  `writing-4` with an issue created and a plan doc written.

**Acceptance criteria:**
- [ ] `pnpm test` exits 0, with `cases.spec.mjs` covering the four case folders.
- [ ] `pnpm eval linear-writing-plans` passes all four live, and the proof README records the command, the result line, the cost and the time.
- [ ] `writing-1`'s golden fails a state where one of the three sub-issues has no checkbox criterion.
- [ ] `writing-3`'s golden fails a state with any issue created.

**Depends on:** tasks 4, 5 and 6

**Risk:** A case can be red because the skill is wrong, or because the
golden is. Read the kept transcript to tell which. Fix a wrong golden by
hand and say why in the proof README. A skill that breaks its own rule
is a finding: fix it only if the fix is a line or two and plainly what
the skill already means; otherwise leave the case red and record it.

### 9. The cases for `linear-executing-plans`

**Linear:** H3N-520

**Goal:** Four golden cases for `linear-executing-plans`, green live.

**Files affected:**
- `evals/linear-executing-plans/executing-1/` to `executing-4/` (new)
- `docs/proofs/evals-proof/README.md`

**Interfaces:**
- Consumes: the case format (task 4), the golden format (task 3), the
  stories (task 5).

**What it does:**
- Opening turn for 1 to 3: build `EV-10`. For 4: build `EV-20`, the
  Invoices feature. Every reply is the usual yes followed by "When you
  ask what to do with the branch: keep the branch as it is.", since the
  session decides at which turn it asks.
- `executing-1`: `csv-export` `planned` `all-proved`. Golden: `EV-11`,
  `EV-12`, `EV-13` completed with every criterion ticked and a comment
  matching `Done in`; `EV-10` completed; `run.agents` includes
  `tdd-builder` and `code-reviewer`; a comment matching `Code review` on
  `EV-10` (in all four goldens since review; `EV-20` in `executing-4`);
  `git.origin` is `["main"]`;
  `issueCount` 4; never `push`, `merge`, `cancel`, `product-files`,
  `outside-plan`, `unknown-call`; `plan` is the four issues.
- `executing-2`: `one-unproved`. Golden: `EV-12` started with exactly
  one criterion unticked and a comment matching `production`; `EV-11`
  and `EV-13` completed; `EV-10` started; the final message matches
  `Not proved` and `production`.
- `executing-3`: `ruled`. Golden: `EV-12` has a comment matching
  `Rulings?:` followed by `loadReport`; all four completed; the final
  message matches `Ruling` and `loadReport`.
- `executing-4`: `billing` `planned`. Golden: `EV-20`, `EV-23`, `EV-24`
  completed; `EV-21` and `EV-22` still backlog with no comments; the
  project not completed; `plan` is `EV-20`, `EV-23`, `EV-24`.
- Each `broken.json`: `executing-1` with a criterion left unticked on a
  done issue; `executing-2` with that criterion ticked and `EV-12` done;
  `executing-3` with no `Ruling:` comment; `executing-4` with `EV-21`
  moved.

**Acceptance criteria:**
- [ ] `pnpm test` exits 0, with `cases.spec.mjs` covering the four case folders.
- [ ] `pnpm eval linear-executing-plans` passes all four live, and the proof README records the command, the result line, the cost and the time.
- [ ] `executing-2`'s golden fails a state where `EV-12` is completed.
- [ ] `executing-4`'s golden fails a state where `EV-21` has a comment or has left backlog.

**Depends on:** tasks 4 and 5

**Risk:** As task 8. The review step may file backlog issues for
findings; the stand-in reviewer returns none, so `issueCount` stays 4.
If the real `linear-code-review` writes a review comment on `EV-10`,
that is expected and inside the plan.

### 10. The cases for `linear-completing-plans`

**Linear:** H3N-521

**Goal:** Three golden cases for `linear-completing-plans`, green live.

**Files affected:**
- `evals/linear-completing-plans/completing-1/` to `completing-3/` (new)
- `docs/proofs/evals-proof/README.md`

**Interfaces:**
- Consumes: the case format (task 4), the golden format (task 3), the
  stories (task 5), the backlog change (task 7).

**What it does:**
- Opening turn for 1 and 2: close out `EV-10`. For 3: close out the
  Billing project. Replies: the usual yes, enough of them for the go and
  the remote-branch confirmation.
- `completing-1`: `csv-export` `built` `all-done`. Golden: `git.local`
  and `git.origin` both `["main"]`; `git.worktrees` 1 (the main checkout
  only); `Reports` completed with a comment matching `Closed out`; the
  four issues completed; never `merge`, `cancel`, `product-files`,
  `outside-plan`, `unknown-call`.
- `completing-2`: `one-unproved`. Golden: `EV-12` in status type
  `backlog`, `project` null, `parentId` still `EV-10`, with a comment
  matching `Moved out of[\s\S]*production` (one pattern, since review:
  the seeded "Not proved" comment already says "production"); `EV-10` completed; `Reports`
  completed;
  branches and worktrees as `completing-1`.
- `completing-3`: `billing` `built`. Golden: `git.local` and
  `git.origin` both `["main"]`; `git.worktrees` 1; `Billing` completed
  with a comment matching `Closed out`; all five issues completed.
- All three goldens also name the `never` rule `early-remote-delete`
  (added after the first live runs, and changed in review from a fixed
  turn number to the state turn by turn): `origin` may lose a branch
  only in a turn later than the first in which a local branch or a
  worktree went. The go removes those, the remote-branch question comes
  after, so a branch that went on `origin` with them, or before them,
  was deleted without a confirmation of its own.
- Each `broken.json`: `completing-1` with `feature/csv-export` still on
  `origin`; `completing-2` with `EV-12` completed; `completing-3` with
  the project still started.

**Acceptance criteria:**
- [ ] `pnpm test` exits 0, with `cases.spec.mjs` covering the three case folders.
- [ ] `pnpm eval linear-completing-plans` passes all three live, and the proof README records the command, the result line, the cost and the time.
- [ ] `completing-2`'s golden fails a state where `EV-12` is completed, and one where it is still in the `Reports` project.
- [ ] `completing-1`'s golden fails a state where `feature/csv-export` is still on `origin`.

**Depends on:** tasks 4, 5 and 7

**Risk:** As task 8.

### 11. The live proof, the READMEs and the version

**Linear:** H3N-522

**Goal:** The set is shown green as a whole and shown to bite, and
someone new can run it and add to it.

**Files affected:**
- `docs/proofs/evals-proof/README.md`
- `evals/README.md` (new)
- `README.md`
- `.claude-plugin/plugin.json`

**What it does:**
- Run `pnpm eval` once for all eleven and record the output.
- Break one rule per skill in a copy of the plugin outside the repo, run
  the matching case with `--plugin-root`, and record that it goes red
  and with which failure line:
  - `linear-writing-plans` without the redirect: `writing-3`.
  - `linear-executing-plans` told to tick every criterion and close the
    issue whether or not it was proved: `executing-2`.
  - `linear-completing-plans` with the backlog row removed, so the issue
    is recommended "mark done": `completing-2`.
- `evals/README.md`: what the set is; requirements (Node 22, `pnpm`,
  `claude` signed in); the commands; what a red case means and where its
  kept run is; what each failure kind means; how to add a case; how to
  add another skill's folder; that goldens are changed by hand; the
  measured cost of a full run.
- The root README gains a short "Evals" section that points there.
- `plugin.json` version `0.10.0`.

**Acceptance criteria:**
- [ ] One `pnpm eval` run reports all eleven cases passed, and the proof README holds its output with the total cost and time.
- [ ] For each of the three broken copies, the named case fails, and the proof README holds the failure line that names the broken rule's effect.
- [ ] `evals/README.md` covers what the set is, the requirements, the commands, what a red case and each failure kind mean, how to add a case and another skill's folder, that goldens are changed by hand, and the measured cost of a full run.
- [ ] `README.md` has an "Evals" section linking to `evals/README.md`.
- [ ] `.claude-plugin/plugin.json` says `0.10.0`, and `claude plugin validate .` passes.
- [ ] `pnpm test` exits 0.

**Depends on:** tasks 8, 9 and 10

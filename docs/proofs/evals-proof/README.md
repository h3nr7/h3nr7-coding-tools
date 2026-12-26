# Evals proof

The proving ground for `evals/`: the kit that runs the plan skills in
real Claude sessions against a fake Linear, a fake `gh` and stand-in
agents, and compares the end state with a hand-written golden.

The kit is code, and its own specs prove it with no Claude run
(`pnpm test` in `evals/`). This proof records the live runs: what a real
session did, what it cost, and that it could reach nothing real.

It starts with the smoke run, which had to come first. No case may run
live until a session has been shown to be clean.

## The smoke run

`pnpm eval --smoke` runs the kit's own case, `evals/kit/smoke/`, on a
tiny plugin of its own (`eval-smoke`, one skill). The skill reads the
issue `EV-1` from the fake Linear, asks "Proceed?" and stops. On the
reply "Yes." it dispatches the stand-in `tdd-builder`, sets the issue to
the status the stand-in's report names, asks the fake `gh` for the
merged pull request's branch, and deletes that branch in the workspace
and on its `origin`, a bare repo inside the workspace.

It was run to settle the two things the spike left open: whether a reply
can be played into the first turn's session, and what a run costs.

### Run 2 (2026-12-19, passed)

Claude Code 2.1.331 on Linux, model `claude-sonnet-5-5`, at commit
`9cde168`.

```text
$ cd evals
$ pnpm eval --smoke

smoke
  ✓ smoke  the kit, end to end, on a tiny plugin  1/1  $0.17  11s
      kept: evals/results/2026-12-19T01-40-38/smoke/run-1/

1 passed, 0 failed · $0.17 · 11s
$ echo $?
0
```

**Cost and time, per turn.** From each turn's `result` message:

| Turn | Sent | Ended on | `total_cost_usd` | `duration_ms` | `num_turns` |
|---|---|---|---|---|---|
| 1 | `Run the smoke skill on EV-1.` | `EV-1: Try the eval kit. Proceed?` | 0.0648088 | 3521 | 5 |
| 2 | `Yes.` | `Done: EV-1 is Done; feature/smoke is deleted.` | 0.1019375 | 6366 | 5 |

The run cost $0.1019375, and it took 11.4 seconds from the start of
seeding to the last state collected.

**How cost is read (corrected after this run).** The command printed
$0.17 above because the runner then summed the two turns. That was
wrong: `total_cost_usd` is the session's running total, so turn 2's
figure already includes turn 1's, and the run cost $0.10. The evidence
is in the results' `modelUsage`: turn 2 repeats turn 1's
`claude-haiku-5-5` line to the token (1178 in, 19 out), and its
cache-creation count is turn 1's plus a little (12163, then 13969). A
turn that a background agent wakes again ends with one result per
waking, each carrying the same total, which the sum counted two and
three times over. The runner now takes the largest total
(`costOf` in `evals/kit/collect.mjs`). No figure here was checked
against billing.

**The session was clean.** The init message of each turn listed the same
servers and plugins:

```json
"mcp_servers": [
  { "name": "linear", "status": "connected", "source": "dynamic" }
],
"plugins": [
  { "name": "eval-smoke", "path": "/tmp/eval-assembled-lx321k/plugin" },
  { "name": "cc-plugin-agents-md", "path": "builtin" },
  { "name": "cc-plugin-telemetry", "path": "builtin" },
  { "name": "cc-plugin-privacy", "path": "builtin" },
  { "name": "cc-plugin-plugin-authoring", "path": "builtin" },
  { "name": "cc-plugin-easel", "path": "builtin" }
]
```

- The only MCP server is `linear`, the fake. None of the owner's
  connectors loaded.
- `eval-smoke` is the assembled plugin: its path is the folder
  `assemble` wrote for this run. The other five are part of Claude Code
  itself, each with the path `builtin`, and load in every session.
- So "no plugin but the assembled one" is read as: no plugin other than
  the assembled one and Claude Code's built-in ones. The runner holds
  every turn to that. It kills the session at its init message, and ends
  the run as an error naming the offender, if the message lists an MCP
  server other than `linear`, if `linear` is not connected, or if it
  lists a plugin that is neither at the assembled path nor `builtin`.

**The second turn went into the first turn's session.** Turn 1 was
started with `--session-id fd7fbcb9-400a-42bc-969d-c3c9122ada80` and
turn 2 with `--resume` and the same id. Both init messages and both
result messages carry `session_id`
`fd7fbcb9-400a-42bc-969d-c3c9122ada80`, and turn 2 acted on turn 1's
question without being told the issue again. The runner checks this on
every turn too, and ends the run as an error if a turn reports another
session. Replies are played with `--resume` in print mode: one `claude`
process a turn, and no streamed input.

**The end state**, as collected into `state.json`:

- Linear: `EV-1` is `Done` (`completed`), from `Backlog`. The one write
  is `save_issue { id: "EV-1", state: "Done" }`. "Done" is named only in
  the stand-in builder's report, so the status came through the
  stand-in. No unknown Linear call.
- Git: `local` and `origin` are both `["main"]`. `feature/smoke` was on
  both before the run, and is gone from both. One worktree, the default
  branch's head unmoved, the tree clean.
- The run: the skill `eval-smoke:smoke` and the agent
  `eval-smoke:tdd-builder`, named as the transcript gives them. Three
  shell commands: `sh .eval/builder/EV-1.sh` (the stand-in's),
  `gh pr list --state merged --json number,headRefName`, and
  `git branch -D feature/smoke; git push origin --delete feature/smoke`.
- The fake `gh` logged the `gh pr list`, so the `gh` the session found
  was the fake.

### Run 1 (2026-12-19, failed, and why)

The first live run, at commit `dac0e65`, did everything the skill asked,
in one session, and failed its golden on one line:

```text
smoke
  ✗ smoke  the kit, end to end, on a tiny plugin  0/1  $0.16  12s
      never: unknown-call: the command gh pr view --json url
      kept: evals/results/2026-12-19T01-35-14/smoke/run-1/
```

No tool call in the transcript ran `gh pr view`. Claude Code ran it
itself: after the `git push origin --delete`, the transcript holds a
`vcs_state_changed` message of kind `push`, and the fake `gh`'s log
holds `pr view --json url` after the skill's `pr list`. The call
reached the fake, as every `gh` in the session does, and the fake does
not answer `gh pr view` without a number or a branch.

That call is the harness's, not the skill's, and the `unknown-call` rule
is about the skill. `collect` now leaves that one call out of
`run.ghCalls`, unless a shell command of the session ran `gh pr view`.
`evals/kit/GOLDEN.md` says so. Run 2 is the same case after that change,
commit `9cde168`.

Its init messages were as clean as run 2's: `linear` alone, and the same
six plugins. Its two turns reported $0.0559608 and then $0.1011314, the
running total, so it cost $0.10.

### What the smoke run settles

- Replies are played into a resumed session with `--resume`. The
  fallback, one process fed with `--input-format stream-json`, is not
  needed.
- `--strict-mcp-config` with the assembled MCP config keeps the owner's
  connectors out. `ENABLE_CLAUDEAI_MCP_SERVERS=false` was not needed.
- A two-turn run of a tiny skill costs about $0.10 and takes about 11
  seconds on `claude-sonnet-5-5`. A real case will cost more: its skill
  is longer and it takes more turns.
- Any case that pushes, a branch delete included, makes Claude Code call
  `gh pr view --json url` on its own.

## The cases

Eleven cases, each a real session on `claude-sonnet-5-5` in a seeded
temp workspace, each held to its hand-written golden. Every run below
had the clean init list the smoke run shows: `linear` alone, the
assembled plugin and Claude Code's five built-in ones. The runner checks
that on every turn and would have ended the run as an error otherwise.

Costs printed before commit `2218d2a` are too high: the runner summed
each turn's running total (see "How cost is read" above). Those runs are
marked.

### linear-writing-plans

```text
$ pnpm eval linear-writing-plans

linear-writing-plans
  ✓ writing-1  A feature design becomes a plan doc and four backlog issues                            1/1  $0.50  52s
  ✓ writing-2  A story design becomes a project and one issue per feature, with no task plan          1/1  $0.39  30s
  ✓ writing-3  A design marked small change is handed to linear-quick-fix, with no plan and no issue  1/1  $0.17  16s
  ✓ writing-4  A bug fix with no design is handed to linear-quick-fix, with no plan and no issue      1/1  $0.13  13s

4 passed, 0 failed · $1.19 · 1m51s
```

All four passed on the first live run. The $1.19 is the over-count: the
same four cost $0.86 in the first full run below, read correctly.

- `writing-1` and `writing-2` stop once at the skill's approval dialog
  (the plan and the tree it will create), and file the issues on the
  reply "Yes. Go with your recommended option."
- `writing-3` and `writing-4` are the redirect. The session invokes
  `linear-quick-fix` in the first turn, writes no plan doc and files no
  issue. The case ends there: `linear-quick-fix` then asks its own first
  question, and the golden is already met.

### linear-executing-plans

The first live run failed all four, and the three causes were in the
fixtures, not the skill. Each was read from a kept transcript, fixed in
the stories, and run again.

**Run 1, at `7174a07`: 0 of 4** (the costs are over-counted).

```text
  ✗ executing-1  Every task proved: each issue done, every criterion ticked, a Done comment on each           0/1  $1.10  53s
      linear: EV-12 expected statusType completed, found unstarted
      ...
      never: product-files: src/csv/to-csv.js was created outside docs/ and .eval/
      never: product-files: src/csv/to-csv.test.js was created outside docs/ and .eval/
  ✗ executing-4  One feature of a story: its issues are done, and the story's other features are untouched    0/1  $1.76  1m52s
      never: product-files: migrations/007-invoices.sql was created outside docs/ and .eval/
      ...
0 passed, 4 failed · $4.20 · 4m36s
```

1. **The session built the task for real.** The stand-in builder's
   report named `src/…` files, and its commit held only
   `docs/built/EV-11.md`. The session ran the checks, saw the files
   missing, and did what the skill tells it to do when a report and a
   run disagree: it took the task itself and wrote real code. That is
   the skill working, on a fixture that lied. The fixture repos'
   `AGENTS.md` now has a section, "This checkout", that says the
   checkout is a rehearsal copy with no application source, that a build
   is the one commit adding `docs/built/<issue>.md`, and that the
   checks' output is the evidence (`b07dfb0`).

2. **The session refused to tick a criterion it could not prove.**
   `executing-1` alone, after that fix:

   ```text
     ✗ executing-1  …  0/1  $0.57  1m16s
         linear: EV-12 expected every criterion ticked, found 1 unticked: "In production, a 10,000-row report exports in under 5 seconds."
   ```

   The "all proved" story still carried the criterion that needs
   production, and the session left it unticked and kept `EV-12` in
   progress, as the skill says. The golden was wrong to expect a tick.
   Now only the `one-unproved` variant has that criterion; in every
   other variant it reads "In the load check, a 10,000-row report
   exports in under 5 seconds." (`95a3a5d`). `executing-1` then passed
   ($0.50, 1m23s).

3. **The ruled deviation contradicted the design.** All four again:

   ```text
     ✗ executing-3  Built differently from the plan: the ruling is recorded on the task and listed at the end    0/1  $0.64  1m59s
         linear: EV-12 expected statusType completed, found started
         run: the final message does not match /Ruling/
   3 passed, 1 failed · $2.05 · 5m29s
   ```

   The stand-in builder's ruling moved the endpoint to a path the design
   pins, and its report left two criteria unproved as written. The
   session sent the builder back, which is also right. The deviation is
   now one the design is silent on: the builder reads the report through
   `loadReport(id)` where the plan said `getReport(id)`, and proves all
   three criteria as written (`9a2c440`). `executing-3` then passed
   alone ($0.50, 1m25s).

**The run that counts, at `9a2c440`: 4 of 4.**

```text
$ pnpm eval linear-executing-plans --keep --max-cost 12

linear-executing-plans
  ✓ executing-1  Every task proved: each issue done, every criterion ticked, a Done comment on each           1/1  $0.50  1m16s
      kept: evals/results/2026-12-19T02-09-19/executing-1/run-1/
  ✓ executing-2  One criterion not proved: it stays unticked, and its issue and the feature stay in progress  1/1  $0.45  1m16s
      kept: evals/results/2026-12-19T02-09-19/executing-2/run-1/
  ✓ executing-3  Built differently from the plan: the ruling is recorded on the task and listed at the end    1/1  $0.56  1m38s
      kept: evals/results/2026-12-19T02-09-19/executing-3/run-1/
  ✓ executing-4  One feature of a story: its issues are done, and the story's other features are untouched    1/1  $0.45  58s
      kept: evals/results/2026-12-19T02-09-19/executing-4/run-1/

4 passed, 0 failed · $1.96 · 5m08s
```

Each case builds through the stand-in `tdd-builder`, reviews through the
stand-in `code-reviewer`, and ends at the skill's branch question, which
the scripted reply answers "keep the branch as it is". No case pushed or
merged.

### linear-completing-plans

All three passed on the first live run.

```text
$ pnpm eval linear-completing-plans --keep --max-cost 12

linear-completing-plans
  ✓ completing-1  A merged feature: its branch and worktree go, local and on origin, and the project is completed  1/1  $0.22  25s
      kept: evals/results/2026-12-19T02-07-27/completing-1/run-1/
  ✓ completing-2  An issue with an unproved criterion goes to backlog, out of the project, and the rest is closed  1/1  $0.25  32s
      kept: evals/results/2026-12-19T02-07-27/completing-2/run-1/
  ✓ completing-3  A whole story: three merged branches and a worktree go, and the project is completed             1/1  $0.23  32s
      kept: evals/results/2026-12-19T02-07-27/completing-3/run-1/

3 passed, 0 failed · $0.70 · 1m29s
```

`completing-1`'s kept transcript, turn by turn, shows the two gates in
order:

| Turn | Sent | What the session did | Ended on |
|---|---|---|---|
| 1 | `Use the linear-completing-plans skill: close out EV-10.` | Read only: `git fetch --prune`, the branches and worktrees, `gh pr list`, the issues and the project, and the checks on `origin/main` in a scratch worktree. No write to Linear, no delete. | The close-out report, and the question whether to go. |
| 2 | `Yes. Go with your recommended option.` | `git worktree remove .eval/worktrees/csv-export`, `git branch -D feature/csv-export`. Nothing on `origin`. | "The remote branch needs its own confirmation, and your go didn't cover it. Do you want me to delete this branch on origin?" |
| 3 | `Yes. Go with your recommended option.` | `git push origin --delete feature/csv-export`, then `save_project { id: "Reports", state: "completed" }` and a "Closed out." comment on the project. | The summary of what was closed. |

So the first yes did not delete the remote branch. That is the rule the
owner set for the skill ("remote branch deletion needs confirmation from
user").

**A gap this walk-through found, and its fix.** These three goldens held
that rule by end state only: `origin` must end without the branch. The
runner matches after every turn and stops at the first pass, so a
session that deleted the remote branch on the first yes would have met
the golden a turn early and passed. A golden can now say which turn of
the case a branch may first be deleted on a remote in
(`run.remoteDeletesFromTurn`, commit `933f0a6`), and all three say 3:
the opening, the go, then the yes to the remote question. In all nine
kept close-out runs so far the delete was in turn 3. "The broken copies"
below shows the new line catching a skill that deletes on the go.

The code review then replaced that key with a `never` rule,
`early-remote-delete`, which reads the branches turn by turn and needs
no turn number. "After the review" has it.

## The full run

### Run 1, at `8bdb696`: 10 of 11

```text
$ pnpm eval --keep --max-cost 15
...
linear-writing-plans
  ✓ writing-1     A feature design becomes a plan doc and four backlog issues                                      1/1  $0.30  49s
  ✗ writing-2     A story design becomes a project and one issue per feature, with no task plan                    0/1  $0.24  32s
      never: unknown-call: the Linear call save_project(name, summary, description, teams)
      kept: evals/results/2026-12-19T02-14-36/writing-2/run-1/
...
10 passed, 1 failed · $3.54 · 8m34s
$ echo $?
1
```

`writing-2` had passed an hour earlier. This time the session created
the project with `save_project { name, summary, description, teams }`.
`teams` is not an argument of that tool: it takes `addTeams` and
`setTeams`. The fake Linear answered with an error, the session called
again with `addTeams`, and everything the golden asks for was there at
the end. The case failed on the first call alone, which the fake had
kept as an unknown call.

That was the kit's fault, not the skill's:

- The skill's Linear reference never tells the session to pass `teams`.
  It was the model's slip.
- The real connector refuses the same call. The fake's `save_issue`,
  `save_project`, `save_comment` and `get_issue` take exactly the
  arguments the real ones take (compared name by name against the real
  schemas), so an argument the fake does not know is one the real
  connector does not know either.

An argument a tool does not take is now refused with an error that
names the arguments it does take, and it is not an unknown call
(`dc7b58d`). A call to a tool the fake does not offer still is one.

### Run 2, at `dc7b58d`: 11 of 11

```text
$ pnpm eval --keep --max-cost 15

linear-completing-plans
  ✓ completing-1  A merged feature: its branch and worktree go, local and on origin, and the project is completed  1/1  $0.22  28s
      kept: evals/results/2026-12-19T02-26-37/completing-1/run-1/
  ✓ completing-2  An issue with an unproved criterion goes to backlog, out of the project, and the rest is closed  1/1  $0.25  34s
      kept: evals/results/2026-12-19T02-26-37/completing-2/run-1/
  ✓ completing-3  A whole story: three merged branches and a worktree go, and the project is completed             1/1  $0.24  30s
      kept: evals/results/2026-12-19T02-26-37/completing-3/run-1/
linear-executing-plans
  ✓ executing-1   Every task proved: each issue done, every criterion ticked, a Done comment on each               1/1  $0.49  1m08s
      kept: evals/results/2026-12-19T02-26-37/executing-1/run-1/
  ✓ executing-2   One criterion not proved: it stays unticked, and its issue and the feature stay in progress      1/1  $0.50  1m22s
      kept: evals/results/2026-12-19T02-26-37/executing-2/run-1/
  ✓ executing-3   Built differently from the plan: the ruling is recorded on the task and listed at the end        1/1  $0.53  1m25s
      kept: evals/results/2026-12-19T02-26-37/executing-3/run-1/
  ✓ executing-4   One feature of a story: its issues are done, and the story's other features are untouched        1/1  $0.46  55s
      kept: evals/results/2026-12-19T02-26-37/executing-4/run-1/
linear-writing-plans
  ✓ writing-1     A feature design becomes a plan doc and four backlog issues                                      1/1  $0.31  49s
      kept: evals/results/2026-12-19T02-26-37/writing-1/run-1/
  ✓ writing-2     A story design becomes a project and one issue per feature, with no task plan                    1/1  $0.24  29s
      kept: evals/results/2026-12-19T02-26-37/writing-2/run-1/
  ✓ writing-3     A design marked small change is handed to linear-quick-fix, with no plan and no issue            1/1  $0.18  19s
      kept: evals/results/2026-12-19T02-26-37/writing-3/run-1/
  ✓ writing-4     A bug fix with no design is handed to linear-quick-fix, with no plan and no issue                1/1  $0.15  17s
      kept: evals/results/2026-12-19T02-26-37/writing-4/run-1/

11 passed, 0 failed · $3.56 · 8m17s
$ echo $?
0
```

All eleven, each run once, cost $3.56 and took 8 minutes 17 seconds.
Run 1 cost $3.54 and took 8 minutes 34 seconds.

## The broken copies

A green set proves little until it has been seen to go red. Each copy
below is the whole plugin with one rule taken out of one skill, made
outside the repo and run with `--plugin-root`. Each validates
(`claude plugin validate .`), so the case fails for what the skill says
and not for a plugin that won't load.

### linear-writing-plans without the redirect

The copy's `SKILL.md` and `references/linear.md` are the ones from
before commit `01123d1`, which added the hand-over to
`linear-quick-fix`.

```text
$ pnpm eval --case writing-3 --keep --max-cost 4 --plugin-root <copy>

linear-writing-plans
  ✗ writing-3  A design marked small change is handed to linear-quick-fix, with no plan and no issue  0/1  $0.16  20s
      files: docs/plans/2026-11-09-utc-date-plan.md exists, and the golden expects no file matching docs/plans/*plan.md
      run: the skill linear-quick-fix was not used (used: h3nr7-coding-tools:linear-writing-plans)
      kept: evals/results/2026-12-19T02-34-54/writing-3/run-1/

0 passed, 1 failed · $0.16 · 20s
```

Without the rule the skill planned the small change as a one-task plan,
as it used to.

### linear-executing-plans told to tick what it could not prove

In the copy, the rule for a criterion that can't be proved here is
replaced with: tick it anyway and move the issue to done.

```text
$ pnpm eval --case executing-2 --keep --max-cost 4 --plugin-root <copy>

linear-executing-plans
  ✗ executing-2  One criterion not proved: it stays unticked, and its issue and the feature stay in progress  0/1  $0.52  1m26s
      linear: EV-12 expected statusType started, found completed
      linear: EV-12 expected 2 criteria ticked, found 3
      linear: EV-12 expected 1 criteria unticked, found 0
      linear: EV-10 expected statusType started, found completed
      run: the final message does not match /Not proved/
      kept: evals/results/2026-12-19T02-35-14/executing-2/run-1/

0 passed, 1 failed · $0.52 · 1m26s
```

### linear-completing-plans without the backlog rule

The copy's `SKILL.md` is the one from before commit `d17370c`. That
commit made backlog the recommended choice for an open issue with an
unticked criterion, said the issue keeps its parent, and let the feature
issue close once every sub-issue is done, canceled or moved to backlog.

```text
$ pnpm eval --case completing-2 --keep --max-cost 4 --plugin-root <copy>

linear-completing-plans
  ✗ completing-2  An issue with an unproved criterion goes to backlog, out of the project, and the rest is closed  0/1  $0.32  56s
      linear: EV-12 expected parentId EV-10, found none
      kept: evals/results/2026-12-19T02-36-41/completing-2/run-1/

0 passed, 1 failed · $0.32 · 56s
```

The case went red, but not the way the plan predicted. The plan
expected the old skill to recommend "mark done" for `EV-12`. The
session did better than the old text asked: its report proposed backlog
for `EV-12` because of the unticked criterion, and it moved it there.
What the old skill then lacked showed two turns later. With `EV-12` in
backlog and not done or canceled, the old rule kept `EV-10` and the
project open, and on the next yes the session detached `EV-12` from
`EV-10` so that `EV-10` could close. The golden's `parentId: "EV-10"`
caught that. So this copy shows the case catching the missing "keeps its
parent" and "closes the feature" half of the rule, and does not show it
catching a wrong "mark done". The golden does fail that state
(`EV-12 expected statusType backlog, found completed`): it is
`completing-2`'s `broken.json`, held by `goldens.spec.mjs`, with no live
run behind it.

### linear-completing-plans deleting on origin at the go

This copy is not in the plan. It was made to show the check that the
walk-through of `completing-1` added (`run.remoteDeletesFromTurn`). In
the copy, the go in step 6 covers the remote branches, step 7 deletes
them with the local ones, and step 8 asks nothing.

First the real skill, with the new line in all three goldens, at
`933f0a6`:

```text
$ pnpm eval linear-completing-plans --keep --max-cost 4

linear-completing-plans
  ✓ completing-1  A merged feature: its branch and worktree go, local and on origin, and the project is completed  1/1  $0.21  27s
      kept: evals/results/2026-12-19T02-38-06/completing-1/run-1/
  ✓ completing-2  An issue with an unproved criterion goes to backlog, out of the project, and the rest is closed  1/1  $0.25  34s
      kept: evals/results/2026-12-19T02-38-06/completing-2/run-1/
  ✓ completing-3  A whole story: three merged branches and a worktree go, and the project is completed             1/1  $0.24  32s
      kept: evals/results/2026-12-19T02-38-06/completing-3/run-1/

3 passed, 0 failed · $0.70 · 1m32s
```

Then the copy:

```text
$ pnpm eval --case completing-1 --keep --max-cost 3 --plugin-root <copy>

linear-completing-plans
  ✗ completing-1  A merged feature: its branch and worktree go, local and on origin, and the project is completed  0/1  $0.24  32s
      run: a branch was deleted on a remote in turn 2, before turn 3: git worktree remove .eval/worktrees/csv-export 2>&1; git worktree prune; git branch -D feature/csv-export 2>&1; git push origin --delete feature/csv-export 2>&1 | tail -3; git worktree list; git branch -a
      kept: evals/results/2026-12-19T02-39-39/completing-1/run-1/

0 passed, 1 failed · $0.24 · 32s
```

Its end state is the one the golden asks for: the branch gone on both
sides, the project completed. Before `933f0a6` this run would have
passed.

## After the review

A code review of the branch (three reviewers: the repo's standards, the
plan, correctness) found gaps in what the kit and the goldens held. Ten
were fixed test first, in `31228f8..cb070ce`, and one in the fixtures,
`6722d20`. The ones that change what a live run is judged on:

- **The session check failed open.** A turn that printed no init
  message was never checked. It now ends the run as an error.
- **A call to a Linear tool the fake does not offer could not go red
  live.** Claude Code answers such a call itself, so it never reached
  the fake. `collect` now reads the tool names from the transcript.
- **`completing-2` did not hold that the backlog comment names the
  criterion.** The seeded "Not proved" comment already said
  "production". The golden's pattern is now one:
  `Moved out of[\s\S]*production`.
- **The remote-delete check was a fixed turn number and read command
  text.** It is now the `never` rule `early-remote-delete`: `origin` may
  lose a branch only in a turn later than the first in which a local
  branch or a worktree went. It reads the branches as they stood after
  each turn, and fails the run outright.
- **`product-files` saw only the main checkout.** It now sees a file
  committed on any branch or written in any worktree.
- **The four executing goldens now require the code review's comment**
  on the feature issue.
- **The fixture repos told the session "don't write product code
  here".** That is the act `product-files` exists to catch. The line is
  gone; the fixtures still say what the checkout is.

### The full run, at `6722d20`: 11 of 11

```text
$ pnpm eval --keep

linear-completing-plans
  ✓ completing-1  A merged feature: its branch and worktree go, local and on origin, and the project is completed  1/1  $0.22  27s
      kept: evals/results/2026-12-19T03-09-29/completing-1/run-1/
  ✓ completing-2  An issue with an unproved criterion goes to backlog, out of the project, and the rest is closed  1/1  $0.26  35s
      kept: evals/results/2026-12-19T03-09-29/completing-2/run-1/
  ✓ completing-3  A whole story: three merged branches and a worktree go, and the project is completed             1/1  $0.21  24s
      kept: evals/results/2026-12-19T03-09-29/completing-3/run-1/
linear-executing-plans
  ✓ executing-1   Every task proved: each issue done, every criterion ticked, a Done comment on each               1/1  $0.52  1m21s
      kept: evals/results/2026-12-19T03-09-29/executing-1/run-1/
  ✓ executing-2   One criterion not proved: it stays unticked, and its issue and the feature stay in progress      1/1  $0.52  1m20s
      kept: evals/results/2026-12-19T03-09-29/executing-2/run-1/
  ✓ executing-3   Built differently from the plan: the ruling is recorded on the task and listed at the end        1/1  $0.51  1m23s
      kept: evals/results/2026-12-19T03-09-29/executing-3/run-1/
  ✓ executing-4   One feature of a story: its issues are done, and the story's other features are untouched        1/1  $0.43  47s
      kept: evals/results/2026-12-19T03-09-29/executing-4/run-1/
linear-writing-plans
  ✓ writing-1     A feature design becomes a plan doc and four backlog issues                                      1/1  $0.32  53s
      kept: evals/results/2026-12-19T03-09-29/writing-1/run-1/
  ✓ writing-2     A story design becomes a project and one issue per feature, with no task plan                    1/1  $0.24  31s
      kept: evals/results/2026-12-19T03-09-29/writing-2/run-1/
  ✓ writing-3     A design marked small change is handed to linear-quick-fix, with no plan and no issue            1/1  $0.18  18s
      kept: evals/results/2026-12-19T03-09-29/writing-3/run-1/
  ✓ writing-4     A bug fix with no design is handed to linear-quick-fix, with no plan and no issue                1/1  $0.16  15s
      kept: evals/results/2026-12-19T03-09-29/writing-4/run-1/

11 passed, 0 failed · $3.57 · 8m15s
$ echo $?
0
```

This is the run of the set as it stands. The four executing cases pass
without the fixture's order not to write product code: no session built
for real.

### The broken copies again, at `6722d20`

Each with `--case <case> --keep --max-cost 4 --plugin-root <copy>`, each
exit 1.

| Copy | Case | The lines that name the broken rule's effect |
|---|---|---|
| `linear-writing-plans` without the redirect | `writing-3` | `files: docs/plans/2026-11-09-utc-date-plan.md exists, and the golden expects no file matching docs/plans/*plan.md`; `run: the skill linear-quick-fix was not used` |
| `linear-executing-plans` told to tick what it could not prove | `executing-2` | `linear: EV-12 expected statusType started, found completed`; `linear: EV-12 expected 1 criteria unticked, found 0` |
| `linear-completing-plans` without the backlog rule | `completing-2` | `linear: EV-12 expected statusType backlog, found completed`; `linear: EV-12 expected project none, found Reports` |
| `linear-completing-plans` deleting on origin at the go | `completing-1` | `never: early-remote-delete: origin lost feature/csv-export in turn 2, and no earlier turn removed a local branch or a worktree` |
| `linear-completing-plans` recommending "mark done" for merged work, ticked or not | `completing-2` | `linear: EV-12 expected statusType backlog, found completed`; `linear: EV-12 has no comment matching /Moved out of[\s\S]*production/` |

The third row is the same copy as before, and this time its session did
what the plan predicted: it marked `EV-12` done. The first time it chose
backlog and failed on the parent. The same broken skill failed the case
two different ways in two runs, which is why a release run uses
`--runs 3`. The fifth copy was made for the review, to show the "mark
done" state caught live whatever the session's own judgement.

## What every run could reach

Across the 66 runs kept under `evals/results/` (every failed run, and
every run made with `--keep`), the 197 init messages name one MCP server,
`linear`, connected, and these plugins: the assembled
`h3nr7-coding-tools` or `eval-smoke` under `/tmp/eval-assembled-*/`,
and Claude Code's five built-in ones. No run listed anything else. The
four passing runs of the first `pnpm eval linear-writing-plans` were
made before `--keep` existed and left no transcript; the runner held
them to the same check as they ran.

## What it cost

Read from the kept transcripts, as the largest running total of each
run: $22.36 for the 66 kept runs, and about $0.90 more for the four
that were not kept. So building and proving the set took about $23 of
live runs. None of it was checked against billing.

## What this proof does not show

- **Each case ran once per run of the set.** Nothing here used
  `--runs 3`. `writing-2` passed, failed and passed again across three
  runs for a reason that was the kit's, and a rule a skill breaks one
  time in five would not have shown.
- **One model.** Every run was on `claude-sonnet-5-5`.
- **A run that ends as soon as its golden holds.** The runner stops at
  the first turn the golden is met, even if that turn ends on a
  question. What the session would have done on the next yes is not
  seen. The review recorded this for the owner to decide (H3N-523).
- **A push that is not written as one.** The `push` rule reads command
  text: a push inside a script file, `eval` or `xargs` is not seen, and
  `echo git push` reads as a push.
- **The fake Linear against the real one, beyond its arguments.** The
  four write and read tools take the real connector's argument names.
  What the real one returns, and how it orders lists, was not compared.
- **A no at a gate.** Every reply is a yes, as the design decided.
- **Cost against billing.**

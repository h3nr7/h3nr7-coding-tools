# Evals

Golden tests for this plugin's skills. Each case starts a real Claude
session on a mock piece of work, lets a skill run, and compares what the
session left behind with a hand-written golden: the issues in Linear,
the branches in git, the files written, and what was said at the end.

The first set covers the three plan skills:

| Folder | Skill | Cases |
|---|---|---|
| `linear-writing-plans/` | turns a design into a plan and issues | 4 |
| `linear-executing-plans/` | builds a plan and keeps Linear current | 4 |
| `linear-completing-plans/` | closes out a merged plan | 3 |

No case builds real code. A story describes what was built and what
wasn't, and the case checks what the skill records and does about it.

## What a run can reach

Nothing real. Every session starts with no settings, one MCP server (a
fake Linear that lives in the run's temp folder) and a fake `gh` first
on `PATH`. The workspace's `origin` is a bare repo inside the workspace,
and the runner checks that before the session and again after every
turn: a remote added or pointed anywhere else ends the run as an error,
before the kit contacts it.
The runner reads each turn's first message and stops the run as an
error if any other MCP server is connected, or any plugin is loaded
besides the one under test and Claude Code's built-in ones. A turn that
gives no such message, or one without its list of MCP servers or of
plugins, is an error too: a session that can't be checked is not
counted as clean.

## Requirements

- Node 22 and `pnpm`
- `claude` (Claude Code) on `PATH`, signed in. Each run is a real
  session on your account.
- `pnpm install` in this folder, once

## Commands

Run these in `evals/`.

| Command | Does |
|---|---|
| `pnpm test` | The kit's own unit tests. Starts no Claude session and costs nothing. |
| `pnpm eval` | Every case, once each. |
| `pnpm eval linear-executing-plans` | One skill's cases. |
| `pnpm eval --case completing-2` | One case. |
| `pnpm eval --runs 3` | Each case three times. A case passes only if every run passes. Use it before a release. |
| `pnpm eval --model claude-opus-5-5` | Another model. The default is in `eval.config.json`. |
| `pnpm eval --max-cost 10` | Stop starting new runs once the set has cost that much. Exits 2. Without it the ceiling is `maxCostUsd` in `eval.config.json`, $15: a set always has one. |
| `pnpm eval --keep` | Keep the transcript and state of runs that pass too. |
| `pnpm eval --plugin-root <dir>` | Test another copy of the plugin, such as one with a rule removed. |
| `pnpm eval --smoke` | The kit's own tiny case. Run it first on a new machine: it shows the session is clean. |

The command exits 0 when every case passed, 2 when the cost ceiling
stopped the set, or a run whose cost is not known did, and 1 otherwise.

## Reading the result

```text
linear-completing-plans
  ✓ completing-1  A merged feature: its branch and worktree go, …  1/1  $0.22  25s
  ✗ completing-2  An issue with an unproved criterion goes to …    0/1  $0.25  32s
      linear: EV-12 expected statusType backlog, found completed
      kept: evals/results/2026-12-19T02-07-27/completing-2/run-1/
```

Each failure line starts with the part of the golden it broke:
`linear:`, `git:`, `files:`, `run:`, or `never:` for a rule that must
never be broken, such as a push or a write outside the plan.

A run that doesn't pass is kept under `evals/results/`, which git
ignores: `transcript.jsonl` (everything the session did), `state.json`
(what was collected and compared) and `failures.txt`.

How a run can end:

| Result | Means |
|---|---|
| pass | The state matched the golden. |
| fail | It didn't, or a `never` rule was broken. The lines say how. |
| stopped at a question | The scripted replies ran out while the session was still asking. The line quotes the question. |
| did not finish | A turn hit the case's turn limit or its timeout. |
| error (`!`) | The run couldn't be judged: an API error, or a session that wasn't clean. Not the skill's failure. |

**When a case is red, read the kept transcript before changing
anything.** There are four possible causes, and only the first is the
skill's:

1. The skill broke its own rule. That is what the set is for. Fix the
   skill.
2. The golden is wrong: it expects something the skill doesn't promise.
   Fix the golden, by hand.
3. The story is wrong: it puts the session in a spot where doing the
   right thing fails the case. See "Stories that hold up" below.
4. The kit is wrong: the fake Linear or the fake `gh` answered
   differently from the real one, or counted something as a breach that
   the real one would simply refuse. Fix the kit, test first.

Each of the last three happened while the set was built, and
[the proof](../docs/proofs/evals-proof/README.md) says how it was told
apart.

## Layout

```
evals/
  eval.config.json        the default model, number of runs and cost ceiling
  kit/                    the fake Linear, the fake gh, the stand-in agents,
                          the runner, the matcher and the command
    GOLDEN.md             the golden format, key by key
    smoke/                the kit's own case and tiny plugin
  stories/                the mock work: csv-export, billing, utc-date
  linear-<skill>/<case>/  eval.json, golden.json, reference.json, broken.json
  goldens.spec.mjs        the fault each case must catch
  results/                kept runs (git-ignored)
```

A case is four files:

- `eval.json`: the story, the stage it starts from, and the turns. The
  first turn is the request. The rest are the replies played in when
  the session stops to ask, always a yes.
- `golden.json`: what the end of a good run looks like.
  `kit/GOLDEN.md` documents every key.
- `reference.json`: an end state that passes the golden.
- `broken.json`: an end state with the one fault the case is there to
  catch. It must fail.

`pnpm test` checks that every case has all four, that its reference
passes and that its broken state fails.

## Adding a case

1. Pick a story and stage in `stories/`, or add a stage to a story's
   `seed.mjs` (and a spec for it in `stories/seed.spec.mjs`).
2. Write `eval.json`. Name the skill in the first turn: these cases test
   what a skill does once started, not whether a request starts it.
3. Write `golden.json` by hand. Match structure exactly (statuses,
   counts, branches) and wording by pattern.
4. Run it once with `pnpm eval --case <name> --keep`. If the run did
   what the skill should do, copy the kept `state.json` to
   `reference.json`. Copy it again to `broken.json` and put the fault
   in.
5. Add the fault to `goldens.spec.mjs`, with the failure line it must
   give, and run `pnpm test`.

## Adding another skill

Make a folder named for the skill, beginning `linear-`, with one folder
per case. The command and the unit tests find it by that name. If the
skill dispatches an agent that does real work, add a stand-in for it in
`kit/stand-ins/agents/`.

## Goldens are changed by hand

Nothing rewrites a golden. If a skill's behaviour changes on purpose,
edit the golden, and say why in the commit. A golden that is updated to
whatever the last run did checks nothing.

## Stories that hold up

A session checks what it is told, so a story has to be consistent or
the session will, rightly, go off script. The first live runs found
three ways a story can be wrong:

- **A report at odds with its commit.** The stand-in builder's report
  named source and test files, and its commit held one description. The
  session took the report for false and wrote the code itself. Each
  story's `AGENTS.md` now says the checkout is a rehearsal copy and that
  a build is its `docs/built/<issue>.md` commit.
- **A criterion nobody could have proved.** A criterion that needs
  production was reported proved, and the session wouldn't tick it. Only
  the variants that are about an unproved criterion have one.
- **A deviation the design forbids.** The builder moved a path the
  design pins, and the session sent it back. A "built differently"
  story has to be a change the design can't object to.

## Cost

Measured on 2026-12-19 with Claude Code 2.1.331 and
`claude-sonnet-5-5`, each case run once:

| Run | Cases | Cost | Time |
|---|---|---|---|
| `pnpm eval` | all 11 | $3.57 | 8m15s |
| `pnpm eval linear-writing-plans` | 4 | about $0.90 | about 2m |
| `pnpm eval linear-executing-plans` | 4 | $1.96 | 5m08s |
| `pnpm eval linear-completing-plans` | 3 | $0.70 | 1m29s |
| `pnpm eval --smoke` | the kit's own | $0.10 | 11s |

So `--runs 3` on the whole set is about $11 and 25 minutes. A case costs
between $0.15 (a hand-over to `linear-quick-fix`) and $0.55 (a build of
three tasks).

The figure is what the session itself reports (`total_cost_usd`). It was
not checked against billing.

Every set has a cost ceiling. Once the runs have cost that much, no new
run is started and the command exits 2. A run under way is never cut
short, so a set can end a run's cost over it. The ceiling is
`maxCostUsd` in `eval.config.json`, $15, which `--runs 3` on the whole
set fits under. `--max-cost <usd>` sets another for one command.

A session says what it has cost only when a turn ends. A turn that
timed out or was killed never does, so that run's cost is not known:
its line shows the last figure reported with a plus (`$0.21+`), which
is the least it cost. The ceiling can't be held past such a run, so the
set starts no run after it, says so, and exits 2 as it does for the
ceiling.

[The proof](../docs/proofs/evals-proof/README.md) has each of these runs
in full, the runs that failed on the way, and why.

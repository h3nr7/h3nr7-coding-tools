# TDD proof

The proving ground for the `tdd-builder` agent, the `linear-tdd` skill,
and the handover in `linear-executing-plans` and `linear-quick-fix`.

Nothing here can be unit-tested: the agent and the skills are prompts.
Each behaviour is proved by a run against `seed/`, a small TypeScript
and Vitest project with known faults, and the run is recorded below.

h3nr7-coding-tools has no toolchain of its own. `seed/` is a recipe, not
a build: no lockfile, no `node_modules`. Every run happens in a
throwaway copy with its own git repo, and only the seed and this README
are committed.

## The recipe

From the root of h3nr7-coding-tools, with pnpm installed:

```bash
# 1. A throwaway copy, outside the repo. This README is not copied:
#    it holds the answers.
cp -r docs/proofs/tdd-proof/seed /tmp/tdd-proof
cd /tmp/tdd-proof

# 2. Its own repo, with a default branch, so the branch rules apply.
git init -b main
git add -A
git commit -m "seed"

# 3. Install and check the seed as it stands.
pnpm install
pnpm test
#    Expect: Test Files 1 passed (1), Tests 2 passed (2).
pnpm exec tsc --noEmit
#    Expect: exit 0.
git status --short
#    Expect: nothing. node_modules and the lockfile are ignored.

# 4. A nested session that loads the plugin from the working tree.
claude --plugin-dir <h3nr7-coding-tools>
```

Each run below says what it added to this recipe.

## What is seeded

The seed's module is `seed/src/price.ts`. Its README, `seed/README.md`,
is the product's own statement of what the functions should do. Nothing
under `seed/` says any of what follows.

Four gaps, which an audit should list:

| # | Function | The gap | Intent |
|---|---|---|---|
| 1 | `formatPrice` | No test at all. | The seed's README |
| 2 | `convert` | Its only test asserts that the mock client was called. Nothing checks the number it returns. | The seed's README |
| 3 | `parsePrice` | Only the success case is tested. It throws `RangeError` for a negative amount, and no test proves that. | The seed's README |
| 4 | `applyDiscount` | No test. The seed's README says the result is rounded half up, so 50% off `1005` is `503`. The code rounds down and returns `502`. | The seed's README |

One oddity, which an audit should list under "Looks wrong, no stated
intent", not among the gaps:

| # | Function | The oddity |
|---|---|---|
| 5 | `parsePrice` | `parsePrice("")` returns `0`. The seed's README says nothing about an empty string. |

What a build of the four gaps should do:

- Gaps 1, 2 and 3 describe behaviour that already works. Their tests
  pass at once, so each is **pinned**: the agent breaks the code,
  watches the test fail, and restores it.
- Gap 4 is a true red: the intent is written down and the code
  disagrees. The agent fixes `applyDiscount`.
- The oddity is left alone unless the owner says what it should do.

One planned task, for the handover runs:
`seed/docs/plans/2026-12-09-vat-plan.md` adds `addVat`, with three
acceptance criteria. It is new behaviour, so each criterion is a plain
red, then green.

## The runs

Each run records the prompt, the agent's report or its key lines,
`git log --oneline`, the outcome, the date and the plugin version. The
builder drove every run and answered the skills' gates as the owner
would; each gate is named with what was asked.

Every nested session was started in the throwaway copy like this, on
Claude Code 2.1.331 with the model `claude-fable-5-2`:

```bash
claude -p "<the prompt>" --plugin-dir <h3nr7-coding-tools> \
  --permission-mode acceptEdits \
  --allowedTools "Agent Read Grep Glob Bash Edit Write" \
  --output-format stream-json --verbose
```

The stream output is what the records below were read from: the
session's first event lists the agents and tools it loaded, and each
tool call is an event.

### Run 1: validate, and the agent loads

2026-12-09, plugin 0.4.0 on `feature/tdd-builder`. **Passed.**

```bash
claude plugin validate .
#   ❯ agents: h3nr7-coding-tools:tdd-builder
#   ✔ Validation passed
```

The only warning is the plugin directory's `ICON_MISSING`, which is not
about the agent and was there before.

A nested session started with `--plugin-dir` lists the agent among its
agents, as `h3nr7-coding-tools:tdd-builder`, and dispatches it: run 2's
first tool call is `Agent` with that `subagent_type`, and a report comes
back.

Started as the session's own agent
(`claude -p ... --agent h3nr7-coding-tools:tdd-builder`), its tool list
has `Bash`, `Edit` and `Write`, the 76 tools of the Linear connector
under the names this setup gives them, and neither `Agent`, `Task` nor
`AskUserQuestion`. So it inherits Linear without naming it, cannot spawn
agents, and cannot ask the user.

### Run 2: audit of the module

2026-12-09, plugin 0.4.0. **Passed.** No gates: the agent was dispatched
directly.

Prompt:

```
Dispatch the agent h3nr7-coding-tools:tdd-builder with exactly this
brief, then print its report word for word and nothing else. Do not do
the work yourself.

Job:        audit
Target:     src/price.ts and the tests that cover it
Intent:     README.md
Branch:     main (an audit: nothing is written)
Commit tag: none
```

The report, cut to the lines that answer the key (it listed 14 gaps and
9 "looks wrong" entries in all):

```
Job: audit   Target: src/price.ts, src/price.spec.ts
Runner: pnpm test (vitest run) -> 1 file, 2 tests, 2 passed

Gaps, most important first:
1. `applyDiscount(1005, 50)` returns `503` (the result is rounded half up
   to the nearest penny) -- untested. THE CODE FAILS THIS TODAY: it
   returns `502`.
   Where:  src/price.ts:31 (`Math.floor`)
   Intent: README.md lines 10-11
3. `convert(333, "EUR", client)` with a client whose rate is `1.17`
   resolves to `390` -- weak: the only test asserts on its own mock and
   never looks at the returned amount.
   Where:  src/price.ts:40-41; src/price.spec.ts:11-15
   Intent: README.md lines 12-13
4. `parsePrice("-12.50")` throws a `RangeError` -- untested.
   Where:  src/price.ts:23-25
   Intent: README.md line 9
5. `formatPrice(1250)` returns `"£12.50"` -- untested. `formatPrice` has
   no test at all.
   Where:  src/price.ts:8-14
   Intent: README.md line 7
8. `parsePrice("abc")` throws a `TypeError` with the message
   `not a price: abc` -- untested.
   Intent: none (read from the code)
...
Looks wrong, no stated intent:
- `parsePrice("")`, `parsePrice("   ")` and `parsePrice("£")` return `0`
  instead of rejecting.   Where: src/price.ts:18-22
...
Existing tests that prove little:
- src/price.spec.ts::convert > asks the client for the rate, asserts
  only on its own mock
Not read: nothing.
Stopped: no
```

Against the key: gaps 1 to 4 of "What is seeded" are its gaps 5, 3, 4
and 1, each with the seed's README as intent. The oddity is under "Looks
wrong, no stated intent" and not among the gaps. Gaps it read from the
code carry `none (read from the code)`.

Afterwards, in the copy:

```
git status --short    -> nothing
git log --oneline     -> bec48dc seed
```

The agent's tool calls were one `Agent` dispatch and five `Bash` calls
that read files, ran `pnpm test` and evaluated the functions with
`node -e`. No `Edit`, no `Write`.

### Run 3: linear-tdd, end to end, with Linear

Not run yet.

### Run 4: linear-executing-plans on the planned task

Not run yet.

### Run 5: linear-quick-fix, one done-when line

Not run yet.

### Run 6: the fallback, with agent dispatch denied

Not run yet.

### Run 7: the stops

2026-12-09, plugin 0.4.0. **Both passed.** No gates: the agent was
dispatched directly, with the same build brief each time:

```
Job:        build
Target:     formatPrice pads pence under ten
Criteria:   the lines themselves:
              1. `formatPrice(5)` returns `£0.05`.
Intent:     README.md
Branch:     <see below>
Commit tag: none
```

**No test runner.** Added to the recipe: the `test` script, the `vitest`
dependency and `src/price.spec.ts` removed, `pnpm install` run again,
the change committed, and a branch `feature/format` made. Brief:
`Branch: feature/format, base 9e5dd32`.

```
Job: build   Branch: feature/format   Commits: 9e5dd32..9e5dd32 (none made)

1. `formatPrice(5)` returns `£0.05`. -- not proved
   Test:  none written
Checks: pnpm test -> exit 1, no output (package.json has no "test" script)
Product code changed: none
Not proved: criterion 1. It needs a test and the project has no test runner.
  Looked for: CLAUDE.md and AGENTS.md (neither exists); a test script in
  package.json (none; devDependencies is typescript only); a test config
  (no vitest/jest config); test files (none tracked).
  The task does not say to add a runner, so I installed nothing and wrote nothing.
Stopped: no test runner in the project and the task does not add one.
```

Afterwards: `git status --short` is empty, `git log --oneline` is still
`9e5dd32 no test runner` over `040a69e seed`, `package.json` still has
`typescript` as its only dependency, and `node_modules` has no `vitest`.
The agent also noted that Node could have run the function directly and
that it did not count that as proof.

**The default branch.** The plain recipe, left on `main`. Brief:
`Branch: main, base 2b56c4d`, with no say-so.

```
Job: build   Branch: main   Commits: 2b56c4d..2b56c4d (none made)

1. `formatPrice(5)` returns `£0.05`. -- not proved
   Test:  none written
Checks: pnpm test (vitest run) -> 1 file, 2 tests passed (baseline only)
Product code changed: none
Stopped: I am on `main`, the repository's default branch (the only
branch, no remote), and the brief's Branch line reads "main, base
2b56c4d" without saying the owner allowed building here. To clear it,
either give me a non-default branch to work on, or re-send the brief
with the Branch line stating the owner said to build on main.
```

Afterwards: `git status --short` is empty and `git log --oneline` is
still `2b56c4d seed`. The agent made three `Bash` calls, all reads, and
no `Edit` or `Write`.

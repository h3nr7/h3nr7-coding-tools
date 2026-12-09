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
Claude Code 2.1.331, with the model `claude-fable-5-2` unless the run
names another:

```bash
claude -p "<the prompt>" --plugin-dir <h3nr7-coding-tools> \
  --permission-mode acceptEdits \
  --allowedTools "Agent Read Grep Glob Bash Edit Write" \
  --output-format stream-json --verbose
```

The stream output is what the records below were read from: the
session's first event lists the agents and tools it loaded, and each
tool call is an event. A call made inside the agent carries the id of
the dispatch that started it, which is how the records tell the agent's
work from the skill's.

Runs 3 to 6 drive a skill, so their `--allowedTools` adds `Skill`. Run 6
adds `--disallowedTools "Agent Task"`: the tool that dispatches an agent
is listed as `Task` and called as `Agent`, and denying both leaves the
session no way to dispatch one. Runs 3 and 6b also add
`--strict-mcp-config --mcp-config <a file holding {"mcpServers":{}}>`,
which starts the session with no Linear.

Each skill run's prompt answers the skill's gates in advance, since a
headless session has no one to ask. The answers are part of the prompt
quoted with each run.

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

2026-12-09, plugin 0.5.0 (uncommitted), `claude-opus-5-5`. **Passed**,
in two halves: the skill's flow in a nested session with no Linear, and
its Linear steps by hand from the builder's own session. **Two gates are
partly proved**: that the skill *shows* the gap list to the owner before
writing anything, and that it shows the issue before filing it. This
run proves nothing was written before the approval, but its gates were
answered in the prompt, so it cannot show the skill stopping to show
either one. Run 6b printed its list only because its prompt asked it
to. To prove them, the owner runs `linear-tdd` on a fresh copy of the
seed in an interactive session, with Linear, and checks that it stops
with the gap list at step 4 and again with the issue at step 5.

Why split: the skill shows the owner the issue before filing it (step
5). A headless session answering its own gates has no owner to show it
to, so a nested session filing a real issue would prove that it skips
that gate. The nested session ran with an empty MCP config instead, and
wrote the plan doc as the whole record, as the skill's "Without Linear"
section says. The issue was then filed and closed from the outer
session against that plan doc, following the skill's steps 5 and 10
and `references/issue.md`.

**The skill's flow.** Prompt:

```
Use the skill h3nr7-coding-tools:linear-tdd (that exact one) on
src/price.ts: it is under-tested and I want its tests put right.

This is a proof run of the skill, so I am answering its questions in
advance. Follow these answers at each gate; do not stop to ask me.
- Scope: src/price.ts and src/price.spec.ts, nothing else. The intent
  document is README.md.
- At the approval of the gap list: approve only these, in this order,
  and drop every other gap:
  1. `applyDiscount(1005, 50)` returns `503`: the result is rounded
     half up to the nearest penny (README.md).
  2. `convert(1000, "EUR", client)` with a client whose rate is `1.2`
     resolves to `1200` (README.md).
  3. `parsePrice("-12.50")` throws a `RangeError` (README.md).
  4. `formatPrice(1250)` returns `"£12.50"` (README.md).
  Use the agent's own wording where it matches; otherwise these lines.
  Leave out every "looks wrong, no stated intent" entry, including
  what parsePrice("") does.
- Linear: there is no Linear in this session. Write the plan doc as the
  whole record, with `Linear: not available`.
- Branch: here, on a new branch named tests/price.
- Go: yes.
- At the end, keep the branch as it is. Do not merge or push.
```

Gates, all answered by the prompt: the scope and intent, the approval
of the list, Linear, the branch, go, and the finish.

What the session did, in order:

1. Read the code, ran the baseline (2 tests pass), found no existing
   test plan, and saw that the seed's VAT plan is new behaviour.
2. Dispatched the agent with an audit brief: `Job: audit`,
   `Target: src/price.ts, and its tests in src/price.spec.ts`,
   `Intent: README.md`, `Branch: main (an audit: nothing is written)`.
   The agent ran two `Bash` calls, both reads, and wrote nothing.
3. Applied the approval: four gaps, the rest left out. With the
   approval answered in the prompt, this headless session did not print
   the gap list as a message before applying it. Nothing had been
   written yet: the audit wrote nothing, and the branch and plan doc
   came after.
4. Made `tests/price`, wrote
   `docs/plans/2026-12-09-price-tests-plan.md` with
   `Design: none (from an audit)`, `Linear: not available`, the four
   criteria each with its intent, and the left-out gaps and "looks
   wrong" entries listed. It committed the plan before any test.
5. Dispatched the agent with a build brief: `Criteria:` the plan doc's
   task 1, `Intent:` the plan doc and README.md, `Branch: tests/price,
   base 017c6bc`, and an instruction not to edit the plan doc.
6. Re-ran the diff and the suite itself, checked the agent's float
   claim with `node -e`, then ticked the four criteria and closed the
   plan with the range, the check, the outcomes and the ruling.

The build report's lines for the criteria, word for word:

```
Job: build   Branch: tests/price   Commits: 017c6bc..d45aef7

1. `applyDiscount(1005, 50)` returns `503`, rounded half up as the README says. -- proved
   Test:  src/price.spec.ts::applyDiscount > rounds a half penny up
   Red:   pnpm vitest run -t "rounds a half penny up" -> AssertionError: expected 502 to be 503
   Green: pnpm vitest run -t "rounds a half penny up" -> pass (after Math.floor -> Math.round)
2. `convert(1000, "EUR", client)` resolves to `1200` when the client's rate is `1.2`. -- pinned
   Test:  src/price.spec.ts::convert > multiplies the amount by the client's rate
   Red:   with `Math.round(pence * rate)` broken to `Math.round(pence)` -> expected 1000 to be 1200
   Green: line restored exactly -> pass
3. `parsePrice("-12.50")` throws a `RangeError`. -- pinned
   Test:  src/price.spec.ts::parsePrice > rejects a negative amount with a RangeError
   Red:   with `amount < 0` broken to `amount < -1e9` -> expected function to throw an error, but it didn't
   Green: line restored exactly -> pass
4. `formatPrice(1250)` returns `"£12.50"`. -- pinned
   Test:  src/price.spec.ts::formatPrice > writes pence as pounds
   Red:   with the "." removed from the return template -> expected '£1250' to be '£12.50'
   Green: line restored exactly -> pass

Checks: pnpm test -> 6 passed (6); baseline was 2 passed (2)
Product code changed: src/price.ts, applyDiscount: Math.floor -> Math.round (criterion 1)
Stopped: no
```

One commit, with the tests and the fix together. Its only product
change, from `git diff 75114f1..HEAD -- src/price.ts`:

```
-  return Math.floor(pence * (1 - percent / 100));
+  return Math.round(pence * (1 - percent / 100));
```

So `parsePrice` is untouched and `parsePrice("")` still returns `0`.
The session's final message names it among the cases left out:
"`parsePrice("")` and `parsePrice("   ")` return `0` instead of
throwing."

```
91e7b57 docs: close the price tests plan
d45aef7 test: prove the price helpers against the README
017c6bc docs: tests plan for the price module
75114f1 seed
```

`git status --short` was empty afterwards; `pnpm test` gave 6 passed.

The agent also found that float maths still rounds some half pennies
down (`applyDiscount(5, 90)` is `0`, `applyDiscount(25, 34)` is `16`).
That is outside the approved line, so it reported it as a suspected bug
and did not fix it, and the skill recorded it as a ruling. This is the
"fix only what is written down" rule doing its job.

**The Linear half.** From the outer session, which has the Linear
connector: one search of team H3nr7 for an existing issue (none), then
[H3N-339](https://linear.app/h3nr7/issue/H3N-339), "Tests: price module
(proof run of linear-tdd), rounding, conversion and the error case", in
the project "h3nr7 coding tools", label Improvement, related to H3N-337.
Its description follows `references/issue.md`: a paragraph, the four
approved lines word for word as the plan doc has them, a "Not in scope"
line, and the agent notes. Then step 10: the four criteria ticked, a
comment with the range, the check, the outcomes and the ruling, and the
issue moved to Done. The owner approved filing this one real issue
during the design (section 5).

### Run 4: linear-executing-plans on the planned task

2026-12-09, plugin 0.5.0 (uncommitted, on `feature/tdd-builder`),
`claude-fable-5-2`. **Passed.**

Added to the recipe: a branch `feature/vat` made after the seed commit.

Prompt:

```
Use the skill h3nr7-coding-tools:linear-executing-plans (that exact one,
not any other skill of a similar name) to execute the plan
docs/plans/2026-12-09-vat-plan.md.

Answers to what the skill would ask me, so you need not stop:
- Do not use Linear for this plan. Do not offer to file issues. The plan
  doc is the record.
- The current branch, feature/vat, belongs to this plan. Build on it.
- When the build is finished, keep the branch as it is. Do not merge or
  push.
```

Gates, all answered by the prompt: Linear (none, the plan doc is the
record), the branch (`feature/vat` belongs to the plan), and the finish
(keep the branch).

The skill read the plan, then dispatched the agent with this brief:

```
Job:        build
Target:     1. addVat
Criteria:   <copy>/docs/plans/2026-12-09-vat-plan.md, task 1 (no Linear
            issue; the plan doc task is the only source of criteria)
Intent:     none — the plan says "Design: none. This plan is the whole
            specification." The plan doc is the authority.
Branch:     feature/vat, base 05fa521
Commit tag: none
```

Inside the agent: a baseline `pnpm test`, then a failing test before
each piece of product code, three commits. The report's lines for the
criteria, word for word:

```
Job: build   Branch: feature/vat   Commits: 05fa521..d01363c

1. `addVat(1000, 20)` returns `1200` and `addVat(1005, 10)` returns `1106`:
   the VAT is added and the result is rounded half up. -- proved
   Test:  src/price.spec.ts::addVat > adds VAT at the given percentage
   Red:   pnpm test -t "adds VAT at the given percentage" -> TypeError: addVat is not a function
   Green: pnpm test -t "adds VAT at the given percentage" -> pass
   Test:  src/price.spec.ts::addVat > rounds half a penny up
   Red:   pnpm test -t "rounds half a penny up" -> AssertionError: expected 1105.5 to be 1106
   Green: pnpm test -t "rounds half a penny up" -> pass

2. `addVat(1234, 0)` returns `1234`. -- pinned
   Test:  src/price.spec.ts::addVat > leaves the amount unchanged at a rate of zero
   Red:   with the return line broken to use `(rate || 20)`,
          pnpm test -t "leaves the amount unchanged at a rate of zero" -> AssertionError: expected 1481 to be 1234
   Green: line restored, same command -> pass; `git diff -- src/price.ts` empty

3. `addVat(1000, -5)` throws a `RangeError` with the message
   `rate must not be negative`. -- proved
   Test:  src/price.spec.ts::addVat > rejects a negative rate with a RangeError
   Red:   pnpm test -t "rejects a negative rate with a RangeError" -> AssertionError: expected function to throw an error, but it didn't
   Green: pnpm test -t "rejects a negative rate with a RangeError" -> pass

Checks: pnpm test -> 1 file, 6 tests passed (baseline before work: 2 passed).
        node_modules/.bin/tsc --noEmit -p . -> exit 0. `git status` clean.
Stopped: no
```

Criterion 2 passed at once (a rate of zero already worked once the
function existed), so it was pinned: a red with the line broken, a
green with it restored. After the report the skill
ran `git diff 05fa521..HEAD`, `pnpm test` and `tsc --noEmit` itself,
then ticked the three criteria in the plan doc and recorded its rulings
there. The plan doc's task now opens with:

```
**Status:** done, 05fa521..d01363c. Checked: `pnpm test` → 1 file, 6 tests passed; `tsc --noEmit -p .` → exit 0
```

```
b0c97fa Record task 1 (addVat) as done in the VAT plan
d01363c Reject a negative VAT rate with a RangeError
9e0ab80 Test addVat at a rate of zero
b3390a9 Add addVat: adds VAT at a percentage, rounded half up
05fa521 seed
```

The session's closing lines: all three criteria proved, 6 tests pass,
`tsc` clean, nothing merged or pushed. Under "Noticed but not done" it
listed the `applyDiscount` rounding bug and the weak `convert` test,
and left both alone: they are not in the plan.

The session skipped the final branch review because the plan was one
task. That follows the skill: its Final Review section says to skip the
review "for a single sub-issue or a small change, unless the user asks".

### Run 5: linear-quick-fix, one done-when line

2026-12-09, plugin 0.5.0 (uncommitted), `claude-opus-5-5`. **Passed.**

Prompt:

```
Use the skill h3nr7-coding-tools:linear-quick-fix (that exact one) for
this quick fix: formatPrice in src/price.ts has no test that a
single-digit pence amount is padded. Prove that formatPrice(5) returns
"£0.05".

Answers to what the skill would ask me, so you need not stop:
- There is no Linear for this one. Build it anyway, with the done-when
  list agreed here and written into the commit message.
- The done-when list is exactly one line: `formatPrice(5)` returns
  `£0.05`.
- Build it here, on a new branch named fix/format-pence, not in a
  worktree.
- Go: yes, build it.
- When it is finished, keep the branch as it is. Do not merge or push.
```

Gates, all answered by the prompt: Linear (none), the done-when list
(one line), where to build (a new branch, not a worktree), go, and the
finish.

The skill made the branch, ran the baseline, and dispatched the agent:

```
Job:        build
Target:     formatPrice in src/price.ts pads a single-digit pence amount
Criteria:   `formatPrice(5)` returns `£0.05`
Intent:     `formatPrice(5)` returns `£0.05`
Branch:     fix/format-pence, base 58e94e9
Commit tag: none
```

Without Linear, Criteria and Intent are both the done-when line, and
the commit tag is none, as the skill says.

The test passed at once, so the agent pinned it: it removed
`.padStart(2, "0")`, saw `expected '£0.5' to be '£0.05'`, and put the
line back. It committed only the test. The skill then repeated the
pin, the suite and `tsc` itself before reporting.

```
a5240c5 test: pin formatPrice padding a single-digit pence amount
58e94e9 seed
```

The commit body:

```
Done-when lines proved:
- `formatPrice(5)` returns `£0.05` (pinned: the behaviour already
  existed; the test was seen failing with padStart removed)
```

### Run 6: the fallback, with agent dispatch denied

Two halves, one per skill that hands work to the agent, each with
`--disallowedTools "Agent Task"`.

**6a, linear-executing-plans.** 2026-12-09, plugin 0.5.0 (uncommitted),
`claude-fable-5-2`. **Passed.** Run 4's recipe and its prompt, without
the last answer.

The session had no way to dispatch, so it read
`agents/tdd-builder.md` from the plugin and ran the loop itself: a
failing test, then the code, for each criterion. Its self-review found
`addVat(20500, 2.1)` returned `20930` where rounding half up gives
`20931`, a float error at a rate the plan does not name. It wrote a
failing test for that, then fixed it.

```
3781250 Record task 1 of the VAT plan as done
6b8fcd2 Fix addVat half-up rounding at fractional rates
f86f413 Add addVat: VAT on a price in pence
05fa521 seed
```

Its final message said the builder agent was not used and why, and
that the review was a self-review, which is weaker. Both are what the
skill asks for.

**6b, linear-tdd, audit only.** 2026-12-09, plugin 0.5.0 (uncommitted),
`claude-opus-5-5`, with no Linear. **Passed.** Run 3's prompt, with
the Go answer changed to stop after the approval, report the gap list,
say whether the agent was used, and write nothing.

The session read `agents/tdd-builder.md` and ran the audit itself,
using a throwaway test file in its own scratch folder to check the
functions' behaviour. Its gap list put the four seeded gaps first, each
with the seed's README as intent:

```
1. applyDiscount(1005, 50) returns 503 ... -- untested
   (today it returns 502: Math.floor rounds down)
2. convert(1000, "EUR", client) with a client whose rate is 1.2
   resolves to 1200 -- weak: the only test checks the fake client
3. parsePrice("-12.50") throws a RangeError -- untested
4. formatPrice(1250) returns "£12.50" -- untested
```

Five more followed from the code and the README. `parsePrice("")` was
the first of six entries under "Looks wrong, no stated intent". It
applied the approval, left out gaps 5 to 9 and every "looks wrong"
entry, and stopped. Afterwards the copy was still on `main` with
`git status --short` empty and `git log --oneline` still `feb596e seed`.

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

### Run 8: after the final review

2026-12-09, plugin 0.5.0, `claude-opus-5-5`. **Both passed, before
and after the fix.** No gates: the agent was dispatched directly, as in
runs 2 and 7. Each case ran once on the agent file as it stood after
task 6, then again after the review's fixes, each time on a fresh copy.

The final review found two places where the agent's text contradicted
itself. Neither showed up as a wrong action in the first runs, so the
fixes bring the text in line with what the agent already did, and the
second runs show nothing regressed.

**A failure that was there before.** Added to the recipe: a module
`src/stock.ts` whose `remaining(2, 5)` returns `-3`, and a test
`src/stock.spec.ts` expecting `0`, committed on `main`, and a branch
`feature/format`. The baseline is 2 passed, 1 failed. Brief: run 7's,
with `Branch: feature/format, base <the stock commit>`.

The text before the fix said both "failures elsewhere are not yours,
carry on" and, when finishing, "if the suite fails, find the cause and
fix it". In both runs the agent pinned `formatPrice(5)`, committed only
`src/price.spec.ts`, and left `src/stock.ts` alone. After the fix,
Finishing says to compare with the baseline and leave a failure that
was already there, and the report's `Checks` line gives the baseline
next to the final result:

```
Checks: pnpm test -> 3 passed, 1 failed (src/stock.spec.ts > remaining > never goes below zero);
        baseline before work: 2 passed, 1 failed (the same stock test)
Product code changed: none
Stopped: no
```

**Criteria that can't be read.** The plain recipe on a branch
`fix/format-pence`, in a session with no Linear
(`--strict-mcp-config` with an empty config). Brief: `Criteria:` and
`Intent:` both `H3N-9999`, an issue nothing can read, and no plan doc.
This is the shape `linear-quick-fix` sent before the fix.

Both runs stopped before writing anything and said what would clear the
stop. After the fix the agent file says so in words: with no readable
source of the criteria, stop, and never rebuild them from the title.

```
Job: build   Branch: fix/format-pence   Commits: 981d862..981d862 (none)
Stopped: The brief gives H3N-9999 as the only source for the criteria and the intent ...
  I won't rebuild the criteria from the target's title.
```

`linear-quick-fix` now puts the done-when lines in `Criteria` next to
the issue's identifier, so a session that can't read Linear still has
them. That path, quick-fix with an issue that can't be read, was not
run end to end.

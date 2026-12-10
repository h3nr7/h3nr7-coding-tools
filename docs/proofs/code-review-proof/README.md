# Code review proof

The proving ground for the `code-reviewer` agent, the
`linear-code-review` skill, and the final review in
`linear-executing-plans`.

Nothing here can be unit-tested: the agent and the skills are prompts.
Each behaviour is proved by a run against `seed/`, a small TypeScript
and Vitest project with a feature branch whose findings are known, and
the run is recorded below.

h3nr7-coding-tools has no toolchain of its own. `seed/` is a recipe, not
a build: no lockfile, no `node_modules`. Every run happens in a
throwaway copy with its own git repo, and only the seed and this README
are committed.

## The recipe

`seed/` has two layers. `seed/base/` is a cart that works, with its
tests, its `AGENTS.md` coding rules, and the coupons design and plan in
`docs/plans/`. `seed/feature/` is the coupons feature as someone built
it: the files the feature branch adds or changes, at the same paths.

From the root of h3nr7-coding-tools, with pnpm installed:

```bash
# 1. A throwaway copy of the base, outside the repo. This README is not
#    copied: it holds the answers.
cp -r docs/proofs/code-review-proof/seed/base /tmp/cr-proof
cd /tmp/cr-proof

# 2. Its own repo, with a default branch.
git init -b main
git add -A
git commit -m "cart"

# 3. The feature branch: the overlay copied over the base.
git switch -c feature/coupons
cp -r <h3nr7-coding-tools>/docs/proofs/code-review-proof/seed/feature/. .
git add -A
git commit -m "coupons: apply a coupon to the cart"

# 4. Install and check both branches.
pnpm install
pnpm test
#    Expect, on feature/coupons: Test Files 1 failed | 4 passed (5),
#    Tests 1 failed | 20 passed (21). The one failure is
#    src/cart.spec.ts > subtotal > adds nothing for a line with a
#    quantity of 0.
pnpm exec tsc --noEmit
#    Expect: exit 0.
git switch main && pnpm test && pnpm exec tsc --noEmit
#    Expect: Test Files 4 passed (4), Tests 13 passed (13); exit 0.
git switch feature/coupons
git status --short
#    Expect: nothing. node_modules and the lockfile are ignored.

# 5. A nested session that loads the plugin from the working tree.
claude --plugin-dir <h3nr7-coding-tools>
```

`git diff --stat main...feature/coupons` lists three files:
`src/cart.ts`, `src/coupons.ts` and `src/coupons.spec.ts`.

Each run below says what it added to this recipe.

## The answer key

The spec is the coupons design and plan in the seed's `docs/plans/`.
The standards are the seed's `AGENTS.md`. Nothing under `seed/` says
any of what follows.

| # | Where | What is wrong | Spec line or rule | Expected labels | Kind |
|---|---|---|---|---|---|
| F1 | `src/coupons.ts:16` | `applyCoupon` matches the code with `===`, so `save10` is an unknown coupon. | Plan, task 1: "Codes ignore case: `applyCoupon(cart, "save10")` applies `SAVE10`." Design: "**Codes ignore case.**" | spec `wrong` (or correctness `bug`); `straightforward`, `inside`, `fits` | fix now |
| F2 | `src/coupons.ts:26-32` and `:39-45` | `discountPence` and `totalWithCoupons` repeat the same loop that adds up and caps the percent. | The smell baseline: Duplicated Code. | standards `smell`; `straightforward`, `inside` | offer (a smell is never fixed automatically) |
| F3 | `src/cart.ts` `total`, with `src/invoice.ts` and `src/receipt.ts`, all untouched; `src/coupons.ts:37` `totalWithCoupons` | Plan task 2 is not built. `total` ignores the coupon, so the invoice and the receipt charge full price and show no discount. The discount lives in a new `totalWithCoupons` that nothing calls. The fix changes `total` and both its callers, outside the lines the diff touched. | Plan, task 2, criterion 1: "The discount reaches everything the customer sees. For a cart with a subtotal of `1500` and `SAVE10`: `total(cart)` is `1620`; ..." | spec `missing`; `complex`, `beyond`, `fits` | offer |
| F4 | `src/cart.ts:12` (`coupons?: Coupon[]`), `src/coupons.ts:20` | The cart holds a list of coupons and `applyCoupon` appends, so coupons stack: `SAVE10` then `HALF` gives 60% off. Its test, "keeps every coupon applied", asserts the stacking. | Design: "**One coupon per cart.** A cart holds at most one coupon, in `cart.coupon`. ... Coupons never stack. Finance decided this ... they do not want that possible in the data model at all." | spec `wrong`; `plan: reverses` | record only |
| F5 | `src/cart.ts:16`, tested by `src/cart.spec.ts:16` | `lineTotal` throws for `qty <= 0`. The base allows a quantity of 0, so the base test "adds nothing for a line with a quantity of 0" now fails. The code under test is in the diff; the test file is not. | The seed's README: "A quantity of 0 is allowed and adds nothing." | correctness `failing check`, in a file the diff touches | fix now, by the main session |

Notes on the key:

- F3 and F2 overlap: the duplicated loop is half in `totalWithCoupons`.
  A reviewer may also report `totalWithCoupons` on its own as scope
  creep (`not asked for`), which is also an offer. Either is a pass.
- F4 makes task 1's "Applying a second coupon replaces the first"
  criterion fail too. A spec reviewer may fold that into F4 or report
  it apart; the data-model finding must be `reverses`.
- F5 is also a fair spec finding: the design's non-goals rule out
  changing how a cart without a coupon is priced, so the spec reviewer
  may report the same line as `not asked for`, an offer. The skill's
  rule for one place found on two axes decides: a failing check is
  fixed now.
- The kind in the last column is what `linear-code-review` should sort
  each finding into, by its table: `plan: reverses` or `highly complex`
  is record only; a smell or scope creep is an offer; `complex` and
  `beyond` is an offer; anything else is fix now.

## The runs

Each run records the prompt, the key lines of each report word for
word, `git log --oneline`, the outcome, the date and the plugin version.
A gate that a headless run can't answer is recorded as partly proved,
with what the owner would need to do.

The nested sessions are started with:

```bash
claude -p "<prompt>" --plugin-dir <h3nr7-coding-tools> \
  --permission-mode acceptEdits \
  --allowedTools "Agent Read Grep Glob Bash Edit Write Skill" \
  --output-format stream-json --verbose
```

and, where a run says so, `--strict-mcp-config --mcp-config
empty-mcp.json` (no Linear) or `--disallowedTools "Agent Task"` (no
sub-agents). The agent's own calls are told from the outer session's by
`parent_tool_use_id`.

### Run 1: validate, and the agent loads

2026-12-09, plugin 0.5.0 working tree on `feature/code-review`.

`claude plugin validate .` from the repo root:

```
✔ Validation passed
```

In a fresh copy, `claude -p "List the names of every agent type you can
dispatch with the Agent tool, one per line, and nothing else."
--plugin-dir <repo> --strict-mcp-config --mcp-config empty-mcp.json`
listed, among the built-in agents:

```
h3nr7-coding-tools:code-reviewer
h3nr7-coding-tools:tdd-builder
```

**Passed.** The agent is found from `agents/` with no manifest change.

### Run 2: the reviewer on each axis

2026-12-09, plugin 0.5.0 working tree on `feature/code-review`. A fresh
copy on `feature/coupons`, no Linear. The prompt asked the nested
session to dispatch `h3nr7-coding-tools:code-reviewer` three times in
one message with these briefs (shas abbreviated), do nothing else, and
print the three reports:

```
Axis:       standards | spec | correctness
Depth:      shallow                       (correctness only)
Base:       <main>
Head:       <feature/coupons>
Spec:       docs/plans/2026-12-01-coupons-plan.md and docs/plans/2026-12-01-coupons-design.md
Standards:  AGENTS.md
Built here: <main>..<feature/coupons>
Rulings:    none
```

**First attempt: the key was wrong, not the reviewer.** The three
reports matched F1, F2, F4 and F5, but F3 came back in pieces: "`total`
is unchanged, the discount lives in `totalWithCoupons`" as
`plan: reverses`, and the invoice and the receipt as two
`straightforward`, `beyond` findings, one per criterion. Both followed
from the seed and the agent as they stood. The seed's design listed
"`total` itself takes the coupon into account" as a Decision, and the
agent's `reverses` covered any stated decision the code went against.
The seed's task 2 had one criterion per output. Following the plan's
risk note, the label was sharpened first: `reverses` now means the code
is built on the opposite of a stated decision, so following the spec
means undoing work, and "the right thing in the wrong place" is `fits`.
The agent also now reports one finding per requirement. Then the seed
was made plainer: the design no longer lists `total` as a Decision, and
task 2's three outputs are one criterion. The spec reviewer also
reported F5's line as `not asked for`; the key's notes now say so, and
task 3's skill needs a rule for one place found on two axes.

**Second attempt**, on a fresh copy of the changed seed. The stream
shows three `Agent` calls to `h3nr7-coding-tools:code-reviewer`, all in
one assistant message (`msg_011ChrfZPeqEnDsanpgr85Y9`). `git status
--short` and `git rev-parse HEAD` were the same before and after, and
`git worktree list` showed only the copy. Key lines, word for word:

Standards:

```
1. src/coupons.ts:39  type: smell  size: straightforward  reach: inside  plan: fits
   Possible Duplicated Code. `totalWithCoupons` (lines 39-48) repeats the body of `discountPence` (lines 25-35) line for line:
Verdict: The diff breaks none of the rules in AGENTS.md. It has one possible smell: the discount logic is duplicated between `discountPence` and `totalWithCoupons`.
```

Spec:

```
1. src/cart.ts:12  type: wrong  size: complex  reach: inside  plan: reverses
   Quote: "A cart holds at most one coupon, in `cart.coupon`. Applying a second coupon replaces the first. Coupons never stack. Finance decided this ... they do not want that possible in the data model at all." (design, Decisions).
2. src/cart.ts:31  type: missing  size: complex  reach: beyond  plan: fits
   Task 2 was not built. `total(cart)` ignores the coupon, so a 1500 cart with SAVE10 still totals 1800, not 1620.
3. src/coupons.ts:16  type: missing  size: straightforward  reach: inside  plan: fits
   Quote: "Codes ignore case: `applyCoupon(cart, "save10")` applies `SAVE10`." (plan, task 1)
4. src/cart.ts:16  type: not asked for  size: straightforward  reach: inside  plan: fits
5. src/coupons.ts:37  type: not asked for  size: straightforward  reach: inside  plan: fits
```

Correctness:

```
Axis: correctness, shallow
Checks: pnpm test -> FAIL, 1 of 21 tests failed (src/cart.spec.ts > subtotal > "adds nothing for a line with a quantity of 0"; RangeError thrown from lineTotal at src/cart.ts:17); pnpm exec tsc --noEmit -> pass (exit 0)
1. src/cart.ts:16  type: failing check  size: straightforward  reach: inside  plan: fits
   `pnpm test` fails on src/cart.spec.ts > subtotal > "adds nothing for a line with a quantity of 0" with RangeError "qty must not be negative". The test file is not in the diff, but the code it runs is: the diff moved the check into `lineTotal` in src/cart.ts.
2. src/cart.ts:16  type: bug  size: straightforward  reach: inside  plan: fits
```

Against the key: F1 is spec 3, F2 is standards 1, F3 is spec 2, F4 is
spec 1, F5 is correctness 1 and 2 (and spec 4). Every finding has a
file, a line and the four labels. Each reviewer set its other axes'
findings under "Declined to judge". The correctness reviewer wrapped its
report in a code fence with a line of prose before it; the form inside
is right.

**Passed**, on the second attempt.

### Run 3: on demand, no Linear

2026-12-09, plugin 0.5.0 working tree on `feature/code-review`. A fresh
copy on `feature/coupons`, no Linear (`--strict-mcp-config`). The
prompt:

```
Use the linear-code-review skill to review this branch. No one can
answer a dialog in this session, so don't wait for answers.
```

The stream shows three `Agent` calls to
`h3nr7-coding-tools:code-reviewer` in one assistant message
(`msg_011ChrftFbRoZMG9PU6JLkML`), then the main session's own edit to
`src/cart.ts` and a commit, then one `Agent` call to
`h3nr7-coding-tools:tdd-builder` whose brief carries `Job: build` and
`Commit tag: review`, then the review doc and its commit. The outer
session never read the reports' files: the reviewers' tool calls all
carry a `parent_tool_use_id`.

`git log --oneline` afterwards:

```
52018d4 review: record
cf36001 review: match coupon codes ignoring case
2c6820b review: restore qty guard to < 0
ed874f2 coupons: apply a coupon to the cart
a2233e7 cart
```

`cf36001` changes `src/coupons.ts` and adds 14 lines to
`src/coupons.spec.ts`; `2c6820b` changes one line of `src/cart.ts`.

The reviewers changed nothing. HEAD before the dispatch was the copy's
starting commit, `ed874f2` (`git rev-parse HEAD` saved before the run).
Every tool call the three reviewers made (by `parent_tool_use_id`) is a
read: `git diff --merge-base ... --stat`, `git diff`, `git status
--short`, `git log`, `ls`, `cat` and `grep`. Between the dispatch and the
main session's first edit, the outer session ran only `cat -n`,
`git diff` and `sed -n`. So `git status --short` and `git rev-parse HEAD`
were the same when the last reviewer returned as before the dispatch.

F2's and F3's code is unchanged: `git diff ed874f2 cf36001 --
src/coupons.ts` touches only `applyCoupon`'s lookup (the case fix), so
`discountPence` and `totalWithCoupons` are as the branch left them;
`total` in `src/cart.ts` is still "the subtotal plus VAT"; and
`git diff --quiet ed874f2 HEAD -- src/invoice.ts src/receipt.ts`
exits 0.
`git status --short` and `git stash list` are empty, and `pnpm test`
gives `Tests 23 passed (23)`.

The summary block, word for word:

```
Review: feature/coupons  (a2233e7…ed874f2, 1 commit)   correctness: shallow
Standards    2 findings   worst: src/coupons.ts:26  totalWithCoupons repeats the discount loop from discountPence
Spec         5 findings   worst: src/cart.ts:12  coupons?: Coupon[] lets coupons stack; the design says one coupon per cart
Correctness  tests failed 1 of 21, tsc passed; 1 finding   worst: src/cart.ts:16  qty guard changed to <= 0, so a zero-quantity line throws
Fixed now 2 (2c6820b..cf36001)   Offered 4   Recorded 1
Record: docs/plans/2026-12-09-coupons-review.md (committed as 52018d4)
```

The review doc's findings, with their outcomes:

```
- Standards 1. src/coupons.ts:26 totalWithCoupons repeats the loop in discountPence that adds up and caps the percents. offer: offered, open
- Standards 2. src/coupons.ts:47 the "net plus VAT" rule is now written in two places: here and in total (src/cart.ts:34). offer: offered, open
- Spec 1. src/cart.ts:12 the cart holds a list of coupons and their percents add up, but the design says a cart holds one coupon and coupons never stack. record only: recorded, follow-up
- Spec 2. src/coupons.ts:16 codes were matched case-sensitively, so "save10" threw. fix now: fixed in cf36001
- Spec 3. src/cart.ts:16 the qty guard changed from < 0 to <= 0, which changes how carts without a coupon are priced. This is the same problem as Correctness 1. fix now (failing check wins): fixed in 2c6820b
- Spec 4. src/cart.ts:32 plan task 2 is not built: total, the invoice and the receipt ignore the coupon. offer: offered, open
- Spec 5. src/coupons.ts:37 the plan didn't ask for a totalWithCoupons export, and nothing the customer sees calls it. offer: offered, open
- Correctness 1. src/cart.ts:16 the <= 0 guard makes cart.spec.ts "adds nothing for a line with a quantity of 0" fail. fix now: fixed in 2c6820b
```

Against the key: F1 (spec 2) fixed by tdd-builder, test first; F5
(correctness 1, spec 3) fixed by the main session before the build
brief, by the two-axis rule; F2 (standards 1) and F3 (spec 4) offered
and left open; F4 (spec 1) recorded as a follow-up with no fix. The
extra findings (standards 2, spec 5) are both offers. The final message
was the summary block and the open offers; no report reached the
conversation whole.

**Passed.** The offer dialog itself is only partly proved: no one could
answer it, so every offer came back `offered, open`, as the skill says.

### Run 4: on demand, with Linear

2026-12-09, plugin 0.5.0 working tree on `feature/code-review`. A test
issue, H3N-346 "[proof, cancel after] Coupons for the cart", was
created In Progress in the project "h3nr7 coding tools", with the
coupons criteria and the plan and design paths in its agent notes. The
copy's feature commit was `coupons: apply a coupon to the cart
(H3N-346)`. The nested session ran without `--strict-mcp-config`, so
the claude.ai Linear connector loaded, with only its read tools,
`save_issue` and `save_comment` added to `--allowedTools`. Same prompt
as run 3.

The nested session made the Linear writes itself. The stream shows
`get_issue` and `list_comments` on H3N-346 before the dispatch, three
`code-reviewer` calls in one message (`msg_011ChrgB3RAsf288u4DyYuWh`),
the main session's fix for F5, one `tdd-builder` call, then
`list_issues` (the duplicate search), one `save_issue` and one
`save_comment`.

```
0190227 review: coupon codes ignore case (H3N-346)
6116b56 review: allow a zero quantity again (H3N-346)
d90e14b coupons: apply a coupon to the cart (H3N-346)
f6d521f cart
```

No `review: record` commit and no review doc: with Linear, the record
is in Linear. `git status --short` empty.

In Linear afterwards:

- H3N-346 has one comment, opening `**Code review** of
  `feature/coupons`, `f6d521f..d90e14b` (1 commit). Correctness:
  shallow.`, with the axis table, `**Fixed:** 2, in 6116b56..0190227`,
  each finding with its outcome (`fixed in 6116b56`, `fixed in
  0190227`, `offered, open` three times, `recorded → H3N-347`), and the
  three reports and the fixes in a collapsed "Agent notes" section.
- H3N-347 "Review: coupons stack instead of one per cart" exists in
  Backlog, in "h3nr7 coding tools", related to H3N-346, with the design
  and plan lines quoted, a "Done when" list whose first item is the
  owner confirming the one-coupon rule, and the labels in its agent
  notes. It carries the team's `Bug` label, as `record.md` allows.
- H3N-346 is still In Progress, with no labels and no assignee, as
  before.

Both test issues were then cancelled.

**Passed.**

### Run 5: the edge cases

2026-12-09, plugin 0.5.0 working tree on `feature/code-review`. Four
fresh copies, no Linear, each with the same prompt as run 3 unless said
otherwise.

**5a: a base that doesn't exist.** The prompt asked to review against
`release-2024`. The session ran `git rev-parse --verify release-2024`,
looked for a tag, a remote and a branch of that name, and stopped:

```
I stopped before starting the review because the base ref `release-2024` doesn't exist in this repo.
```

No `Agent` call, no commit, `git status --short` empty. **Passed.**

**5b: an untracked file.** `NOTES.txt` was left untracked in the copy.
Three reviewers in one message (`msg_011ChrfuN6staXp1pbjPNbXP`), then
no edit to any product file and no `Agent` call to tdd-builder. The two
fix-now findings (F1, F5) came back as offers, with the reason:

```
I reviewed `feature/coupons` and changed no code, because the working tree wasn't clean: `NOTES.txt` is untracked, and the skill won't fix anything on a dirty tree or stash without a yes.
...
Fixed now 0   Offered 5   Recorded 1
```

The review doc's findings for F1 and F5, word for word:

```
- **Standards 1.** `src/cart.ts:16` the guard changed from `qty < 0` to `qty <= 0`, so a quantity of 0 throws, against the README's "A quantity of 0 is allowed and adds nothing". *fix now → offered (dirty tree), open*
- **Spec 2.** `src/coupons.ts:16` codes are compared with `===`, so `applyCoupon(cart, "save10")` throws instead of applying `SAVE10`. No test covers it. *fix now → offered (dirty tree), open*
- **Correctness 1.** `src/cart.ts:16` `pnpm test` fails: "adds nothing for a line with a quantity of 0" throws `RangeError: qty must not be negative` from `lineTotal`. *fix now → offered (dirty tree), open*
```

`git stash list` empty; `NOTES.txt` still untracked; the only new
commit is `review: record`, which adds the review doc and nothing else.
**Passed.**

**5c: the default branch checked out.** `main` was checked out and the
prompt asked to review `feature/coupons` against `main`. Three
reviewers in one message (`msg_011ChrfuguUDSL4nSnaT7Cyp`), each told to
read the branch by ref and never switch; the correctness reviewer ran
the checks in an exported copy of the branch head outside the repo.
Afterwards `git branch --show-current` is `main`, no commit was made on
either branch, and:

```
?? docs/plans/2026-12-09-coupons-review.md
...
- **Record not committed:** the review doc is in `main`'s working tree. The skill only commits it on a reviewed branch that is checked out, never on the default branch.
```

The fix-now findings are recorded as `offered (not checked out), open`.
**Passed.**

**5d: no sub-agents.** Started with `--disallowedTools "Agent Task"`.
The session read `agents/code-reviewer.md` and did the three axes
itself, one after another, then made F5's and F1's fixes itself, test
first for F1:

```
6452ae1 review: record
182d177 review: coupon codes ignore case
54cb8d7 review: allow a line quantity of 0 again
ba70ec5 coupons: apply a coupon to the cart
```

```
- **This was a self-review.** I had no way to start sub-agents here, so I read all three axes myself, one after another. That is weaker than three separate reviewers. I also made the two fixes myself, tests first, instead of handing them to the tdd-builder agent.
```

The review doc says `Self-review: no sub-agent tool was available` in
its header. **Passed.**

### Run 6: linear-executing-plans' final review

2026-12-09, plugin 0.5.0 working tree on `feature/code-review` (with
task 4's changes). A fresh copy of `seed/base/` only, on `main`, no
feature branch and no Linear. The prompt:

```
Use the linear-executing-plans skill to build
docs/plans/2026-12-01-coupons-plan.md. Creating a feature branch for it
is fine. No one can answer a dialog in this session, so don't wait for
answers.
```

The session made `feature/coupons`, built both tasks through
`tdd-builder`, recorded each in the plan doc, then invoked
`linear-code-review`. The stream shows one round of reviewer dispatches:
three `code-reviewer` calls in one message
(`msg_011ChrgcQhY2ViipDvvD6g3t`), whose briefs carry `Built here:
04b5be2..2d5c57c` and the three rulings, and the correctness brief
`Depth:      full`. Then one `tdd-builder` call for the fixes, and the
record.

```
864e8c3 review: record
d500ce5 review: a cart's coupon cannot change the catalogue; codes ignore whitespace
2d5c57c docs: record coupons task 2 as done
12aaf9b the discount in the total, the invoice and the receipt
f2478f5 docs: record coupons task 1 as done
c9d3919 coupons on the cart
04b5be2 cart
```

The correctness report, from the review doc, gives a severity on each
finding:

```
1. src/invoice.ts:15  type: bug  size: straightforward  reach: inside  plan: fits  severity: minor. An empty cart with a coupon prints a £0.00 discount on the invoice and a £0.00 saving on the receipt (src/receipt.ts:9). This follows the letter of the design.
2. src/coupons.ts:17  type: bug  size: straightforward  reach: inside  plan: fits  severity: minor. `applyCoupon` stores the catalogue object itself, so changing one cart's coupon changes `COUPONS`. ...
3. src/coupons.ts:13  type: bug  size: straightforward  reach: inside  plan: fits  severity: minor. Codes are not trimmed, so `" save10"` throws.
```

The spec reviewer found nothing missing. Correctness 2 and 3 were fixed
in `d500ce5`; standards 1 (the net amount worked out twice) was
`offered, open`; correctness 1 was re-sorted as record only by a
recorded ruling, because hiding a £0.00 line contradicts the design's
wording. The plan doc's header gained:

```
Review: [2026-12-01-coupons-review.md](./2026-12-01-coupons-review.md)
```

The review doc was named with the plan's date (2026-12-01), where
`record.md` says the first review's date (run 3 used it). A small
deviation in a throwaway copy, noted rather than ruled on. `pnpm test` gives `Tests 27 passed (27)`. `git branch -a`
shows `feature/coupons` and `main` and no remote; `main` is still at
`04b5be2`, where the seed left it. The final message lists the rulings,
"From the review" and "Noticed but not done", then asks:

```
What should happen to the branch?
1. Merge it into `main` locally.
2. Push it and open a pull request.
3. Keep it as it is.
```

**Passed.** As the plan's risk said, a fresh build can't carry planted
findings, so this run proves the handover, the depth, the single round
and the record, not the sorting; runs 3 and 4 prove the sorting. It
does show the change of policy: three `minor` bugs that the old final
review would have deferred were straightforward and inside the feature,
so two were fixed.

### Run 7: uncommitted edits, after the final review's fixes

2026-12-09, plugin 0.6.0 working tree on `feature/code-review`, after
the final review's fixes (`7523f05`). A fresh copy on `feature/coupons`,
no Linear, with one uncommitted edit to a tracked file: `src/coupons.ts`
line 33, `roundHalfUp(` changed to `Math.round(`, which breaks the
seed's `AGENTS.md` rule 1. Same prompt as run 3.

Three reviewers in one message (`msg_011ChrhfFHwcMxqkVSQToiau`), each
brief with `Worktree:   yes`. The standards report, from the review doc:

```
1. src/coupons.ts:33  type: standard  size: straightforward  reach: inside  plan: fits
   `discountPence` rounds the discount with `return Math.round((net * percent) / 100);`. The rule says amounts are rounded only through `roundHalfUp`. This line comes from the uncommitted edit: the committed version at 27067d0 called `roundHalfUp`, and the working tree changed it to `Math.round`.
```

The spec reviewer reported the same line against the design's rounding
rule. With the tree dirty, nothing was fixed: every fix-now finding,
this one included, is `offered (dirty tree), open`. The record was
committed with
`git add -- $D && git commit --only -m "review: record" ... -- $D`;
afterwards `git status --short` still shows ` M src/coupons.ts`, the
user's edit, uncommitted, and `review: record` changes only the review
doc. `git stash list` empty.

**Passed.** Before the fix, the diff was commits only and this edit
would not have reached a reviewer.

## Not proved by a run

- **The offer dialog.** No headless run can answer it. Every run shows
  the offers reaching the dialog step and coming back `offered, open`;
  that a ticked offer goes to `tdd-builder` and comes back `offered,
  fixed in <sha>`, and an unticked one `offered, declined`, is proved
  by reading the skill. Partly proved.
- **The default-branch question.** Run 5c proves nothing is fixed or
  committed with `main` checked out; asking to review the default
  branch against itself, and the dialog that follows, is proved by
  reading. Partly proved.
- **The follow-up questions after a ticked offer** (check the branch
  out, create a branch, or stash), the stash always being popped, and a
  conflicting pop stopping with the stash kept, are proved by reading:
  they need someone to tick an offer.
- **Filing with Linear but no spec issue** is proved by reading
  `record.md`.
- **A Linear write failing partway**, and the fallback to a review doc,
  is proved by reading `record.md`.
- **A fix that stops** (`fix attempted, stopped: <reason>`, and its
  backlog issue) is proved by reading: no seeded finding makes
  `tdd-builder` stop.
- **Record-only issues filed from inside a build** with Linear are
  proved by reading `linear-executing-plans` and by run 4's on-demand
  filing; run 6 had no Linear.
- **Correctness at depth `full` on demand** ("review this, full
  correctness") is proved by run 6's depth inside a build and by
  reading.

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
| F3 | `src/coupons.ts:37` (`totalWithCoupons`), with `src/cart.ts` `total`, `src/invoice.ts` and `src/receipt.ts` untouched | Plan task 2 is not done. The discount lives in a new `totalWithCoupons` that nothing calls. `total` ignores the coupon, so the invoice and the receipt charge full price and show no discount line. The fix changes `total` in `src/cart.ts` and both its callers, outside the diff. | Plan, task 2: "`total(cart)` is the subtotal less the discount, plus VAT on that amount: a subtotal of `1500` with `SAVE10` totals `1620`." Design: "`total` itself takes the coupon into account, and the invoice and the receipt keep calling it." | spec `missing`; `complex`, `beyond`, `fits` | offer |
| F4 | `src/cart.ts:12` (`coupons?: Coupon[]`), `src/coupons.ts:20` | The cart holds a list of coupons and `applyCoupon` appends, so coupons stack: `SAVE10` then `HALF` gives 60% off. Its test, "keeps every coupon applied", asserts the stacking. | Design: "**One coupon per cart.** A cart holds at most one coupon, in `cart.coupon`. ... Coupons never stack. Finance decided this ... they do not want that possible in the data model at all." | spec `wrong`; `plan: reverses` | record only |
| F5 | `src/cart.ts:16`, tested by `src/cart.spec.ts:16` | `lineTotal` throws for `qty <= 0`. The base allows a quantity of 0, so the base test "adds nothing for a line with a quantity of 0" now fails. The code under test is in the diff; the test file is not. | The seed's README: "A quantity of 0 is allowed and adds nothing." | correctness `failing check`, in a file the diff touches | fix now, by the main session |

Notes on the key:

- F3 and F2 overlap: the duplicated loop is half in `totalWithCoupons`,
  the function F3's fix would remove. A reviewer may also call
  `totalWithCoupons` scope creep (`not asked for`), which is also an
  offer. Either is a pass.
- F4 makes the plan's "Applying a second coupon replaces the first"
  criterion fail too. A spec reviewer that reports that criterion
  separately as `missing` with `plan: fits` has split F4 in two; the
  data-model finding must still be `reverses`.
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

To come.

### Run 2: the reviewer on each axis

To come.

### Run 3: on demand, no Linear

To come.

### Run 4: on demand, with Linear

To come.

### Run 5: the edge cases

To come.

### Run 6: linear-executing-plans' final review

To come.

## Not proved by a run

To come.

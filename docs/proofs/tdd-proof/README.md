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

### Run 1: validate, and the agent loads

Not run yet.

### Run 2: audit of the module

Not run yet.

### Run 3: linear-tdd, end to end, with Linear

Not run yet.

### Run 4: linear-executing-plans on the planned task

Not run yet.

### Run 5: linear-quick-fix, one done-when line

Not run yet.

### Run 6: the fallback, with agent dispatch denied

Not run yet.

### Run 7: the stops

Not run yet.

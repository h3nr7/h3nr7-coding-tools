# Working in this repo

## Commands

- Tests: `pnpm test`
- Type check: `pnpm exec tsc --noEmit`

Both must pass before work is called done.

## Coding rules

1. **Money is whole pence.** An amount is an integer number of pence.
   Any calculation that can give a fraction of a penny rounds through
   `roundHalfUp` in `src/money.ts`, and nowhere else. No `Math.round`,
   `Math.floor` or `toFixed` on an amount outside that file.
2. **Named exports only.** No default exports.
3. **Bad input throws.** A function that rejects its input throws a
   `RangeError` with a message. It never returns `null`, `NaN` or `-1`
   to mean "invalid".
4. **A spec beside the source.** Every exported function has a test in
   the `.spec.ts` file beside its module.

## Plans

Designs and plans live in `docs/plans/`.

# price

Small helpers for money held as whole pence.

## Prices

- `formatPrice(pence)` writes pence as pounds: `1250` is `£12.50`.
- `parsePrice(text)` reads a price such as `£12.50` or `12.50` into
  pence. A negative amount is rejected with a `RangeError`.
- `applyDiscount(pence, percent)` takes a percentage off. The result is
  rounded half up to the nearest penny, so 50% off `1005` is `503`.
- `convert(pence, currency, client)` converts with the rate the client
  gives, rounded to the nearest minor unit.

## Develop

```bash
pnpm install
pnpm test
```

Plans are kept in `docs/plans/`.

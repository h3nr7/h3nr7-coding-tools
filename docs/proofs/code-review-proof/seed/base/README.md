# cart

A shopping cart's sums, in whole pence.

- `src/money.ts`: rounding, VAT and formatting. `roundHalfUp` is the one
  place an amount is rounded. VAT is 20%.
- `src/cart.ts`: a cart is a list of lines. `subtotal` is the sum of
  unit price times quantity. A quantity of 0 is allowed and adds
  nothing; a negative quantity throws. `total` is the subtotal plus VAT.
  An empty cart totals 0.
- `src/invoice.ts`: the lines of an invoice for a cart.
- `src/receipt.ts`: the text of a till receipt for a cart.

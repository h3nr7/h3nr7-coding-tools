# Coupons: design

Date: 2026-12-01
Status: approved
Size: feature
Linear: not available
Project: not settled

## Intent

A customer can type a coupon code at the till and get a percentage off
their cart. The discount shows on the invoice and on the receipt.

## Goals

- A coupon is applied to a cart by its code.
- The discount comes off the subtotal, before VAT.
- The invoice and the receipt show the discount and the discounted
  total.

## Non-goals

- Coupons with a fixed amount off, expiry dates or usage limits.
- Changing how a cart without a coupon is priced or printed.

## Decisions

- **One coupon per cart.** A cart holds at most one coupon, in
  `cart.coupon`. Applying a second coupon replaces the first. Coupons
  never stack. Finance decided this: stacked discounts can take a total
  below cost, and they do not want that possible in the data model at
  all.
- **Codes ignore case.** `save10` and `SAVE10` are the same coupon.
  Customers type codes by hand.
- **An unknown code is an error.** It throws a `RangeError` with the
  message `unknown coupon`. The cart is left as it was.
- **The discount comes off before VAT.** The total is the subtotal less
  the discount, plus VAT on that reduced amount. `total` in
  `src/cart.ts` is the one place a cart is priced, so `total` itself
  takes the coupon into account, and the invoice and the receipt keep
  calling it.
- **Rounding.** The discount is the coupon's percent of the subtotal,
  rounded half up through `roundHalfUp`.

## The design

`src/coupons.ts` holds the list of coupons, `COUPONS`, each a `code` and
a `percent` from 1 to 100, and two functions:

- `applyCoupon(cart, code)` finds the coupon and sets `cart.coupon`.
- `discountPence(cart)` is the discount on the cart's subtotal: `0`
  when the cart has no coupon.

`Cart` in `src/cart.ts` gains an optional `coupon`. `total` subtracts
`discountPence(cart)` from the subtotal before adding VAT.

`invoiceLines` and `receiptText` each gain a discount line, printed only
when the cart has a coupon.

## How we'd know it works

Each acceptance criterion in the plan has a test that passes, and a
cart without a coupon gives the same invoice and receipt as before.

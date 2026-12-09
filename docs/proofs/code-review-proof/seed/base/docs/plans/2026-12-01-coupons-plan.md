# Implementation Plan: coupons

Design: [2026-12-01-coupons-design.md](./2026-12-01-coupons-design.md)
Linear: not available

## Overview

Let a customer apply a percentage coupon to a cart by its code, take
the discount off before VAT, and show it on the invoice and the receipt.

## Global constraints

- Follow `AGENTS.md`: whole pence, rounding only through `roundHalfUp`,
  named exports, bad input throws a `RangeError`, a spec beside the
  source.
- A cart holds at most one coupon, in `cart.coupon`. Coupons never
  stack.

## Tasks

### 1. Coupons on the cart

**Goal:** `src/coupons.ts` exists. A coupon can be applied to a cart by
its code, and the cart's discount can be read.

**Files affected:**
- `src/coupons.ts` (new)
- `src/coupons.spec.ts` (new)
- `src/cart.ts`

**Interfaces:**
- Produces: `type Coupon = { code: string; percent: number }`;
  `COUPONS: Coupon[]`, holding at least `SAVE10` (10%) and `HALF`
  (50%); `applyCoupon(cart: Cart, code: string): void`;
  `discountPence(cart: Cart): number`; and `coupon?: Coupon` on `Cart`.

**Acceptance criteria:**
- [ ] `applyCoupon(cart, "SAVE10")` sets `cart.coupon` to the `SAVE10`
  coupon.
- [ ] Codes ignore case: `applyCoupon(cart, "save10")` applies `SAVE10`.
- [ ] `applyCoupon(cart, "NOPE")` throws a `RangeError` with the message
  `unknown coupon`, and the cart is unchanged.
- [ ] Applying a second coupon replaces the first: after `SAVE10` then
  `HALF`, `cart.coupon` is the `HALF` coupon and the discount is 50%,
  not 60%.
- [ ] `discountPence(cart)` is the coupon's percent of the subtotal,
  rounded half up: `SAVE10` on a subtotal of `1505` gives `151`.
- [ ] `discountPence(cart)` is `0` for a cart with no coupon.

### 2. The discount in the total, the invoice and the receipt

**Goal:** A cart with a coupon is priced with the discount taken off
before VAT, and the invoice and the receipt show it.

**Files affected:**
- `src/cart.ts`
- `src/cart.spec.ts`
- `src/invoice.ts`
- `src/invoice.spec.ts`
- `src/receipt.ts`
- `src/receipt.spec.ts`

**Interfaces:**
- Consumes: `discountPence(cart)` and `cart.coupon` from task 1.

**Acceptance criteria:**
- [ ] `total(cart)` is the subtotal less the discount, plus VAT on that
  amount: a subtotal of `1500` with `SAVE10` totals `1620`.
- [ ] `invoiceLines(cart)` for a cart with `SAVE10` has the line
  `Discount (SAVE10): -£1.50` after the subtotal line, and its VAT and
  total lines are worked from the discounted amount.
- [ ] `receiptText(cart)` for a cart with `SAVE10` ends
  `Paid £16.20 inc. VAT. Saved £1.50 with SAVE10.`
- [ ] A cart with no coupon gives exactly the invoice lines and the
  receipt text it gave before this change.

**Depends on:** task 1

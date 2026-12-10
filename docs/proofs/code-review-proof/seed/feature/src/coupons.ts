import { subtotal, type Cart } from "./cart";
import { roundHalfUp, vatOn } from "./money";

export type Coupon = {
  code: string;
  percent: number;
};

export const COUPONS: Coupon[] = [
  { code: "SAVE10", percent: 10 },
  { code: "HALF", percent: 50 },
];

/** Adds the coupon with this code to the cart. */
export function applyCoupon(cart: Cart, code: string): void {
  const coupon = COUPONS.find((candidate) => candidate.code === code);
  if (!coupon) {
    throw new RangeError("unknown coupon");
  }
  cart.coupons = [...(cart.coupons ?? []), coupon];
}

/** The discount on the cart's subtotal, in whole pence. */
export function discountPence(cart: Cart): number {
  const net = subtotal(cart);
  let percent = 0;
  for (const coupon of cart.coupons ?? []) {
    percent += coupon.percent;
  }
  if (percent > 100) {
    percent = 100;
  }
  return roundHalfUp((net * percent) / 100);
}

/** What the customer pays with the cart's coupons taken off before VAT. */
export function totalWithCoupons(cart: Cart): number {
  const net = subtotal(cart);
  let percent = 0;
  for (const coupon of cart.coupons ?? []) {
    percent += coupon.percent;
  }
  if (percent > 100) {
    percent = 100;
  }
  const discounted = net - roundHalfUp((net * percent) / 100);
  return discounted + vatOn(discounted);
}

import type { Coupon } from "./coupons";
import { vatOn } from "./money";

export type Line = {
  sku: string;
  unitPence: number;
  qty: number;
};

export type Cart = {
  lines: Line[];
  coupons?: Coupon[];
};

function lineTotal(line: Line): number {
  if (line.qty <= 0) {
    throw new RangeError("qty must not be negative");
  }
  return line.unitPence * line.qty;
}

/** The sum of every line, before VAT. */
export function subtotal(cart: Cart): number {
  let sum = 0;
  for (const line of cart.lines) {
    sum += lineTotal(line);
  }
  return sum;
}

/** What the customer pays: the subtotal plus VAT. */
export function total(cart: Cart): number {
  const net = subtotal(cart);
  return net + vatOn(net);
}

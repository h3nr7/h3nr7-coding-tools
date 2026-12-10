import { vatOn } from "./money";

export type Line = {
  sku: string;
  unitPence: number;
  qty: number;
};

export type Cart = {
  lines: Line[];
};

/** The sum of every line, before VAT. */
export function subtotal(cart: Cart): number {
  let sum = 0;
  for (const line of cart.lines) {
    if (line.qty < 0) {
      throw new RangeError("qty must not be negative");
    }
    sum += line.unitPence * line.qty;
  }
  return sum;
}

/** What the customer pays: the subtotal plus VAT. */
export function total(cart: Cart): number {
  const net = subtotal(cart);
  return net + vatOn(net);
}

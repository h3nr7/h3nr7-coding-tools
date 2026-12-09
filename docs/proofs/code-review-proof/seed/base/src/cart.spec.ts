import { describe, expect, it } from "vitest";
import { subtotal, total, type Cart } from "./cart";

const cart: Cart = {
  lines: [
    { sku: "tea", unitPence: 350, qty: 2 },
    { sku: "mug", unitPence: 800, qty: 1 },
  ],
};

describe("subtotal", () => {
  it("sums unit price times quantity", () => {
    expect(subtotal(cart)).toBe(1500);
  });

  it("adds nothing for a line with a quantity of 0", () => {
    const withZero: Cart = {
      lines: [...cart.lines, { sku: "jam", unitPence: 275, qty: 0 }],
    };
    expect(subtotal(withZero)).toBe(1500);
  });

  it("throws for a negative quantity", () => {
    const negative: Cart = { lines: [{ sku: "tea", unitPence: 350, qty: -1 }] };
    expect(() => subtotal(negative)).toThrow(RangeError);
  });
});

describe("total", () => {
  it("adds VAT to the subtotal", () => {
    expect(total(cart)).toBe(1800);
  });

  it("is 0 for an empty cart", () => {
    expect(total({ lines: [] })).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import type { Cart } from "./cart";
import { applyCoupon, discountPence, totalWithCoupons } from "./coupons";

function cartOf(unitPence: number): Cart {
  return { lines: [{ sku: "tea", unitPence, qty: 1 }] };
}

describe("applyCoupon", () => {
  it("adds the coupon with that code", () => {
    const cart = cartOf(1500);
    applyCoupon(cart, "SAVE10");
    expect(cart.coupons).toEqual([{ code: "SAVE10", percent: 10 }]);
  });

  it("throws for an unknown code and leaves the cart alone", () => {
    const cart = cartOf(1500);
    expect(() => applyCoupon(cart, "NOPE")).toThrow(
      new RangeError("unknown coupon"),
    );
    expect(cart.coupons).toBeUndefined();
  });

  it("keeps every coupon applied", () => {
    const cart = cartOf(1500);
    applyCoupon(cart, "SAVE10");
    applyCoupon(cart, "HALF");
    expect(cart.coupons).toHaveLength(2);
  });
});

describe("discountPence", () => {
  it("is the coupon's percent of the subtotal, rounded half up", () => {
    const cart = cartOf(1505);
    applyCoupon(cart, "SAVE10");
    expect(discountPence(cart)).toBe(151);
  });

  it("is 0 with no coupon", () => {
    expect(discountPence(cartOf(1500))).toBe(0);
  });

  it("adds the percentages of every coupon", () => {
    const cart = cartOf(1000);
    applyCoupon(cart, "SAVE10");
    applyCoupon(cart, "HALF");
    expect(discountPence(cart)).toBe(600);
  });
});

describe("totalWithCoupons", () => {
  it("takes the discount off before VAT", () => {
    const cart = cartOf(1500);
    applyCoupon(cart, "SAVE10");
    expect(totalWithCoupons(cart)).toBe(1620);
  });

  it("is the plain total with no coupon", () => {
    expect(totalWithCoupons(cartOf(1500))).toBe(1800);
  });
});

import { describe, expect, it } from "vitest";
import { receiptText } from "./receipt";

describe("receiptText", () => {
  it("gives the item count and the total paid", () => {
    const text = receiptText({
      lines: [
        { sku: "tea", unitPence: 350, qty: 2 },
        { sku: "mug", unitPence: 800, qty: 1 },
      ],
    });
    expect(text).toBe("3 items. Paid £18.00 inc. VAT.");
  });
});

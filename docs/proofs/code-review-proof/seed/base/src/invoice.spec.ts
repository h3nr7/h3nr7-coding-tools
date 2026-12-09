import { describe, expect, it } from "vitest";
import { invoiceLines } from "./invoice";

describe("invoiceLines", () => {
  it("lists each line, then the subtotal, VAT and total", () => {
    const lines = invoiceLines({
      lines: [
        { sku: "tea", unitPence: 350, qty: 2 },
        { sku: "mug", unitPence: 800, qty: 1 },
      ],
    });
    expect(lines).toEqual([
      "2 x tea @ £3.50",
      "1 x mug @ £8.00",
      "Subtotal: £15.00",
      "VAT: £3.00",
      "Total: £18.00",
    ]);
  });
});

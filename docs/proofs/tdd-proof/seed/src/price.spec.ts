import { describe, expect, it, vi } from "vitest";
import { convert, parsePrice } from "./price";

describe("parsePrice", () => {
  it("parses pounds and pence", () => {
    expect(parsePrice("£12.50")).toBe(1250);
  });
});

describe("convert", () => {
  it("asks the client for the rate", async () => {
    const client = { rate: vi.fn().mockResolvedValue(1.2) };
    await convert(1000, "EUR", client);
    expect(client.rate).toHaveBeenCalledWith("EUR");
  });
});

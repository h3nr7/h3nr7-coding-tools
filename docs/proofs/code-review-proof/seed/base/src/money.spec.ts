import { describe, expect, it } from "vitest";
import { formatPence, roundHalfUp, vatOn } from "./money";

describe("roundHalfUp", () => {
  it("rounds a half up", () => {
    expect(roundHalfUp(2.5)).toBe(3);
  });

  it("rounds below a half down", () => {
    expect(roundHalfUp(2.49)).toBe(2);
  });
});

describe("vatOn", () => {
  it("is 20% of the net amount", () => {
    expect(vatOn(1000)).toBe(200);
  });

  it("rounds half a penny up", () => {
    expect(vatOn(1005)).toBe(201);
    expect(vatOn(1002)).toBe(200);
    expect(vatOn(1003)).toBe(201);
  });
});

describe("formatPence", () => {
  it("shows pounds and pence", () => {
    expect(formatPence(1234)).toBe("£12.34");
  });

  it("pads pence below ten", () => {
    expect(formatPence(5)).toBe("£0.05");
  });
});

import { describe, expect, it } from "vitest";
import { fixture } from "./fixtures/config.js";
import { expectContract, expectToolError, expectToolResult, useServer } from "./vitest.js";

describe("vitest helpers on a correct server", { timeout: 20_000 }, () => {
  const server = useServer(fixture());

  it("expectContract passes", async () => {
    await expectContract(server.inspector);
  });

  it("expectToolResult returns the call", async () => {
    const call = await expectToolResult(server.inspector, "add", { a: 2, b: 3 });
    expect(call.structured).toEqual({ sum: 5 });
  });

  it("expectToolResult fails on isError", async () => {
    await expect(expectToolResult(server.inspector, "echo", {})).rejects.toThrow(/echo failed: text is required/);
  });

  it("expectToolError passes on a rejected call and fails on a success", async () => {
    await expectToolError(server.inspector, "echo", {});
    await expect(expectToolError(server.inspector, "echo", { text: "hi" })).rejects.toThrow(/should have failed/);
  });
});

describe("vitest helpers on a faulty server", { timeout: 20_000 }, () => {
  const server = useServer(fixture("bad-output-schema"));

  it("expectContract fails naming the failing line", async () => {
    await expect(expectContract(server.inspector)).rejects.toThrow(/✗ output-schemas: add: outputSchema/);
  });
});

describe("vitest helpers and outputSchema", { timeout: 20_000 }, () => {
  const server = useServer(fixture("wrong-structured"));

  it("expectToolResult fails a result that breaks its outputSchema", async () => {
    await expect(expectToolResult(server.inspector, "add", { a: 1, b: 2 })).rejects.toThrow(/add: does not match outputSchema/);
  });
});

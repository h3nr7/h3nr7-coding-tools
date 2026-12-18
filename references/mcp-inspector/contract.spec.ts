import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkContract, NO_SUCH_TOOL, type ContractReport } from "./contract.js";
import { connect, type Inspector } from "./engine.js";
import { fixture } from "./fixtures/config.js";

let open: Inspector | undefined;
afterEach(async () => {
  await open?.close();
  open = undefined;
});

async function report(fault = "", extra = {}): Promise<ContractReport> {
  open = await connect(fixture(fault, extra));
  return checkContract(open);
}
const failing = (r: ContractReport) => r.lines.filter((l) => l.status === "fail");

describe("checkContract", { timeout: 20_000 }, () => {
  it("passes a correct server on every line", async () => {
    const r = await report();
    expect(failing(r)).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.lines.map((l) => l.id)).toEqual([
      "handshake",
      "stdout",
      "capabilities",
      "tool-schemas",
      "output-schemas",
      "unknown-tool",
      "bad-args",
      "bad-args",
      "resources",
      "prompts",
    ]);
    expect(r.server).toBe("fixture 1.0.0");
  });

  it.each([
    ["bad-input-schema", "tool-schemas", /echo: inputSchema does not compile/],
    ["bad-output-schema", "output-schemas", /add: outputSchema/],
    ["stdout-logs", "stdout", /non-JSON on stdout: logs belong on stderr/],
    ["accepts-bad-args", "bad-args", /echo without text succeeded; it should be rejected/],
    ["accepts-unknown-tool", "unknown-tool", /a call to a tool that does not exist succeeded/],
  ])("%s fails %s and nothing else", async (fault, id, detail) => {
    const r = await report(fault);
    const f = failing(r);
    expect(f).toHaveLength(1);
    expect(f[0].id).toBe(id);
    expect(f[0].detail).toMatch(detail);
    expect(r.ok).toBe(false);
  });

  it("never calls a tool that is not in callable", async () => {
    const log = join(mkdtempSync(join(tmpdir(), "mcp-inspect-")), "calls.log");
    writeFileSync(log, "");
    const r = await report("", { callable: [], env: { CALL_LOG: log } });
    expect(readFileSync(log, "utf8").trim().split("\n")).toEqual([NO_SUCH_TOOL]);
    expect(r.lines.filter((l) => l.id === "bad-args")).toEqual([
      { id: "bad-args", status: "skip", detail: "echo is not in callable" },
      { id: "bad-args", status: "skip", detail: "add is not in callable" },
    ]);
  });

  it("takes callable from the options over the config", async () => {
    open = await connect(fixture("", { callable: [] }));
    const r = await checkContract(open, { callable: ["echo"] });
    const badArgs = r.lines.filter((l) => l.id === "bad-args").map((l) => l.status);
    expect(badArgs).toEqual(["pass", "skip"]);
  });
});

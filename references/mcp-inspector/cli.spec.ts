import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run } from "./cli.js";
import { splitCommand } from "./config.js";
import { fixture, SERVER, TSX } from "./fixtures/config.js";

/** A project folder with an mcp-inspect.json for the fixture. */
function project(fault = "", extra: Record<string, unknown> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "mcp-inspect-cli-"));
  writeFileSync(join(dir, "mcp-inspect.json"), JSON.stringify({ ...fixture(fault), ...extra }));
  return dir;
}
const serverFlag = `"${process.execPath}" --import ${TSX} "${SERVER}"`;

describe("mcp-inspect", { timeout: 20_000 }, () => {
  it("check exits 0 on a correct server and prints the report", async () => {
    const r = await run(["check"], { cwd: project() });
    expect(r.code).toBe(0);
    expect(r.out).toContain("CONTRACT  fixture 1.0.0");
    expect(r.out).toContain("✓ tool-schemas");
    expect(r.out).toMatch(/10 passed · 0 failed · 0 skipped$/);
  });

  it("check exits 1 when a check fails", async () => {
    const r = await run(["check"], { cwd: project("bad-output-schema") });
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/✗ output-schemas\s+add: outputSchema/);
  });

  it("exits 2 with how to fix it when there is no config", async () => {
    const r = await run(["list"], { cwd: mkdtempSync(join(tmpdir(), "mcp-inspect-empty-")) });
    expect(r.code).toBe(2);
    expect(r.err).toContain("create mcp-inspect.json");
  });

  it("exits 2 when the server will not start", async () => {
    const r = await run(["list", "--server", `"${process.execPath}" -e "process.exit(4)"`], {
      cwd: mkdtempSync(join(tmpdir(), "mcp-inspect-empty-")),
    });
    expect(r.code).toBe(2);
    expect(r.err).toContain("server exited (code 4)");
  });

  it("--server wins over mcp-inspect.json", async () => {
    const cwd = project("", { command: "definitely-not-a-command-mcp-inspect", args: [] });
    const r = await run(["list", "tools", "--server", serverFlag], { cwd });
    expect(r.code).toBe(0);
    expect(r.out).toContain("TOOLS (2)");
  });

  it("list shows tools with their args, resources and prompts", async () => {
    const r = await run(["list"], { cwd: project() });
    expect(r.out).toMatch(/^fixture 1\.0\.0 · protocol \S+ · capabilities: (prompts|resources|tools)(, (prompts|resources|tools)){2}$/m);
    expect(r.out).toMatch(/echo\s+Say the text back\n\s+args: text\* \(string\)/);
    expect(r.out).toContain("fixture://items/{id}");
    expect(r.out).toMatch(/greet\s+Greet someone\s+args: who\*/);
  });

  it("call prints the result and checks the outputSchema", async () => {
    const r = await run(["call", "add", '{"a":1,"b":2}'], { cwd: project() });
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^✓ add  \(\d+ ms\)/);
    expect(r.out).toContain('structured:  {"sum":3}   ✓ matches outputSchema');
  });

  it("call exits 1 when the tool fails or breaks its outputSchema", async () => {
    expect((await run(["call", "echo", "{}"], { cwd: project() })).code).toBe(1);
    const wrong = await run(["call", "add", '{"a":1,"b":2}'], { cwd: project("wrong-structured") });
    expect(wrong.code).toBe(1);
    expect(wrong.out).toContain("✗ does not match outputSchema");
  });

  it("call reads args from @file", async () => {
    const cwd = project();
    writeFileSync(join(cwd, "args.json"), '{"text":"from a file"}');
    const r = await run(["call", "echo", `@${join(cwd, "args.json")}`], { cwd });
    expect(r.out).toContain("text:        from a file");
  });

  it("--json prints JSON that parses", async () => {
    const r = await run(["check", "--json"], { cwd: project() });
    expect(JSON.parse(r.out)).toMatchObject({ ok: true, failed: 0 });
    const call = JSON.parse((await run(["call", "echo", '{"text":"hi"}', "--json"], { cwd: project() })).out);
    expect(call).toMatchObject({ name: "echo", isError: false, text: "hi" });
  });

  it("call --safe refuses a tool that is not callable, and calls nothing", async () => {
    const log = join(mkdtempSync(join(tmpdir(), "mcp-inspect-")), "calls.log");
    writeFileSync(log, "");
    const cwd = project("", { callable: ["echo"], env: { CALL_LOG: log } });
    const r = await run(["call", "add", '{"a":1,"b":2}', "--safe"], { cwd });
    expect(r.code).toBe(2);
    expect(r.err).toContain("not run: add is not in callable");
    expect(readFileSync(log, "utf8")).toBe("");
    expect((await run(["call", "echo", '{"text":"ok"}', "--safe"], { cwd })).code).toBe(0);
  });

  it("read and prompt print what the server returned", async () => {
    const cwd = project();
    expect((await run(["read", "fixture://greeting"], { cwd })).out).toBe("read fixture://greeting");
    expect((await run(["prompt", "greet", '{"who":"Ada"}'], { cwd })).out).toBe("user: Hello, Ada");
  });

  it("exits 2 on bad JSON args and on an unknown command", async () => {
    expect((await run(["call", "echo", "{nope"], { cwd: project() })).code).toBe(2);
    expect((await run(["frobnicate"], { cwd: project() })).code).toBe(2);
  });
});

describe("splitCommand", () => {
  it("keeps quoted parts whole", () => {
    expect(splitCommand(`node "my dir/server.js" --flag 'a b'`)).toEqual(["node", "my dir/server.js", "--flag", "a b"]);
  });
});

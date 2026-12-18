import { afterEach, describe, expect, it } from "vitest";
import { connect, ServerError, type Inspector } from "./engine.js";
import { fixture } from "./fixtures/config.js";

let open: Inspector | undefined;
afterEach(async () => {
  await open?.close();
  open = undefined;
});
const start = async (...a: Parameters<typeof connect>) => (open = await connect(...a));

describe("engine", { timeout: 20_000 }, () => {
  it("completes the handshake and reports what the server said", async () => {
    const i = await start(fixture());
    expect(i.serverInfo).toMatchObject({ name: "fixture", version: "1.0.0" });
    expect(i.protocolVersion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.keys(i.capabilities ?? {})).toEqual(expect.arrayContaining(["tools", "resources", "prompts"]));
  });

  it("lists tools, resources, templates and prompts", async () => {
    const i = await start(fixture());
    expect((await i.listTools()).map((t) => t.name)).toEqual(["echo", "add"]);
    expect((await i.listResources()).map((r) => r.uri)).toEqual(["fixture://greeting"]);
    expect((await i.listResourceTemplates()).map((t) => t.uriTemplate)).toEqual(["fixture://items/{id}"]);
    expect((await i.listPrompts()).map((p) => p.name)).toEqual(["greet"]);
  });

  it("follows nextCursor across pages", async () => {
    const i = await start(fixture("paged"));
    expect((await i.listTools()).map((t) => t.name)).toEqual(["echo", "add"]);
  });

  it("calls a tool and gives back its text", async () => {
    const i = await start(fixture());
    const call = await i.callTool("echo", { text: "hello" });
    expect(call).toMatchObject({ name: "echo", isError: false, text: "hello" });
    expect(call.output).toBeUndefined();
  });

  it("checks structuredContent against the outputSchema", async () => {
    const i = await start(fixture());
    const call = await i.callTool("add", { a: 1, b: 2 });
    expect(call.structured).toEqual({ sum: 3 });
    expect(call.output).toEqual({ ok: true, detail: "matches outputSchema" });
  });

  it("fails a result with an outputSchema but no structuredContent", async () => {
    const i = await start(fixture("no-structured"));
    const call = await i.callTool("add", { a: 1, b: 2 });
    expect(call.isError).toBe(false);
    expect(call.output).toEqual({ ok: false, detail: "declares an outputSchema but returned no structuredContent" });
  });

  it("fails structuredContent that breaks the outputSchema", async () => {
    const i = await start(fixture("wrong-structured"));
    const call = await i.callTool("add", { a: 1, b: 2 });
    expect(call.output?.ok).toBe(false);
    expect(call.output?.detail).toMatch(/does not match outputSchema: .*sum must be number/);
  });

  it("reports isError results and MCP errors without throwing", async () => {
    const i = await start(fixture());
    expect(await i.callTool("echo", {})).toMatchObject({ isError: true, text: "text is required" });
    const unknown = await i.callTool("nope", {});
    expect(unknown).toMatchObject({ isError: true, error: { code: -32602 } });
  });

  it("reads a resource and gets a prompt", async () => {
    const i = await start(fixture());
    expect((await i.readResource("fixture://greeting")).contents[0]).toMatchObject({ text: "read fixture://greeting" });
    const prompt = await i.getPrompt("greet", { who: "Ada" });
    expect(prompt.messages[0].content).toMatchObject({ type: "text", text: "Hello, Ada" });
  });

  it("times a slow call out and says so", async () => {
    const i = await start(fixture("slow-call"), { callTimeoutMs: 300 });
    const call = await i.callTool("echo", { text: "x" });
    expect(call).toMatchObject({ isError: true, error: { message: "timed out after 300 ms" } });
  });

  it("names logs on stdout", async () => {
    const i = await start(fixture("stdout-logs"));
    expect(i.stdoutNoise()).toHaveLength(1);
    expect((await i.callTool("echo", { text: "still works" })).text).toBe("still works");
  });

  it("turns a crash mid-call into a ServerError with the exit code and stderr", async () => {
    const i = await start(fixture("crash-on-call"));
    const err = await i.callTool("echo", { text: "x" }).catch((e) => e);
    expect(err).toBeInstanceOf(ServerError);
    expect(err.message).toContain("server exited (code 3)");
    expect(err.stderr).toContain("fixture: crashing on purpose");
  });

  it("times out a handshake that never finishes, with stderr", async () => {
    const err = await connect(fixture("hang-handshake"), { handshakeTimeoutMs: 800 }).catch((e) => e);
    expect(err).toBeInstanceOf(ServerError);
    expect(err.message).toContain("handshake timed out after 800 ms");
    expect(err.stderr).toContain("fixture: never answering");
  });

  it("fails fast when the server exits before the handshake", async () => {
    const err = await connect({
      command: process.execPath,
      args: ["-e", "console.error('boom: missing DATABASE_URL'); process.exit(5)"],
    }).catch((e) => e);
    expect(err).toBeInstanceOf(ServerError);
    expect(err.message).toContain("server exited (code 5) before the handshake finished");
    expect(err.stderr).toContain("boom: missing DATABASE_URL");
  });

  it("fails fast when the command does not exist", async () => {
    const err = await connect({ command: "definitely-not-a-command-mcp-inspect" }).catch((e) => e);
    expect(err).toBeInstanceOf(ServerError);
  });

  it("kills the server on close", async () => {
    const i = await connect(fixture());
    const pid = i.pid();
    expect(pid).toBeTypeOf("number");
    await i.close();
    await new Promise((r) => setTimeout(r, 100));
    expect(() => process.kill(pid!, 0)).toThrow();
  });
});

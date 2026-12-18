import { afterAll, beforeAll, expect } from "vitest";
import { checkContract } from "./contract.js";
import { loadConfig, type ServerConfig } from "./config.js";
import { connect, type ConnectOptions, type Inspector, type ToolCall } from "./engine.js";

/**
 * Start the server before the file's tests and stop it after. With no config,
 * reads mcp-inspect.json from the working directory.
 *
 *   const server = useServer();
 *   it("adds", async () => { await expectToolResult(server.inspector, "add", { a: 1, b: 2 }) });
 */
export function useServer(config?: ServerConfig, opts?: ConnectOptions): { readonly inspector: Inspector } {
  let inspector: Inspector | undefined;
  beforeAll(async () => {
    inspector = await connect(config ?? loadConfig(), opts);
  }, (opts?.handshakeTimeoutMs ?? 10_000) + 5_000);
  afterAll(async () => {
    await inspector?.close();
  });
  return {
    get inspector() {
      if (!inspector) throw new Error("useServer(): the server is not connected yet; use it inside a test");
      return inspector;
    },
  };
}

/** Fail with every contract line that failed. Bad-args calls only touch `callable` tools. */
export async function expectContract(inspector: Inspector, opts: { callable?: string[] } = {}): Promise<void> {
  const report = await checkContract(inspector, opts);
  const failures = report.lines.filter((l) => l.status === "fail").map((l) => `✗ ${l.id}: ${l.detail}`);
  expect(failures.length === 0, `contract of ${report.server}:\n${failures.join("\n")}`).toBe(true);
}

/** Call a tool and fail unless it succeeded and honoured its outputSchema. */
export async function expectToolResult(
  inspector: Inspector,
  name: string,
  args: Record<string, unknown> = {},
): Promise<ToolCall> {
  const call = await inspector.callTool(name, args);
  const why = call.error ? `MCP error ${call.error.code}: ${call.error.message}` : call.text;
  expect(call.isError, `${name} failed: ${why}`).toBe(false);
  if (call.output) expect(call.output.ok, `${name}: ${call.output.detail}`).toBe(true);
  return call;
}

/** Call a tool and fail unless it was rejected (isError or an MCP error). */
export async function expectToolError(
  inspector: Inspector,
  name: string,
  args: Record<string, unknown> = {},
): Promise<ToolCall> {
  const call = await inspector.callTool(name, args);
  expect(call.isError, `${name} should have failed, but returned: ${call.text}`).toBe(true);
  return call;
}

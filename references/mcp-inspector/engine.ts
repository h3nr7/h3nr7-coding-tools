import type { ChildProcess } from "node:child_process";
import { PassThrough } from "node:stream";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { z } from "zod";
import {
  CallToolResultSchema,
  GetPromptResultSchema,
  McpError,
  ReadResourceResultSchema,
  type CallToolResult,
  type GetPromptResult,
  type Implementation,
  type Prompt,
  type ReadResourceResult,
  type Resource,
  type ResourceTemplate,
  type ServerCapabilities,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { compileSchema } from "./schema.js";
import type { ServerConfig } from "./config.js";

export const HANDSHAKE_TIMEOUT_MS = 10_000;
export const CALL_TIMEOUT_MS = 30_000;
const STDERR_LINES = 20;

/**
 * Listings are parsed loosely: the SDK's strict schemas reject a malformed
 * entry (an outputSchema with "type": "obj") with one error for the whole page,
 * and the inspector's job is to say which entry is wrong.
 */
const page = (key: string) =>
  z.looseObject({ [key]: z.array(z.looseObject({})), nextCursor: z.string().optional() });

/** The server could not be started or reached: the CLI's exit 2. */
export class ServerError extends Error {
  constructor(message: string, readonly stderr: string) {
    super(stderr ? `${message}\n--- server stderr (last ${STDERR_LINES} lines) ---\n${stderr}` : message);
  }
}

/** What a tool call came back with. A protocol error is `error`, not a throw. */
export interface ToolCall {
  name: string;
  ms: number;
  /** The tool said it failed (`isError: true`), or the call raised an MCP error. */
  isError: boolean;
  /** The JSON-RPC error, when the server answered with one instead of a result. */
  error?: { code: number; message: string };
  /** All text content joined with newlines. */
  text: string;
  structured?: unknown;
  /** Set when the tool declares an outputSchema: did the result honour it. */
  output?: { ok: boolean; detail: string };
  raw?: CallToolResult;
}

export interface Inspector {
  readonly serverInfo: Implementation | undefined;
  readonly protocolVersion: string | undefined;
  readonly capabilities: ServerCapabilities | undefined;
  readonly instructions: string | undefined;
  readonly config: ServerConfig;
  listTools(): Promise<Tool[]>;
  listResources(): Promise<Resource[]>;
  listResourceTemplates(): Promise<ResourceTemplate[]>;
  listPrompts(): Promise<Prompt[]>;
  callTool(name: string, args?: Record<string, unknown>, opts?: { timeoutMs?: number }): Promise<ToolCall>;
  readResource(uri: string): Promise<ReadResourceResult>;
  getPrompt(name: string, args?: Record<string, string>): Promise<GetPromptResult>;
  /** Lines the server wrote to stdout that were not JSON-RPC. Logs belong on stderr. */
  stdoutNoise(): string[];
  /** The last lines of the server's stderr. */
  stderr(): string;
  /** The server's process id, while it runs. */
  pid(): number | null;
  /** Has the server process gone away. */
  exited(): { code: number | null; signal: string | null } | undefined;
  close(): Promise<void>;
}

export interface ConnectOptions {
  handshakeTimeoutMs?: number;
  callTimeoutMs?: number;
}

/** Start the server over stdio and complete the MCP handshake. */
export async function connect(config: ServerConfig, opts: ConnectOptions = {}): Promise<Inspector> {
  const callTimeout = opts.callTimeoutMs ?? CALL_TIMEOUT_MS;
  const stderrLines: string[] = [];
  const noise: string[] = [];
  let exit: { code: number | null; signal: string | null } | undefined;
  let protocolVersion: string | undefined;

  const transport = new StdioClientTransport({
    command: config.command,
    args: config.args ?? [],
    env: { ...getDefaultEnvironment(), ...stringEnv(process.env), ...(config.env ?? {}) },
    cwd: config.cwd,
    stderr: "pipe",
  });
  const errStream = transport.stderr as PassThrough | null;
  let partial = "";
  errStream?.on("data", (chunk: Buffer) => {
    const lines = (partial + chunk.toString("utf8")).split("\n");
    partial = lines.pop() ?? "";
    for (const l of lines) pushCapped(stderrLines, l);
  });
  const tail = () => [...stderrLines, ...(partial ? [partial] : [])].slice(-STDERR_LINES).join("\n");

  // The SDK keeps the child process private; the exit code is worth reaching for.
  const start = transport.start.bind(transport);
  transport.start = async () => {
    await start();
    const child = (transport as unknown as { _process?: ChildProcess })._process;
    child?.once("exit", (code, signal) => (exit = { code, signal }));
  };
  // The client tells the transport which version was negotiated; stdio has no use for it, we do.
  (transport as unknown as { setProtocolVersion: (v: string) => void }).setProtocolVersion = (v) => {
    protocolVersion = v;
  };

  const client = new Client({ name: "mcp-inspect", version: "1.0.0" }, { capabilities: {} });
  client.onerror = (err) => {
    // A line on stdout that isn't JSON-RPC surfaces here as a parse error.
    if (err instanceof SyntaxError || err.name === "ZodError" || /JSON|Unexpected token/i.test(err.message)) {
      pushCapped(noise, err.message);
    }
  };

  const handshakeTimeout = opts.handshakeTimeoutMs ?? HANDSHAKE_TIMEOUT_MS;
  try {
    await client.connect(transport, { timeout: handshakeTimeout });
  } catch (e) {
    await client.close().catch(() => {});
    await settle();
    const why = exit
      ? `server exited (code ${exit.code ?? exit.signal}) before the handshake finished`
      : isTimeout(e)
        ? `handshake timed out after ${handshakeTimeout} ms`
        : `handshake failed: ${(e as Error).message}`;
    throw new ServerError(`${why} [${describe(config)}]`, tail());
  }

  const callOpts = (timeoutMs?: number) => ({ timeout: timeoutMs ?? callTimeout });
  const toolSchemas = new Map<string, Tool>();

  async function all<T, K extends string>(method: string, key: K): Promise<T[]> {
    const schema = page(key);
    const items: T[] = [];
    let cursor: string | undefined;
    do {
      const res = (await guard(() =>
        client.request({ method, params: cursor ? { cursor } : {} } as never, schema, callOpts()),
      )) as unknown as Record<K, T[]> & { nextCursor?: string };
      items.push(...res[key]);
      cursor = res.nextCursor;
    } while (cursor);
    return items;
  }

  /** Turn a closed connection into a ServerError that says why. */
  async function guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof McpError && e.code === -32000 /* ConnectionClosed */) {
        await settle();
        throw new ServerError(`server exited (code ${exit?.code ?? exit?.signal ?? "unknown"})`, tail());
      }
      throw e;
    }
  }

  const inspector: Inspector = {
    get serverInfo() {
      return client.getServerVersion();
    },
    get protocolVersion() {
      return protocolVersion;
    },
    get capabilities() {
      return client.getServerCapabilities();
    },
    get instructions() {
      return client.getInstructions();
    },
    config,

    async listTools() {
      const tools = await all<Tool, "tools">("tools/list", "tools");
      toolSchemas.clear();
      for (const t of tools) toolSchemas.set(t.name, t);
      return tools;
    },
    listResources: () => all<Resource, "resources">("resources/list", "resources"),
    listResourceTemplates: () => all<ResourceTemplate, "resourceTemplates">("resources/templates/list", "resourceTemplates"),
    listPrompts: () => all<Prompt, "prompts">("prompts/list", "prompts"),

    async callTool(name, args = {}, o = {}) {
      if (toolSchemas.size === 0) await inspector.listTools().catch(() => []);
      const started = performance.now();
      let raw: CallToolResult;
      try {
        // Not client.callTool: it throws on an output-schema mismatch, and we want to report it.
        raw = (await guard(() =>
          client.request(
            { method: "tools/call", params: { name, arguments: args } },
            CallToolResultSchema,
            callOpts(o.timeoutMs),
          ),
        )) as CallToolResult;
      } catch (e) {
        const ms = Math.round(performance.now() - started);
        if (e instanceof McpError) {
          if (isTimeout(e)) {
            return { name, ms, isError: true, error: { code: e.code, message: `timed out after ${o.timeoutMs ?? callTimeout} ms` }, text: "" };
          }
          return { name, ms, isError: true, error: { code: e.code, message: e.message }, text: "" };
        }
        throw e;
      }
      const ms = Math.round(performance.now() - started);
      const text = (raw.content ?? [])
        .filter((c): c is { type: "text"; text: string } => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      const call: ToolCall = { name, ms, isError: raw.isError === true, text, structured: raw.structuredContent, raw };
      const tool = toolSchemas.get(name);
      if (tool?.outputSchema && !call.isError) call.output = checkOutput(tool.outputSchema, raw.structuredContent);
      return call;
    },

    readResource: (uri) =>
      guard(() => client.request({ method: "resources/read", params: { uri } }, ReadResourceResultSchema, callOpts())),
    getPrompt: (name, args = {}) =>
      guard(() =>
        client.request({ method: "prompts/get", params: { name, arguments: args } }, GetPromptResultSchema, callOpts()),
      ),

    stdoutNoise: () => [...noise],
    stderr: tail,
    exited: () => exit,
    pid: () => transport.pid,
    close: async () => {
      await client.close().catch(() => {});
    },
  };
  return inspector;

  /** Let a dying process's exit event and last stderr arrive. */
  async function settle() {
    for (let i = 0; i < 20 && !exit; i++) await new Promise((r) => setTimeout(r, 10));
    await new Promise((r) => setTimeout(r, 20));
  }
}

function checkOutput(schema: unknown, structured: unknown): { ok: boolean; detail: string } {
  if (structured === undefined) {
    return { ok: false, detail: "declares an outputSchema but returned no structuredContent" };
  }
  const compiled = compileSchema(schema);
  if (!compiled.ok) return { ok: false, detail: `outputSchema does not compile: ${compiled.error}` };
  const valid = compiled.validate(structured);
  return valid.ok ? { ok: true, detail: "matches outputSchema" } : { ok: false, detail: `does not match outputSchema: ${valid.error}` };
}

function isTimeout(e: unknown): boolean {
  return e instanceof McpError && e.code === -32001; // RequestTimeout
}

function pushCapped(arr: string[], line: string) {
  arr.push(line);
  if (arr.length > 200) arr.shift();
}

function stringEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => typeof e[1] === "string"));
}

function describe(c: ServerConfig): string {
  return [c.command, ...(c.args ?? [])].join(" ");
}

#!/usr/bin/env -S npx tsx
/**
 * mcp-inspect: list, call and check an MCP server over stdio.
 *
 *   npx tsx <kit>/cli.ts list [tools|resources|prompts]
 *   npx tsx <kit>/cli.ts call <tool> '<json>' | @args.json  [--safe]
 *   npx tsx <kit>/cli.ts read <uri>
 *   npx tsx <kit>/cli.ts prompt <name> '<json>'
 *   npx tsx <kit>/cli.ts check
 *
 * Options: --server "<cmd>"  --config <path>  --json  --timeout <ms>  --safe
 * Exit: 0 all passed · 1 a check or call failed · 2 could not run
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { checkContract, type ContractReport } from "./contract.js";
import { ConfigError, loadConfig } from "./config.js";
import { connect, ServerError, type Inspector, type ToolCall } from "./engine.js";

export interface CliResult {
  code: 0 | 1 | 2;
  out: string;
  err: string;
}

const USAGE = `usage: mcp-inspect <list|call|read|prompt|check> [args] [--server "<cmd>"] [--config <path>] [--json] [--timeout <ms>] [--safe]`;

interface Parsed {
  command?: string;
  rest: string[];
  server?: string;
  config?: string;
  json: boolean;
  safe: boolean;
  timeout?: number;
}

export function parseArgs(argv: string[]): Parsed {
  const p: Parsed = { rest: [], json: false, safe: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--server") p.server = argv[++i];
    else if (a === "--config") p.config = argv[++i];
    else if (a === "--json") p.json = true;
    else if (a === "--safe") p.safe = true;
    else if (a === "--timeout") p.timeout = Number(argv[++i]);
    else if (!p.command) p.command = a;
    else p.rest.push(a);
  }
  return p;
}

/** Run one command. Never exits the process; main() does. */
export async function run(argv: string[], opts: { cwd?: string; color?: boolean } = {}): Promise<CliResult> {
  const p = parseArgs(argv);
  const paint = painter(opts.color ?? false);
  if (!p.command || !["list", "call", "read", "prompt", "check"].includes(p.command)) {
    return { code: 2, out: "", err: USAGE };
  }

  let inspector: Inspector | undefined;
  try {
    const config = loadConfig({ server: p.server, configPath: p.config, cwd: opts.cwd });
    if (p.command === "call" && p.safe && !(config.callable ?? []).includes(p.rest[0] ?? "")) {
      return {
        code: 2,
        out: "",
        err: `not run: ${p.rest[0]} is not in callable (mcp-inspect.json). --safe calls only tools listed there.`,
      };
    }
    inspector = await connect(config, { callTimeoutMs: p.timeout });

    switch (p.command) {
      case "list":
        return await list(inspector, p, paint);
      case "call": {
        const [name, argText] = p.rest;
        if (!name) return { code: 2, out: "", err: "usage: mcp-inspect call <tool> '<json>' | @args.json" };
        const call = await inspector.callTool(name, parseJson(argText ?? "{}"), { timeoutMs: p.timeout });
        const failed = call.isError || call.output?.ok === false;
        return { code: failed ? 1 : 0, out: p.json ? json(call) : formatCall(call, paint), err: "" };
      }
      case "read": {
        if (!p.rest[0]) return { code: 2, out: "", err: "usage: mcp-inspect read <uri>" };
        const res = await inspector.readResource(p.rest[0]);
        const text = res.contents.map((c) => ("text" in c ? c.text : `<${c.mimeType ?? "blob"}, base64>`)).join("\n");
        return { code: 0, out: p.json ? json(res) : text, err: "" };
      }
      case "prompt": {
        if (!p.rest[0]) return { code: 2, out: "", err: "usage: mcp-inspect prompt <name> '<json>'" };
        const res = await inspector.getPrompt(p.rest[0], parseJson(p.rest[1] ?? "{}") as Record<string, string>);
        const text = res.messages
          .map((m) => `${m.role}: ${m.content.type === "text" ? m.content.text : `<${m.content.type}>`}`)
          .join("\n");
        return { code: 0, out: p.json ? json(res) : text, err: "" };
      }
      case "check": {
        const report = await checkContract(inspector);
        return { code: report.ok ? 0 : 1, out: p.json ? json(report) : formatReport(report, paint), err: "" };
      }
    }
    return { code: 2, out: "", err: USAGE };
  } catch (e) {
    if (e instanceof ConfigError || e instanceof ServerError || e instanceof SyntaxError) {
      return { code: 2, out: "", err: (e as Error).message };
    }
    // An MCP error from read/prompt: the server answered, and said no.
    return { code: 1, out: "", err: (e as Error).message };
  } finally {
    await inspector?.close();
  }
}

async function list(inspector: Inspector, p: Parsed, paint: Paint): Promise<CliResult> {
  const what = p.rest[0];
  const caps = inspector.capabilities ?? {};
  const want = (k: string) => (!what || what === k) && k in caps;
  const tools = want("tools") ? await inspector.listTools() : [];
  const resources = want("resources") ? await inspector.listResources() : [];
  const templates = want("resources") ? await inspector.listResourceTemplates().catch(() => []) : [];
  const prompts = want("prompts") ? await inspector.listPrompts() : [];
  if (p.json) return { code: 0, out: json({ server: inspector.serverInfo, tools, resources, templates, prompts }), err: "" };

  const info = inspector.serverInfo;
  const out: string[] = [
    `${[info?.name ?? "?", info?.version].filter(Boolean).join(" ")} · protocol ${inspector.protocolVersion ?? "?"} · capabilities: ${Object.keys(caps).join(", ") || "none"}`,
  ];
  if (want("tools")) {
    out.push("", paint.bold(`TOOLS (${tools.length})`));
    for (const t of tools) {
      out.push(`  ${t.name.padEnd(18)} ${t.description ?? ""}`);
      const props = (t.inputSchema.properties ?? {}) as Record<string, { type?: string }>;
      const req = new Set(t.inputSchema.required ?? []);
      const args = Object.entries(props).map(([k, v]) => `${k}${req.has(k) ? "*" : ""} (${v.type ?? "any"})`);
      if (args.length) out.push(`  ${"".padEnd(18)} args: ${args.join(", ")}`);
    }
  }
  if (want("resources")) {
    out.push("", paint.bold(`RESOURCES (${resources.length + templates.length})`));
    for (const r of resources) out.push(`  ${r.uri.padEnd(18)} ${(r.name ?? "").padEnd(32)} ${r.mimeType ?? ""}`);
    for (const t of templates) out.push(`  ${t.uriTemplate.padEnd(18)} ${t.name ?? ""}`);
  }
  if (want("prompts")) {
    out.push("", paint.bold(`PROMPTS (${prompts.length})`));
    for (const pr of prompts) {
      const args = (pr.arguments ?? []).map((a) => `${a.name}${a.required ? "*" : ""}`).join(", ");
      out.push(`  ${pr.name.padEnd(18)} ${pr.description ?? ""}${args ? `  args: ${args}` : ""}`);
    }
  }
  return { code: 0, out: out.join("\n"), err: "" };
}

export function formatCall(call: ToolCall, paint: Paint = painter(false)): string {
  const failed = call.isError || call.output?.ok === false;
  const lines = [`${failed ? paint.red("✗") : paint.green("✓")} ${call.name}  (${call.ms} ms)`];
  if (call.error) lines.push(`  error:       MCP error ${call.error.code}: ${call.error.message}`);
  else if (call.isError) lines.push(`  isError:     true`);
  if (call.text) lines.push(`  text:        ${call.text.split("\n").join("\n               ")}`);
  if (call.structured !== undefined || call.output) {
    const mark = call.output ? `   ${call.output.ok ? paint.green("✓") : paint.red("✗")} ${call.output.detail}` : "";
    lines.push(`  structured:  ${call.structured === undefined ? "none" : JSON.stringify(call.structured)}${mark}`);
  }
  return lines.join("\n");
}

export function formatReport(r: ContractReport, paint: Paint = painter(false)): string {
  const mark = { pass: paint.green("✓"), fail: paint.red("✗"), skip: paint.dim("–") };
  const lines = [`CONTRACT  ${r.server}`];
  for (const l of r.lines) lines.push(`  ${mark[l.status]} ${l.id.padEnd(16)} ${l.detail}`);
  lines.push(`${r.passed} passed · ${r.failed} failed · ${r.skipped} skipped`);
  return lines.join("\n");
}

function parseJson(text: string): Record<string, unknown> {
  const src = text.startsWith("@") ? readFileSync(text.slice(1), "utf8") : text;
  try {
    return JSON.parse(src);
  } catch (e) {
    throw new SyntaxError(`args are not valid JSON: ${(e as Error).message}`);
  }
}

const json = (v: unknown) => JSON.stringify(v, null, 2);

type Paint = Record<"red" | "green" | "dim" | "bold", (s: string) => string>;
function painter(on: boolean): Paint {
  const wrap = (open: number, close: number) => (s: string) => (on ? `\x1b[${open}m${s}\x1b[${close}m` : s);
  return { red: wrap(31, 39), green: wrap(32, 39), dim: wrap(2, 22), bold: wrap(1, 22) };
}

async function main() {
  const r = await run(process.argv.slice(2), { color: process.stdout.isTTY === true });
  if (r.out) process.stdout.write(`${r.out}\n`);
  if (r.err) process.stderr.write(`${r.err}\n`);
  process.exitCode = r.code;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();

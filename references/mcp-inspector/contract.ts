import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { ServerError, type Inspector } from "./engine.js";
import { compileSchema } from "./schema.js";

export type CheckStatus = "pass" | "fail" | "skip";

export interface CheckLine {
  /** Stable id, e.g. "tool-schemas" or "bad-args". */
  id: string;
  status: CheckStatus;
  detail: string;
}

export interface ContractReport {
  server: string;
  lines: CheckLine[];
  passed: number;
  failed: number;
  skipped: number;
  ok: boolean;
}

/** A tool name no server should have, for the unknown-tool check. */
export const NO_SUCH_TOOL = "__mcp_inspect_no_such_tool__";

/**
 * Check what the server says about itself. Tools are called only when they are
 * in `callable`; everything else is listed and schema-checked, never called.
 */
export async function checkContract(
  inspector: Inspector,
  opts: { callable?: string[] } = {},
): Promise<ContractReport> {
  const callable = new Set(opts.callable ?? inspector.config.callable ?? []);
  const lines: CheckLine[] = [];
  const add = (id: string, status: CheckStatus, detail: string) => lines.push({ id, status, detail });

  // Handshake: connect() already proved it; report what was agreed.
  const info = inspector.serverInfo;
  add(
    "handshake",
    info && inspector.protocolVersion ? "pass" : "fail",
    info ? `protocol ${inspector.protocolVersion ?? "unknown"}` : "no serverInfo in the initialize result",
  );

  const noise = inspector.stdoutNoise();
  add(
    "stdout",
    noise.length ? "fail" : "pass",
    noise.length ? `non-JSON on stdout: logs belong on stderr (${noise.length} line(s))` : "only JSON-RPC on stdout",
  );

  // Capabilities against listings.
  const caps = inspector.capabilities ?? {};
  let tools: Tool[] = [];
  const listed: string[] = [];
  const capProblems: string[] = [];
  for (const [cap, list] of [
    ["tools", async () => (tools = await inspector.listTools())],
    ["resources", () => inspector.listResources()],
    ["prompts", () => inspector.listPrompts()],
  ] as const) {
    if (!(cap in caps)) continue;
    try {
      await list();
      listed.push(cap);
    } catch (e) {
      if (e instanceof ServerError) throw e;
      capProblems.push(`${cap} declared but ${cap}/list failed: ${(e as Error).message}`);
    }
  }
  add(
    "capabilities",
    capProblems.length ? "fail" : "pass",
    capProblems.length ? capProblems.join("; ") : `${listed.join(", ") || "nothing"} declared and listed`,
  );

  // Tools: names, descriptions, input schemas.
  if ("tools" in caps) {
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const t of tools) {
      if (seen.has(t.name)) problems.push(`${t.name}: name listed twice`);
      seen.add(t.name);
      if (!t.description?.trim()) problems.push(`${t.name}: no description`);
      const c = compileSchema(t.inputSchema);
      if (!c.ok) problems.push(`${t.name}: inputSchema does not compile: ${c.error}`);
      else if ((t.inputSchema as { type?: unknown }).type !== "object") problems.push(`${t.name}: inputSchema is not type: object`);
    }
    add(
      "tool-schemas",
      problems.length ? "fail" : "pass",
      problems.length ? problems.join("; ") : `${tools.length} of ${tools.length} compile, type: object`,
    );

    const withOutput = tools.filter((t) => t.outputSchema);
    const outProblems = withOutput.flatMap((t) => {
      const c = compileSchema(t.outputSchema);
      if (!c.ok) return [`${t.name}: outputSchema does not compile: ${c.error}`];
      const type = (t.outputSchema as { type?: unknown }).type;
      return type === "object" ? [] : [`${t.name}: outputSchema has "type": ${JSON.stringify(type)}, must be "object"`];
    });
    if (withOutput.length === 0) add("output-schemas", "skip", "no tool declares an outputSchema");
    else
      add(
        "output-schemas",
        outProblems.length ? "fail" : "pass",
        outProblems.length ? outProblems.join("; ") : `${withOutput.length} of ${withOutput.length} compile`,
      );

    // Unknown tool: must be an MCP error or isError, never a success.
    const unknown = await inspector.callTool(NO_SUCH_TOOL, {});
    add(
      "unknown-tool",
      unknown.isError ? "pass" : "fail",
      unknown.error
        ? `MCP error ${unknown.error.code}`
        : unknown.isError
          ? "isError result"
          : `a call to a tool that does not exist succeeded: ${truncate(unknown.text)}`,
    );

    // Bad args: leave out the required fields; only for callable tools.
    for (const t of tools) {
      const required = ((t.inputSchema as { required?: unknown }).required ?? []) as string[];
      if (!callable.has(t.name)) {
        add("bad-args", "skip", `${t.name} is not in callable`);
        continue;
      }
      if (!Array.isArray(required) || required.length === 0) {
        add("bad-args", "skip", `${t.name} has no required fields`);
        continue;
      }
      const r = await inspector.callTool(t.name, {});
      add(
        "bad-args",
        r.isError ? "pass" : "fail",
        r.isError
          ? `${t.name} without ${required.join(", ")} → ${r.error ? `MCP error ${r.error.code}` : "isError"}`
          : `${t.name} without ${required.join(", ")} succeeded; it should be rejected`,
      );
    }
  }

  if ("resources" in caps) {
    const problems: string[] = [];
    for (const r of await inspector.listResources()) {
      if (!r.name) problems.push(`${r.uri}: no name`);
      if (!URL.canParse(r.uri)) problems.push(`${r.uri}: not a valid URI`);
    }
    let templates: Awaited<ReturnType<Inspector["listResourceTemplates"]>> = [];
    try {
      templates = await inspector.listResourceTemplates();
    } catch {
      // resources/templates/list is optional for a server with no templates.
    }
    for (const t of templates) {
      if (!t.name) problems.push(`${t.uriTemplate}: no name`);
      if (!validTemplate(t.uriTemplate)) problems.push(`${t.uriTemplate}: not a valid URI template`);
    }
    add("resources", problems.length ? "fail" : "pass", problems.length ? problems.join("; ") : "names and URIs valid");
  }

  if ("prompts" in caps) {
    const problems: string[] = [];
    for (const p of await inspector.listPrompts()) {
      for (const a of p.arguments ?? []) if (!a.name) problems.push(`${p.name}: an argument has no name`);
    }
    add("prompts", problems.length ? "fail" : "pass", problems.length ? problems.join("; ") : "arguments well-formed");
  }

  const count = (s: CheckStatus) => lines.filter((l) => l.status === s).length;
  const failed = count("fail");
  return {
    server: info ? [info.name, info.version].filter(Boolean).join(" ") : "unknown server",
    lines,
    passed: count("pass"),
    failed,
    skipped: count("skip"),
    ok: failed === 0,
  };
}

function validTemplate(t: string): boolean {
  let depth = 0;
  for (const ch of t) {
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    if (depth < 0 || depth > 1) return false;
  }
  return depth === 0 && URL.canParse(t.replace(/\{[^}]*\}/g, "x"));
}

function truncate(s: string, n = 80): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

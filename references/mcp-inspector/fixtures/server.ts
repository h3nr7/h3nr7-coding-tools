/**
 * A stdio MCP server for the kit's own specs. Correct by default; FAULT picks
 * one thing to get wrong. CALL_LOG names a file that gets one line per tool
 * call received, so a spec can prove what was (not) called.
 *
 *   FAULT=bad-input-schema      echo's inputSchema does not compile
 *   FAULT=bad-output-schema     add's outputSchema has "type": "obj"
 *   FAULT=no-structured         add declares an outputSchema, returns no structuredContent
 *   FAULT=wrong-structured      add returns structuredContent that breaks its outputSchema
 *   FAULT=stdout-logs           writes a log line to stdout before serving
 *   FAULT=accepts-bad-args      echo succeeds without its required field
 *   FAULT=accepts-unknown-tool  an unknown tool name succeeds
 *   FAULT=crash-on-call         exits with code 3 on any tools/call
 *   FAULT=hang-handshake        never answers initialize
 *   FAULT=slow-call             echo takes 5 s
 *   FAULT=paged                 lists tools one per page
 */
import { appendFileSync } from "node:fs";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const FAULT = process.env.FAULT ?? "";
const log = (name: string) => process.env.CALL_LOG && appendFileSync(process.env.CALL_LOG, `${name}\n`);

const tools = [
  {
    name: "echo",
    description: "Say the text back",
    inputSchema:
      FAULT === "bad-input-schema"
        ? { type: "object", properties: { text: { type: "strin" } } }
        : { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
  },
  {
    name: "add",
    description: "Add two numbers",
    inputSchema: {
      type: "object",
      properties: { a: { type: "number" }, b: { type: "number" } },
      required: ["a", "b"],
    },
    outputSchema:
      FAULT === "bad-output-schema"
        ? { type: "obj", properties: { sum: { type: "number" } } }
        : { type: "object", properties: { sum: { type: "number" } }, required: ["sum"] },
  },
];

const server = new Server(
  { name: "fixture", version: "1.0.0" },
  { capabilities: { tools: {}, resources: {}, prompts: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async (req) => {
  if (FAULT !== "paged") return { tools };
  const i = Number(req.params?.cursor ?? 0);
  return { tools: [tools[i]], ...(i + 1 < tools.length ? { nextCursor: String(i + 1) } : {}) };
});

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args = {} } = req.params;
  log(name);
  if (FAULT === "crash-on-call") {
    process.stderr.write("fixture: crashing on purpose\n");
    process.exit(3);
  }
  if (name === "echo") {
    if (FAULT === "slow-call") await new Promise((r) => setTimeout(r, 5000));
    if (typeof args.text !== "string" && FAULT !== "accepts-bad-args") {
      return { isError: true, content: [{ type: "text", text: "text is required" }] };
    }
    return { content: [{ type: "text", text: String(args.text ?? "") }] };
  }
  if (name === "add") {
    const sum = Number(args.a) + Number(args.b);
    if (Number.isNaN(sum)) return { isError: true, content: [{ type: "text", text: "a and b are required" }] };
    const text = [{ type: "text" as const, text: String(sum) }];
    if (FAULT === "no-structured") return { content: text };
    if (FAULT === "wrong-structured") return { content: text, structuredContent: { sum: String(sum) } };
    return { content: text, structuredContent: { sum } };
  }
  if (FAULT === "accepts-unknown-tool") return { content: [{ type: "text", text: "ok" }] };
  throw new McpError(-32602, `Unknown tool: ${name}`);
});

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [{ uri: "fixture://greeting", name: "Greeting", mimeType: "text/plain" }],
}));
server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({
  resourceTemplates: [{ uriTemplate: "fixture://items/{id}", name: "Item" }],
}));
server.setRequestHandler(ReadResourceRequestSchema, async (req) => ({
  contents: [{ uri: req.params.uri, mimeType: "text/plain", text: `read ${req.params.uri}` }],
}));
server.setRequestHandler(ListPromptsRequestSchema, async () => ({
  prompts: [{ name: "greet", description: "Greet someone", arguments: [{ name: "who", required: true }] }],
}));
server.setRequestHandler(GetPromptRequestSchema, async (req) => ({
  messages: [{ role: "user", content: { type: "text", text: `Hello, ${req.params.arguments?.who}` } }],
}));

if (FAULT === "stdout-logs") process.stdout.write("fixture starting up\n");
if (FAULT === "hang-handshake") {
  process.stderr.write("fixture: never answering\n");
  setInterval(() => {}, 1000);
} else {
  await server.connect(new StdioServerTransport());
}

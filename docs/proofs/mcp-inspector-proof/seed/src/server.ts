import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

interface Note {
  id: string;
  title: string;
  body: string;
}

const notes = new Map<string, Note>([
  ["n1", { id: "n1", title: "Groceries", body: "eggs, flour, milk" }],
  ["n2", { id: "n2", title: "Ideas", body: "an inspector for MCP servers" }],
]);
let next = 3;

const server = new McpServer({ name: "notes-mcp", version: "0.1.0" });

server.registerTool(
  "get_note",
  {
    description: "Read a note by its id",
    inputSchema: { id: z.string() },
    outputSchema: { id: z.string(), title: z.string(), body: z.string() },
  },
  async ({ id }) => {
    const note = notes.get(id);
    if (!note) {
      return {
        content: [{ type: "text", text: JSON.stringify({ status: "not_found" }) }],
        structuredContent: { id, title: "", body: "" },
      };
    }
    return { content: [{ type: "text", text: `${note.title}\n${note.body}` }], structuredContent: { ...note } };
  },
);

server.registerTool(
  "add_note",
  {
    inputSchema: { title: z.string(), body: z.string() },
  },
  async ({ title, body }) => {
    const id = `n${next++}`;
    notes.set(id, { id, title, body });
    return { content: [{ type: "text", text: id }] };
  },
);

server.registerResource("all-notes", "notes://all", { mimeType: "application/json" }, async (uri) => ({
  contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify([...notes.values()]) }],
}));

await server.connect(new StdioServerTransport());

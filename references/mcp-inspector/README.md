# mcp-inspector

An inspector for an MCP server that runs over stdio: list what it offers,
call its tools, read its resources, get its prompts, and check its
contract. One engine serves three modes: you in the terminal (the
`mcp-inspect` CLI), Claude's own checks (the same CLI with `--json`), and
CI e2e tests (the vitest helpers). Point it at the server with
`mcp-inspect.json`.

**The server can be in any language.** The kit only starts it and speaks
MCP over its stdin and stdout, so a server in TypeScript, Python, Go,
Rust or anything else works the same way. **The kit itself is always
TypeScript on Node**: in a Node project it is copied in beside the code;
in any other project it lives in its own folder with its own
`package.json` (see "In a project that isn't Node" below).

## What it is

The folder:

```
mcp-inspector/
  engine.ts          connect over stdio · list · call · read · prompt
  contract.ts        checkContract(): one ✓/✗/– line per check
  schema.ts          JSON Schema compile and validate (ajv, 2020-12 and draft-07)
  config.ts          mcp-inspect.json and --server
  cli.ts             mcp-inspect
  vitest.ts          useServer, expectContract, expectToolResult, expectToolError
  index.ts           the barrel (no vitest import)
  *.spec.ts          the kit's own specs
  fixtures/          a stdio server with switchable faults, for the specs
```

**The engine.** `connect(config)` spawns the server, completes the MCP
handshake (10 s timeout) and returns an `Inspector`. Listings follow
`nextCursor` and are parsed loosely, so one malformed tool is reported by
name instead of failing the whole page. `callTool(name, args)` never
throws for an MCP error or `isError`: it returns
`{ isError, error?, text, structured, output?, ms }`, and when the tool
declares an `outputSchema`, `output` says whether the result honoured it.
Args are sent as given: the client never validates them first, so the
server's own validation is what gets tested. A call times out after 30 s.
A server that dies or never answers raises `ServerError`, with the exit
code and the last 20 lines of its stderr. `close()` stops the process.

**The contract.** `checkContract(inspector, { callable })`:

| Check | Passes when |
|---|---|
| `handshake` | the server reports `serverInfo` and a protocol version |
| `stdout` | nothing but JSON-RPC came out on stdout (logs belong on stderr) |
| `capabilities` | every capability declared (`tools`, `resources`, `prompts`) lists |
| `tool-schemas` | names are unique, each tool has a description, each `inputSchema` compiles and is `type: "object"` |
| `output-schemas` | each `outputSchema` compiles and is `type: "object"` (skipped when none) |
| `unknown-tool` | a call to a tool that doesn't exist gets an MCP error or `isError` |
| `bad-args` | per tool in `callable` with required fields: a call without them is rejected |
| `resources` | resources have a name and a valid URI; templates a name and a valid `uriTemplate` |
| `prompts` | every prompt argument has a name |

**Side effects: `callable`.** `check` and `expectContract` call only the
tools listed in `callable`; every other tool is listed and schema-checked
and its `bad-args` line is skipped. The only call made to anything else
is the unknown-tool check, to a name no server has. Missing `callable`
means none. `mcp-inspect call` calls whatever you name, unless you pass
`--safe`, which refuses tools outside `callable` (exit 2): that is the
form Claude and plan criteria use.

## Dependencies

| Package | Range | Kind |
|---|---|---|
| `@modelcontextprotocol/sdk` | `^1.32.3` | dev dependency |
| `ajv` | `^8.20.0` | dev dependency |
| `zod` | `^4.0.0` | dev dependency |
| `tsx` | `^4.23.0` | dev dependency |
| `vitest` | `^5.1.0` | dev dependency |

All dev dependencies: the inspector tests the server, it doesn't ship
with it. A Node project whose server already depends on the SDK or zod
keeps its own range. `vitest` is needed for `vitest.ts` and the kit's
specs; a Node project on Jest can still use the CLI, and its e2e tests
need vitest added (the `mcp-inspector` skill offers that). In a project
that isn't Node, these go in the kit's own `package.json`.

## What to wire

1. Create `mcp-inspect.json` in the project root, saying how the server
   starts and which tools are safe to call. The kit finds it by looking
   in the working directory and then each folder above it, and starts
   the server in the file's folder (or in its `cwd`, relative to the
   file):

   ```json
   {
     "command": "npx",
     "args": ["tsx", "src/server.ts"],
     "env": { "LOG_LEVEL": "error" },
     "callable": ["job_document"]
   }
   ```

   Any command that starts a stdio server will do:

   ```json
   { "command": "uv", "args": ["run", "server.py"], "callable": [] }
   { "command": "python", "args": ["-m", "notes_mcp"], "callable": [] }
   { "command": "go", "args": ["run", "./cmd/server"], "callable": [] }
   { "command": "./target/release/notes-mcp", "callable": [] }
   ```

   `cwd` (relative to the file) is optional. Only put a tool in
   `callable` if calling it with test input, or with no input, can't
   start real work or write real data.

2. Run the CLI with tsx. A script saves typing:

   ```json
   "scripts": { "mcp:inspect": "tsx src/mcp-inspector/cli.ts" }
   ```

   ```bash
   npx tsx src/mcp-inspector/cli.ts list
   npx tsx src/mcp-inspector/cli.ts call echo '{"text":"hi"}'
   npx tsx src/mcp-inspector/cli.ts call echo @args.json
   npx tsx src/mcp-inspector/cli.ts read fixture://greeting
   npx tsx src/mcp-inspector/cli.ts prompt greet '{"who":"Ada"}'
   npx tsx src/mcp-inspector/cli.ts check
   ```

   Options: `--server "<cmd>"` (wins over `mcp-inspect.json`, keeps its
   `env` and `callable`), `--config <path>`, `--json`, `--timeout <ms>`,
   `--safe`. Exit 0 when everything passed, 1 when a check or call
   failed, 2 when it could not run.

3. For CI, write e2e tests with the helpers. Name them `*.e2e.spec.ts`
   so they can run apart from unit tests:

   ```ts
   import { describe, it } from "vitest";
   import { expectContract, expectToolError, expectToolResult, useServer } from "./mcp-inspector/vitest";

   describe("job-runner MCP", { timeout: 30_000 }, () => {
     const server = useServer(); // reads mcp-inspect.json

     it("keeps its contract", () => expectContract(server.inspector));
     it("reads a finished job", async () => {
       const call = await expectToolResult(server.inspector, "job_document", { job_id: "seeded-job" });
       // assert on call.text or call.structured
     });
     it("rejects an unknown job", () => expectToolError(server.inspector, "job_document", { job_id: "nope" }));
   });
   ```

   CI runs them with `npx vitest run e2e` (or the project's own test
   script).

4. The kit's own specs run under vitest. They start the
   fixture server with `tsx`, so nothing else is needed; exclude
   `**/mcp-inspector/**` from the test run if they aren't wanted.

## In a project that isn't Node

The server stays as it is. The kit goes in a folder of its own, with its
own `package.json`, so Node never touches the project's own tooling:

```
<repo>/
  mcp-inspect.json            how the server starts, which tools are callable
  server.py                   the server, in its own language
  tools/mcp-inspector/        the kit, copied whole
    package.json              below
    e2e/mcp.e2e.spec.ts       the CI e2e tests, if wanted
```

`tools/mcp-inspector/package.json`:

```json
{
  "name": "mcp-inspector",
  "private": true,
  "type": "module",
  "scripts": {
    "inspect": "tsx cli.ts",
    "e2e": "vitest run e2e"
  },
  "devDependencies": {
    "@modelcontextprotocol/sdk": "^1.32.3",
    "ajv": "^8.20.0",
    "zod": "^4.0.0",
    "tsx": "^4.23.0",
    "vitest": "^5.1.0",
    "@types/node": "^22.0.0",
    "typescript": "^5.9.0"
  }
}
```

Ignore `tools/mcp-inspector/node_modules` in the project's `.gitignore`.
Then, from the repo root:

```bash
pnpm --dir tools/mcp-inspector install
pnpm --silent --dir tools/mcp-inspector inspect check
pnpm --silent --dir tools/mcp-inspector inspect call get_note '{"id":"n1"}'
pnpm --dir tools/mcp-inspector e2e
```

(`npm --prefix tools/mcp-inspector run inspect -- check` works the same
way.) The CLI runs inside the kit's folder and finds `mcp-inspect.json`
at the root by looking upwards; the server starts at the root. In the
e2e specs, import the helpers from `../vitest`.

CI needs Node (22 or later) installed alongside the server's own
runtime, an install in `tools/mcp-inspector`, and the `e2e` script. The
e2e tests run apart from the project's own tests (pytest, `go test`).

## Taken from

Written for h3nr7-coding-tools on 2026-12-18. Written against
`@modelcontextprotocol/sdk` 1.32.3 and proved on it, with ajv 8.20,
zod 4.6, tsx 4.23 and vitest 5.1 on Node 22. Proved against a TypeScript
server (`McpServer`, SDK 1.32.3) and a Python one (`MCPServer`, the
`mcp` package 2.3.0). The protocol version it
negotiates is the SDK's latest (2025-11-25 on 1.32.3).

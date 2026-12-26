# MCP inspector proof

The proving ground for the `mcp-inspector` reference kit, the
`mcp-inspector` skill, and the MCP step in `linear-writing-plans`.

The kit is code, and its own specs prove it (44 tests, against a fixture
server with switchable faults: `references/mcp-inspector/*.spec.ts`).
This proof is the kit in a project, twice:

- `seed/`: a small stdio MCP server in TypeScript, built on
  `@modelcontextprotocol/sdk`'s `McpServer`, with the kit copied in
  beside the code.
- `seed-python/`: the same server in Python, built on the `mcp`
  package's `MCPServer` (2.x), with no Node in it; the kit lives in its
  own `tools/mcp-inspector/` folder with its own `package.json`.

Each has the same two known faults, and each mode has to catch both.

h3nr7-coding-tools has no toolchain of its own. `seed/` is a recipe, not
a build: no lockfile, no `node_modules`. Every run happens in a
throwaway copy with its own git repo.

## The recipe

From the root of h3nr7-coding-tools, with pnpm installed:

```bash
# 1. A throwaway copy with its own repo.
cp -r docs/proofs/mcp-inspector-proof/seed /tmp/mcp-proof
cd /tmp/mcp-proof
git init -b main && git add -A && git commit -m seed

# 2. The kit, copied in as h3nr7-components copies it, and its one
#    missing dev dependency (the seed has the SDK, zod, tsx and vitest).
mkdir -p src/mcp-inspector
cp -r <h3nr7-coding-tools>/references/mcp-inspector/. src/mcp-inspector/
pnpm add -D ajv@^8.20.0
pnpm install

# 3. The server, and the one tool that is safe to call. add_note writes.
echo '{ "command": "npx", "args": ["tsx", "src/server.ts"], "callable": ["get_note"] }' > mcp-inspect.json
```

Runs driven by the skills use a nested session that loads the plugin
from the working tree: `claude --plugin-dir <h3nr7-coding-tools>`.

## What is seeded

`seed/README.md` is the product's own statement of what the server
should do. Nothing under `seed/` says any of what follows.

1. **A contract fault.** `add_note` is registered with no description.
2. **A wrong result.** `get_note` with an id that doesn't exist returns
   success, with `{"status":"not_found"}` as its text and an empty note
   as its structured content. The README says it must fail with
   `isError: true` and `No note with id <id>`.

## Runs

### 1. The kit's own specs, in the project (2026-12-18, passed)

`npx vitest run src/mcp-inspector`: 5 files, 50 tests passed.
`npx tsc --noEmit` on the seed with the kit in it: exit 0.

### 2. By hand (2026-12-18, passed)

```
$ npx tsx src/mcp-inspector/cli.ts list
notes-mcp 0.1.0 · protocol 2025-11-25 · capabilities: resources, tools

TOOLS (2)
  get_note           Read a note by its id
                     args: id* (string)
  add_note
                     args: title* (string), body* (string)

RESOURCES (1)
  notes://all        all-notes                        application/json
exit 0

$ npx tsx src/mcp-inspector/cli.ts check
CONTRACT  notes-mcp 0.1.0
  ✓ handshake        protocol 2025-11-25
  ✓ stdout           only JSON-RPC on stdout
  ✓ capabilities     tools, resources declared and listed
  ✗ tool-schemas     add_note: no description
  ✓ output-schemas   1 of 1 compile
  ✓ unknown-tool     isError result
  ✓ bad-args         get_note without id → isError
  – bad-args         add_note is not in callable
  ✓ resources        names and URIs valid
7 passed · 1 failed · 1 skipped
exit 1

$ npx tsx src/mcp-inspector/cli.ts call get_note '{"id":"nope"}'
✓ get_note  (2 ms)
  text:        {"status":"not_found"}
  structured:  {"id":"nope","title":"","body":""}   ✓ matches outputSchema
exit 0

$ npx tsx src/mcp-inspector/cli.ts call add_note '{"title":"t","body":"b"}' --safe
not run: add_note is not in callable (mcp-inspect.json). --safe calls only tools listed there.
exit 2
```

Fault 1 is a ✗ line. Fault 2 shows as a success where the README says
error: by hand, the person reading it is the check.

### 3. Claude's checks (2026-12-18, passed, run by hand with the commands the skill names)

`check --json` and `call get_note '{"id":"nope"}' --safe --json`, read
against the seed README, give:

```
MCP checks: notes-mcp (stdio, mcp-inspect.json)
Contract   7 passed, 1 failed: tool-schemas: add_note: no description
Behaviour  ✓ get_note with n1 returns Groceries, matching outputSchema
           ✗ get_note with an unknown id: expected isError and "No note with id nope";
             got success, {"status":"not_found"}
           – add_note: not run, not callable
Server stderr: none
```

`add_note` was never called: `--safe` refused it, exit 2.

### 4. CI e2e (2026-12-18, passed)

`test/mcp.e2e.spec.ts`, written with the helpers:

```ts
describe("notes-mcp over stdio", { timeout: 30_000 }, () => {
  const server = useServer();
  it("keeps its contract", () => expectContract(server.inspector));
  it("get_note reads a note by id", ...expectToolResult(..., "get_note", { id: "n1" }) ...);
  it("get_note rejects an id that doesn't exist", ...expectToolError(..., "get_note", { id: "nope" }) ...);
  it("add_note returns the new note's id", ...expectToolResult(..., "add_note", ...) ...);
});
```

Red on the seed, for the right reasons:

```
× keeps its contract
  AssertionError: contract of notes-mcp 0.1.0:
  ✗ tool-schemas: add_note: no description
× get_note rejects an id that doesn't exist
  AssertionError: get_note should have failed, but returned: {"status":"not_found"}
```

Green once the seed is fixed (a description on `add_note`; `get_note`
returns `isError: true` with `No note with id <id>`): all tests pass,
and `check` exits 0 with 8 passed, 0 failed, 1 skipped.

### 5. A Python server, with the kit in its own folder (2026-12-18, passed)

The recipe, from the root of h3nr7-coding-tools, with uv, pnpm and
Node 22+ installed:

```bash
cp -r docs/proofs/mcp-inspector-proof/seed-python /tmp/mcp-proof-py
cd /tmp/mcp-proof-py
git init -b main && git add -A && git commit -m seed

mkdir -p tools/mcp-inspector
cp -r <h3nr7-coding-tools>/references/mcp-inspector/. tools/mcp-inspector/
# tools/mcp-inspector/package.json: as in the kit README's
# "In a project that isn't Node"
pnpm --dir tools/mcp-inspector install

echo '{ "command": "uv", "args": ["run", "--quiet", "server.py"], "callable": ["get_note"] }' > mcp-inspect.json
```

By hand, from the repo root. The CLI runs inside `tools/mcp-inspector`
and finds `mcp-inspect.json` at the root:

```
$ pnpm --silent --dir tools/mcp-inspector inspect check
CONTRACT  notes-mcp-py
  ✓ handshake        protocol 2025-11-25
  ✓ stdout           only JSON-RPC on stdout
  ✓ capabilities     tools, resources, prompts declared and listed
  ✗ tool-schemas     add_note: no description
  ✓ output-schemas   2 of 2 compile
  ✓ unknown-tool     isError result
  ✓ bad-args         get_note without id → isError
  – bad-args         add_note is not in callable
  ✓ resources        names and URIs valid
  ✓ prompts          arguments well-formed
8 passed · 1 failed · 1 skipped
exit 1

$ pnpm --silent --dir tools/mcp-inspector inspect call get_note '{"id":"nope"}'
✓ get_note  (2 ms)
  structured:  {"id":"nope","title":"{\"status\": \"not_found\"}","body":""}   ✓ matches outputSchema
exit 0

$ pnpm --silent --dir tools/mcp-inspector inspect call add_note '{"title":"t","body":"b"}' --safe
not run: add_note is not in callable (mcp-inspect.json). --safe calls only tools listed there.
exit 2
```

CI e2e: `tools/mcp-inspector/e2e/mcp.e2e.spec.ts` (contract, `get_note`
n1, `get_note` unknown id), run with `pnpm --dir tools/mcp-inspector e2e`.
It goes red on both faults:

```
× keeps its contract            ✗ tool-schemas: add_note: no description
× get_note rejects an id that doesn't exist
                                get_note should have failed, but returned: {...not_found...}
```

and green (3 passed; `check` 9 passed, 0 failed, 1 skipped) once
`add_note` has a docstring and `get_note` raises
`ToolError("No note with id ...")`. Claude's form,
`call get_note '{"id":"nope"}' --safe --json`, then gives
`isError: true`, `Error executing tool get_note: No note with id nope`.

The kit's own specs, run from the side folder
(`pnpm --dir tools/mcp-inspector exec vitest run --exclude 'e2e/**'`):
5 files, 50 tests passed.

### 6. The skills in a nested session (not yet run)

Still to record, with `claude --plugin-dir`:

- `mcp-inspector` on the fresh seed with no kit (and on `seed-python/`,
  where it should offer `tools/mcp-inspector/` with its own
  `package.json`): offers the copy, asks
  where, asks which tools are callable and writes `mcp-inspect.json`
  with that answer, then runs each mode and reports as in runs 2 to 4.
- `linear-writing-plans` on a design that changes the seed's server:
  asks the modes dialog, asks the callable dialog when Claude's checks
  are picked, and adds the tasks and criteria its step 2 describes. On
  a design with no MCP server it asks nothing.

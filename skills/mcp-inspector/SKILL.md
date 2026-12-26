---
name: mcp-inspector
description: "Use this to inspect or test an MCP server a project is building, over stdio: list its tools, resources and prompts, call them, check its contract, or add end-to-end tests for it (\"inspect this MCP server\", \"check the MCP tools\", \"add MCP e2e tests\", \"does the server's schema hold up\"). It copies the plugin's mcp-inspector reference kit into the project if it isn't there, writes mcp-inspect.json with the user's answer on which tools are safe to call, then runs the modes picked: commands for the user to run by hand, Claude's own checks with a pass/fail report, or vitest e2e tests in *.e2e.spec.ts for CI. The server can be in any language (TypeScript, Python, Go, Rust) as long as it runs over stdio; the kit itself is always TypeScript on Node, copied beside the code in a Node project and into its own tools/mcp-inspector folder in any other. linear-writing-plans adds the same work to a plan when a design involves an MCP server."
---

# MCP Inspector

Inspect and test an MCP server the project is building, with the
plugin's `mcp-inspector` kit: one engine behind three modes, so the user,
Claude and CI all see the same results.

- **By hand:** `mcp-inspect` commands the user runs in the terminal.
- **Claude's checks:** Claude runs `check` and the tool calls, and
  reports what passed and failed.
- **CI e2e:** vitest tests in the project, `*.e2e.spec.ts`, that CI runs.

The kit is `<skill base>/../../references/mcp-inspector/`. Its README is
the manual: the checks, the CLI, the helpers, and the layout for a
project that isn't Node. Read it before step 2.

**Any server language, one kit language.** The kit starts the server
and speaks MCP over its stdio, so the server can be written in anything.
The kit itself is TypeScript and always runs on Node:

- **Node project** (a `package.json` at the root): the kit is copied in
  beside the code, and the project's own dependencies and vitest serve
  it. Commands: `npx tsx <kit>/cli.ts <command>`.
- **Any other project** (Python, Go, Rust, ...): the kit goes in its own
  folder, `tools/mcp-inspector/` unless the user says otherwise, with
  its own `package.json`, and Node never touches the project's tooling.
  Commands, from the repo root:
  `pnpm --silent --dir tools/mcp-inspector inspect <command>` (or the
  `npm --prefix` form). Below, `mcp-inspect <command>` means whichever
  form the project uses.

Node 22 or later must be installed either way. If `node --version`
fails or is older, say so and stop.

## Rules

- Call only tools in `callable`. When Claude runs a call itself, it uses
  `--safe`, which refuses anything else. The user can call anything by
  hand; Claude can't.
- Never fill in `callable` yourself. Which tools are safe to call is the
  user's answer, every time.
- Never edit the kit inside the plugin. Changes belong in the copy.
- Never update a project's copy of the kit by yourself. Say it is older
  and leave it.
- Never edit the project's CI configuration. Say how CI runs the tests.
- Covered: a server in any language that runs over stdio. A server
  that only runs over HTTP or SSE isn't covered: say so and stop. Don't
  half-run.

## The steps

Work through these in order. If you have a task or todo tool, create a
task for each when you start.

## 1. Find the server

Read the project's manifest (`package.json`, `pyproject.toml`,
`go.mod`, `Cargo.toml`, ...) and the source for the server: an MCP
server library (`@modelcontextprotocol/sdk`, Python's `mcp`, a Go or
Rust SDK) and a stdio transport (`StdioServerTransport`, `run()` with
the stdio default, `mcp.NewStdioTransport`, ...). Note the command that
starts it: a script, a `bin`, `uv run server.py`, `python -m <pkg>`,
`go run ./cmd/server`, a built binary.

Note too whether the project is Node (a `package.json` at the root):
that decides where the kit goes in step 2.

If the server runs only over HTTP or SSE, say so in one line: this kit
covers stdio servers. Stop.

**Gate:** a stdio server, the command that starts it, and whether the
project is Node.

## 2. The kit

Look for a copy: a folder holding `engine.ts`, `contract.ts` and `cli.ts`
whose README starts `# mcp-inspector`. Search outside `node_modules`.

- **Found:** compare the "Taken from" line of its README with the
  plugin's. If the plugin's kit is newer, say so; don't update it.
- **Not found:** offer to copy it in, in a dialog. On a no, stop: none
  of the modes run without it. On a yes:
  - **Node project:** follow the `h3nr7-components` skill's steps 2 to 4
    for the reference `mcp-inspector`: ask where it goes, copy the
    folder whole, add the dev dependencies the project is missing.
  - **Any other project:** ask where it goes, offering
    `tools/mcp-inspector/`. Copy the folder whole, write its
    `package.json` from the kit README's "In a project that isn't Node"
    section, add `<folder>/node_modules` to the project's `.gitignore`,
    and install in that folder with pnpm (npm if pnpm isn't installed).
    Say what was installed and where. Never add a `package.json` at the
    project root.

**Gate:** the kit's path in this project.

## 3. mcp-inspect.json

Look for `mcp-inspect.json` in the project root.

- **Found:** read it. Run `mcp-inspect list`; if it exits 2,
  show the error (it carries the server's stderr) and stop.
- **Not found:** propose one for the project root from step 1, with
  `command`, `args` and any `env` the server needs to start (read it
  from the server's code or `.env.example`; never copy a secret's
  value). The server starts in the file's folder. Then ask, in a
  multi-select dialog, which tools are safe to call with test input: the
  tools the server registers as options, none ticked, with a line saying
  what being callable means (`check` will call it with missing arguments,
  and Claude may call it). Write the file with that answer as
  `callable`, an empty list if none. Run `list`.

**Gate:** `list` exits 0 and shows the server's tools.

## 4. Pick the modes

If the request or the plan already says which modes, use those. Else
ask in one multi-select dialog: by hand, Claude's checks, CI e2e. None
ticked: say so and stop.

## 5. Run each mode picked

**By hand.** Print the commands for this server, filled in with its own
tool names and an example argument from each schema:

```bash
mcp-inspect list
mcp-inspect call <tool> '<example json>'
mcp-inspect check
```

written out in the project's form (`npx tsx <kit>/cli.ts ...` or
`pnpm --silent --dir tools/mcp-inspector inspect ...`). Mention
`--json`, `@args.json` and `--timeout`. In a Node project, suggest a
`"mcp:inspect"` script; don't add it.

**Claude's checks.** Run, with `--json`:

1. `mcp-inspect check --json`.
2. For each behaviour to prove (the acceptance criteria of the task in
   hand, or what the user asked about), a call:
   `mcp-inspect call <tool> '<json>' --safe --json`. Compare
   the result with what was expected. A tool outside `callable` is not
   called: report that criterion as "not run: `<tool>` is not callable".

Report in this shape, one line per check or behaviour:

```
MCP checks: <server> (stdio, mcp-inspect.json)
Contract   <n> passed, <n> failed[: the failing lines]
Behaviour  ✓ <tool> with <input> <what came back>          (criterion <n>)
           ✗ <tool> with <input>: expected <x>; got <y>    (criterion <n>)
           – <tool>: not run, not callable                  (criterion <n>)
Server stderr: none | <the lines the CLI printed>
```

A failure is a finding, not something to fix on the spot: say what it
means for the server, and fix it only if the task in hand is to.

**CI e2e.** Needs vitest.

- **Node project:** if it runs Jest or has no runner, say so and offer
  to add `vitest` as a dev dependency; on a no, stop this mode. Write
  `<tests folder>/mcp.e2e.spec.ts`, in the project's own place for
  tests.
- **Any other project:** vitest is already in the kit's own
  `package.json`. Write `<kit>/e2e/mcp.e2e.spec.ts`, importing the
  helpers from `../vitest`; it runs with
  `pnpm --dir <kit> e2e`, apart from the project's own tests.

Use the kit's helpers (`useServer`, `expectContract`,
`expectToolResult`, `expectToolError`):

- one `expectContract` test;
- per tool, one test per behaviour asked for, asserting on `text` or
  `structured`, and at least one `expectToolError` for a bad input the
  tool must reject.

Write them test first when the tool doesn't exist yet: run them, show
them fail for the right reason. Then run them (`npx vitest run <file>`,
or `pnpm --dir <kit> e2e`) and show the result. Say how CI runs them:
the command, that CI needs Node 22+ as well as the server's own runtime
(and, outside Node, an install in the kit's folder), and that the
server must start in CI the way `mcp-inspect.json` says. Don't edit CI
files.

**Gate:** each mode picked has run, and its output is in front of the
user.

## 6. Record

End with a short record: the kit's path and version, `mcp-inspect.json`
and its `callable` list, the modes run, the contract result, each
behaviour's result, and the files written.

## Red flags

| Thought | Reality |
|---------|---------|
| "This tool looks harmless, I'll add it to callable" | `callable` is the user's answer. Ask. |
| "I'll call it without --safe just this once" | Claude's calls go through `--safe`. A tool outside `callable` is reported not run. |
| "It's an HTTP server, I'll try anyway" | Not covered. Say so and stop. |
| "It's a Python repo, so it isn't covered" | Any stdio server is covered. The kit goes in its own Node folder. |
| "I'll add a package.json at the root of this Go repo" | Outside Node, the kit's `package.json` lives in its own folder, never at the root. |
| "The kit's copy is old, I'll refresh it" | Say it is older. Updating it is the user's call. |
| "The check failed, I'll patch the server" | Report it. Fix it only when the task is to. |
| "I'll add the e2e step to their CI" | Say how CI runs it. CI files are theirs. |

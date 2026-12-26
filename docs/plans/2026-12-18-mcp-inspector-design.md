# mcp-inspector, a reference inspector kit for MCP servers, and the mcp-inspector skill: design

Date: 2026-12-18
Status: approved
Size: feature
Linear: H3N-507 (one tracking issue, Done). Built straight from this design on the user's request, with no plan doc or sub-issues
Project: h3nr7 coding tools
Builds on: [2026-11-21-references-design.md](./2026-11-21-references-design.md) (the `references/` pattern and `h3nr7-components`). It changes `skills/linear-writing-plans`.

## Intent

When a project builds an MCP layer (Job Runner's `site_fact_finder` and
`job_document`, H3N-481 to H3N-483, are the recent case), there is no
quick, repeatable way to check that the server says the right things
and does the right things. h3nr7-coding-tools gains one: an inspector
that connects to an MCP server, lists what it offers, calls it and
checks the answers. The same engine serves three modes, and each build
picks any one or any mix of them:

- **By hand:** you, in the terminal, listing and calling while you
  develop.
- **Claude's own checks:** Claude runs the checks while it builds or
  reviews, and reports what passed and failed, like a manual test done
  for you.
- **CI e2e:** tests that live in the project, start the server, call it,
  assert on the results, and run in CI.

The modes are picked when the work is planned: `linear-writing-plans`
asks which ones whenever a design involves an MCP server.

## Goals

- One inspector engine behind all three modes, so you, Claude and CI see
  the same results for the same server.
- Checks both the **contract** (handshake, capabilities, that every
  tool, resource and prompt is listed with a valid schema, proper MCP
  errors) and the **behaviour** (given inputs give the expected output,
  or a proper MCP error).
- `linear-writing-plans` offers the modes when a design involves an MCP
  server, and turns the pick into tasks.
- Usable on its own too: "inspect this MCP server", "add MCP e2e tests".

## Non-goals

- HTTP, SSE or any auth. stdio only; a hosted server is tested by
  running it locally over stdio.
- A browser UI. Terminal only.
- Servers in Python or any language other than TypeScript on
  `@modelcontextprotocol/sdk`.
- Any change to `linear-brainstorming`.
- Server-to-client features: sampling, roots, elicitation, notifications
  and subscriptions are not exercised or checked.
- Load, performance or fuzz testing.
- An npm package.
- Updating a project's existing copy of the kit.
- Editing a project's CI configuration.

## Anti-goals

It fails, even if it technically works, if:

- the three modes can disagree about the same server (different clients,
  different checks);
- `check` or Claude's checks call a tool the user has not said is safe to
  call, and start a real job or write real data;
- it hides a server's own validation bugs by checking arguments on the
  client side before sending them;
- it half-runs on a server it does not cover (HTTP, Python) and reports
  that as a pass.

## Constraints

- stdio transport only; TypeScript servers on `@modelcontextprotocol/sdk`.
- The kit is a reference like `ui`, `flock` and `webgpu-canvas`: a
  self-contained folder with a README in the shape `h3nr7-components`
  reads (first paragraph, "Dependencies", "What to wire", "Taken from").
  Once copied, the project owns it.
- h3nr7-coding-tools has no toolchain of its own. Proofs are recipes run
  in a throwaway copy, as in `docs/proofs/tdd-proof/`.
- The kit's README names the SDK version it was written against and the
  one it was proved on, as the three.js references do.

## Approaches

Three were presented; a fourth was considered and dropped.

**Dropped: an MCP server shipped inside the plugin.** It would give
Claude native `list` and `call` tools, but you could not use it from the
terminal and CI could not use it at all. It covers one mode of three.

**A. Wrap the official MCP Inspector CLI.** The skill drives
`npx @modelcontextprotocol/inspector --cli`. Least to build, the
community standard. But you depend on its flags, which have changed
before; nested JSON args are awkward; contract checks live in the skill's
prose, not in code; CI spawns a process per call.

**B. A reference inspector kit, copied in (picked).** A small TypeScript
kit in `references/mcp-inspector/`: an engine on the SDK's `Client` and
`StdioClientTransport`, contract checks, a CLI, and vitest helpers,
copied into the project. One engine for all three modes, the repo's own
pattern, no network in CI, and the project owns the code. Costs roughly
300 to 500 lines to maintain; copies can drift; it is tied to an SDK
version.

**C. Publish the kit as an npm package.** The same as B, installed as a
dev dependency. One versioned source, but adds publishing, CI and semver,
which this repo does not do today.

**Picked: B**, because the modes must agree (one engine) and the
contract checks must be code. With stdio and TypeScript only, the kit
stays small. B can be published later, which would make it C.

## The design

### How it fits together

```
h3nr7-coding-tools
├─ references/mcp-inspector/        NEW: the kit, TypeScript, copied into a project
│   ├─ engine.ts                       connect (stdio) · list · call · read · prompt
│   ├─ contract.ts                     handshake, capabilities, listings, schema validity
│   ├─ cli.ts                          `mcp-inspect` for you and for Claude
│   ├─ vitest.ts                       helpers for the project's e2e tests
│   ├─ *.spec.ts, fixtures/            the kit's own tests and fixture servers
│   └─ README.md                       deps, what to wire, SDK version proved on
├─ skills/mcp-inspector/SKILL.md    NEW: runs the modes picked for a build
├─ skills/linear-writing-plans/     CHANGED: "MCP server involved → which modes?"
└─ docs/proofs/mcp-inspector-proof/ NEW: seed stdio server, each mode catches the faults
```

- **Copying.** The kit is an ordinary reference. `h3nr7-components`
  finds every folder under `references/` by its README, so it copies the
  kit with no change: asks where, copies, adds `@modelcontextprotocol/sdk`,
  `ajv` and `tsx` if missing.
- **Running the modes.** The new `mcp-inspector` skill finds the copied
  kit, or offers to copy it in by following `h3nr7-components`' steps,
  then runs the picked modes against the project's server.
- **Planning.** When a design involves an MCP server,
  `linear-writing-plans` asks which modes, writes the pick into the
  plan's global constraints, and adds the tasks (for example "copy the
  inspector kit", "e2e: contract + one test per tool").
  `linear-executing-plans` builds them like any other task; it does not
  change.
- **The server command.** From `mcp-inspect.json` in the project root
  (`command`, `args`, `env`, `callable`), or a `--server` flag. You,
  Claude and the tests start the same server the same way.

### The parts

**`engine.ts`**: the one client every mode uses.

- `connect(config)` spawns the server over stdio, does the handshake,
  and keeps the server's stderr for failure messages.
- Returns an inspector with `listTools()`, `listResources()`,
  `listResourceTemplates()`, `listPrompts()` (each following
  `nextCursor`), `callTool(name, args)`, `readResource(uri)`,
  `getPrompt(name, args)` and `close()`.
- `callTool` returns `{ isError, text, structured, raw }`. When the tool
  declares an `outputSchema`, `structured` is validated against it.

**`contract.ts`**: `checkContract(inspector, { callable })` returns a
report, one line per check, each ok, fail or skipped, with a detail.

- The handshake completes; `protocolVersion` and `serverInfo` are
  reported.
- Declared capabilities match what is listed: `tools` declared means
  `tools/list` works, and so on.
- Every tool has a unique name, a description, and an `inputSchema` that
  compiles and is `type: "object"`; any `outputSchema` compiles.
- Every resource has a valid `uri` and a `name`; every template a valid
  `uriTemplate`; every prompt's arguments are well-formed.
- A call to a tool that does not exist gets a proper MCP error.
- For each tool in `callable`, a call missing a required field is
  rejected with an error, not a crash or a success. A tool with no
  required fields, or not in `callable`, is reported as skipped.

**`cli.ts`**: `mcp-inspect <command>`, run with
`npx tsx <kit path>/cli.ts`.

- `list [tools|resources|prompts]`, `call <tool> '<json>'|@args.json`,
  `read <uri>`, `prompt <name> '<json>'`, `check`.
- `--server "<cmd>"` overrides `mcp-inspect.json`; `--json` prints raw
  JSON for Claude; `--timeout` overrides the call timeout.
- Exit 0 when everything passed, 1 when a check or call failed (including
  `isError`), 2 when it could not run at all (no config, server would not
  start).

**`vitest.ts`**: helpers for e2e tests.

- `useServer()` connects in `beforeAll` and closes in `afterAll`.
- `expectContract(inspector)` fails the test with the failing report
  lines.
- `expectToolResult(...)` and `expectToolError(...)` are thin wrappers
  over `callTool`.

**`skills/mcp-inspector/SKILL.md`**: finds the kit or offers to copy
it; finds `mcp-inspect.json` or proposes one from `package.json` and asks
before writing it, including which tools are `callable`; then, per mode
picked:

- **By hand:** prints the commands for this server.
- **Claude's checks:** runs `check` plus the calls the acceptance
  criteria name, only for `callable` tools, and reports.
- **CI e2e:** writes `*.e2e.spec.ts` files with the vitest helpers, and
  says how CI runs them.

Callable on its own ("inspect this MCP server", "add MCP e2e tests").

**`skills/linear-writing-plans/SKILL.md`**, step 2 (break it into
tasks): when the design involves an MCP server, a multi-select dialog
with the three modes. The pick goes into the plan's global constraints
and the tasks follow from it. When the server is not stdio or not
TypeScript, it says the inspector does not cover it, and asks nothing.

### What the user sees

`mcp-inspect list`:

```
job-runner 0.4.0 · protocol 2025-06-18 · capabilities: tools, resources

TOOLS (2)
  site_fact_finder   Start a site fact-finding job for a URL
                     args: url* (string), depth (integer, 1-3)
  job_document       Read the document a finished job produced
                     args: job_id* (string)

RESOURCES (1)
  jobs://recent      Recent jobs                      application/json
```

`mcp-inspect call site_fact_finder '{"url":"https://plnr.uk"}'`:

```
✓ site_fact_finder  (412 ms)
  text:        Job 7f3a started for https://plnr.uk
  structured:  { "job_id": "7f3a", "status": "queued" }   ✓ matches outputSchema
```

`mcp-inspect check`:

```
CONTRACT  job-runner 0.4.0
  ✓ handshake           protocol 2025-06-18
  ✓ capabilities        tools, resources declared and listed
  ✓ tool schemas        2 of 2 compile, type: object
  ✗ output schemas      job_document: outputSchema has "type": "obj"
  ✓ unknown tool        MCP error -32602
  ✓ bad args            site_fact_finder without url → isError
  – bad args            job_document has no required fields, skipped
6 passed · 1 failed · 1 skipped                              exit 1
```

Claude's report at the end of a task:

```
MCP checks: job-runner (stdio, mcp-inspect.json)
Contract   6 passed, 1 failed: job_document's outputSchema doesn't compile ("type": "obj")
Behaviour  ✓ site_fact_finder with a URL returns a queued job        (criterion 2)
           ✗ job_document with an unknown id returned isError: false (criterion 4)
             expected an error; got {"status":"not_found"} as success
Server stderr: none
```

CI e2e: ordinary vitest output; one `contract` test that lists every
failing check line, then one test per behaviour.

The planning dialog in `linear-writing-plans`, multi-select:

```
This design involves an MCP server (job-runner, stdio). How should it be tested?
  [ ] By hand: mcp-inspect commands in the plan's testing notes
  [ ] Claude's checks: Claude runs check + the tool calls before closing each task
  [ ] CI e2e: contract + behaviour tests in *.e2e.spec.ts
```

### Errors and edge cases

| Case | What happens |
|---|---|
| Server will not start | Fails fast with the exit code and the last 20 lines of stderr; CLI exit 2; vitest `beforeAll` fails with the same message. |
| Handshake never completes | Times out after 10 s (`--timeout` changes it); `✗ handshake` with stderr. |
| Logs on stdout | Named: "non-JSON on stdout: logs belong on stderr". |
| Crash mid-call | That call fails with "server exited (code N)" and stderr; remaining checks marked not run. |
| A call hangs | 30 s per call, reported as a failure. The server process is always killed on exit. |
| `isError: true` | ✗; `call` exits 1; `expectToolResult` fails, `expectToolError` passes. |
| `outputSchema` but no `structuredContent` | ✗: the spec requires structured content when an output schema is declared. |
| No `mcp-inspect.json`, no `--server` | The CLI says how to create it. The skill proposes one from `package.json` and asks before writing. |
| Kit not copied | The skill offers to copy it. Nothing is skipped silently. |
| Not stdio, or not TypeScript | The skill and `linear-writing-plans` say it is not covered and do nothing. |
| Copy older than the plugin's | The skill compares the version recorded in the copy's README and says so. It never updates the copy. |

**Side effects: the opt-in `callable` list.** Some tools have side
effects (`site_fact_finder` starts a real job), and a server that does
not validate might run on the bad-args check.

- `mcp-inspect.json` holds `"callable": [...]`. Missing means none:
  `check` lists and schema-checks every tool, and every bad-args check
  is skipped as "not in callable".
- Claude's checks call only `callable` tools. A criterion that needs
  another tool is reported "not run: `<tool>` is not callable", never
  called.
- By hand, `mcp-inspect call` runs whatever you name: you are choosing.
- CI e2e tests call what each test names, reviewed as code;
  `expectContract`'s bad-args check follows `callable`.
- The skill asks you which tools go on the list; it never fills it in.

### Testing

**The kit's own specs** (`references/mcp-inspector/*.spec.ts`, travel
with the copy), against fixture stdio servers beside them:

- `good-server.ts`: two tools (one with an `outputSchema`), one resource,
  one prompt. Every contract check passes; `call`, `read` and `prompt`
  return what was sent.
- One fixture per fault: broken `inputSchema`, broken `outputSchema`,
  `outputSchema` without `structuredContent`, logs on stdout, bad args
  accepted, unknown tool accepted, crash mid-call, handshake hang. Each
  spec proves its check is ✗ with the expected detail and the others are
  unaffected.
- `callable`: a tool not on it is never called (the fixture records
  every call it receives).
- CLI: exit codes 0, 1 and 2; `--json` parses; `--server` beats
  `mcp-inspect.json`.
- vitest helpers: `expectContract` passes on the good server and fails
  on a faulty one naming the failing line.

**The proof** (`docs/proofs/mcp-inspector-proof/`): a recipe like
`tdd-proof`. A `seed/` TypeScript stdio server with two known faults
(one bad schema, one tool that succeeds where it should error), copied
to a throwaway folder and driven by a nested `claude --plugin-dir`. Runs
recorded in its README:

1. `h3nr7-components` copies the kit and adds the dependencies.
2. `mcp-inspector`, by hand: the printed commands run and show both
   faults.
3. `mcp-inspector`, Claude's checks: the report names both faults
   against their criteria and calls nothing outside `callable`.
4. `mcp-inspector`, CI e2e: the written specs fail on both faults, pass
   once the seed is fixed, and run with `vitest run`.
5. `linear-writing-plans` on a seed design that involves the server asks
   the modes dialog and adds the tasks; on a design without one it asks
   nothing.

## Decisions

The user's:

- All three modes, each build picks any one or any mix of them.
- The modes are picked in `linear-writing-plans` only;
  `linear-brainstorming` is unchanged.
- stdio servers only.
- Contract and behaviour both checked.
- Terminal only for the by-hand mode.
- TypeScript servers only.
- Approach B, a reference kit copied in.
- Linear project: h3nr7 coding tools.
- Side effects: an opt-in `callable` list in `mcp-inspect.json`, chosen
  by the user, never filled in by the skill.

Mine (Claude's), open to override:

- The kit is copied with `h3nr7-components`' existing steps, not a
  second copier.
- The CLI runs through `tsx`, nothing to build first; schemas are
  checked with `ajv`.
- E2E files are `*.e2e.spec.ts`, so CI can run them apart from unit
  tests.
- The CLI sends args as given, with no client-side validation.
- Bad-args checks use one missing required field; no required fields
  means skipped.
- Timeouts: 10 s handshake, 30 s per call; the last 20 lines of stderr
  on failure.
- Exit codes: 2 could not run, 1 a check or call failed, 0 all passed.
- Colour only on ✓, ✗ and –, and none when not a terminal; timings per
  call; stderr shown only on failure.
- Fixture servers are plain TypeScript run with `tsx` inside the specs;
  the proof seed has no lockfile.

## How we'll know it works

- On the proof seed, each of the three modes catches both seeded faults
  (a broken schema and a wrong result).
- `check` never calls a tool outside `callable`.
- The kit's specs pass against the good fixture and fail, naming the
  right check, against each faulty one.
- `linear-writing-plans` asks the modes dialog for a design with an MCP
  server, and asks nothing for one without.
- `h3nr7-components` copies the kit with no change to that skill.

## Builder check

A fresh reviewer read this doc as the builder. The user asked for no
more questions, so each point was settled as Claude's call:

- **How Claude's checks run inside `linear-executing-plans`**, which
  this design leaves unchanged. `linear-writing-plans` writes them as
  command criteria, which `linear-executing-plans` already proves by
  running: `mcp-inspect check` exits 0, and
  `mcp-inspect call <tool> '<json>' --safe --json` returns the stated
  result. `--safe` (new) refuses a tool outside `callable` with exit 2,
  so the `callable` rule holds on the main path.
- **Criteria for tools that aren't callable.** When Claude's checks are
  picked, `linear-writing-plans` asks a second dialog for the `callable`
  list (the user's answer, never filled in). Behaviour of any other tool
  goes in a CI e2e criterion, or in the by-hand notes.
- **vitest.** A dev dependency of the kit. In a Jest project the CLI
  still works; the CI e2e mode offers to add vitest, and stops on a no.
- **What "covered" means.** A Node/TypeScript project whose server runs
  over stdio, on any server library, not only the literal
  `@modelcontextprotocol/sdk` package.

## As built

Where the build differs from the sections above, the build is right:

- A `stdout` contract check was added: logs on stdout get their own ✗
  line, as well as being named by the engine.
- Listings are parsed loosely. The SDK's strict schemas reject a whole
  `tools/list` page over one malformed `outputSchema`, which would hide
  which tool is wrong.
- `callTool` sends a raw `tools/call`, not the SDK's `client.callTool`,
  which throws on an output-schema mismatch instead of reporting it.
- Exit codes on the server: from the child process when the SDK lets
  the kit reach it, else "unknown".
- Dependencies are all dev dependencies, and `zod` joined the list (for
  the loose listings).
- The fixtures are one server with a `FAULT` switch, not one file per
  fault.
- Proof runs 1 to 5 are recorded; run 6 (the skills in a nested
  `claude --plugin-dir` session) is not yet run.

## Scope change: any server language (2026-12-18)

After the first build, the user widened the scope: the inspector can be
used on a codebase in any language; the kit itself is always TypeScript
on Node. This replaces "TypeScript only" in the goals, non-goals,
constraints and decisions above.

- The kit already spoke to any stdio server; nothing in the engine
  changed.
- `mcp-inspect.json` is found by looking in the working directory and
  each folder above it, and the server starts in the file's folder (or
  its `cwd`, relative to the file). That lets the kit run from its own
  folder.
- In a Node project the kit is copied beside the code, as before. In any
  other, it lives in `tools/mcp-inspector/` (the user can name another)
  with its own `package.json`, scripts `inspect` and `e2e`, and its own
  `node_modules`; nothing is added at the project root but
  `mcp-inspect.json` and a `.gitignore` line. E2E specs live in
  `tools/mcp-inspector/e2e/` and run apart from the project's own tests.
- CI needs Node 22+ beside the server's own runtime.
- `mcp-inspector` and `linear-writing-plans` accept any stdio server,
  and decline only HTTP/SSE-only servers.
- Proved on a Python server (`seed-python/`, the `mcp` package 2.3.0's
  `MCPServer`): every mode catches both seeded faults, and the kit's
  specs pass from the side folder.

## Left to the builder

- The exact `mcp-inspect.json` field names beyond `command`, `args`,
  `env` and `callable`.
- How the skill detects "involves an MCP server" in a design (a mention
  of MCP, `@modelcontextprotocol/sdk` in the project's `package.json`).
- The SDK, `ajv`, `tsx` and vitest version ranges in the kit's README.
- README and version bump for the plugin (README tables, `plugin.json`
  and `marketplace.json` description and keywords).

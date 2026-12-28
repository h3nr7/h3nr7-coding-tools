# h3nr7-coding-tools

Claude Code skills for designing and planning software work, with the
work tracked in Linear, for quick fixes that need a ticket but not a
design, and for building something together in conversation. A
sub-agent, `tdd-builder`, does the building test first, and a skill
points it at existing code whose tests have gaps. A review skill checks
a branch against the repo's standards and the plan with read-only
`code-reviewer` sub-agents, so the reading stays out of the conversation.
It also carries reference components, source folders any h3nr7 project
can copy in, and a skill that does the copying. One skill is not about
code: `story-structure-marketing` writes marketing content for any
project.

## Skills

| Skill | What it does |
|---|---|
| `linear-brainstorming` | Before any coding or design work: explores the project, asks clarifying questions one at a time in a dialog, confirms what is being built, proposes two or three approaches to pick from, walks through the design section by section, then writes the approved design doc in `docs/plans/`. Sizes the work as a small change, a feature or a large story. Reads Linear, never writes it. |
| `linear-writing-plans` | Turns the approved design into a plan of tasks with acceptance criteria in `docs/plans/`, then, after a yes, creates the work in Linear. A design marked small change, or a bug fix with no design, is handed to `linear-quick-fix` instead of being planned. Never starts implementing. |
| `linear-executing-plans` | Builds the plan task by task, handing each task to the `tdd-builder` agent to build test first, and committing per task. Keeps Linear current: issues move backlog → to do → in progress → done, criteria are ticked off, and each task gets a comment with its commits and any decision made. Ends with one review of the branch by `linear-code-review`, with full correctness, and asks before merging or pushing. |
| `linear-completing-plans` | After a plan is built and merged: checks, changing nothing, which of its branches and worktrees are merged (squash merges too, through the pull requests) and which are dangling, and which of its Linear issues are still open, and shows one report. Asks what to do with each open issue (done, backlog, cancel or keep), recommending backlog for one with an unproved criterion, then on a yes closes the issues, removes the merged worktrees and deletes the merged local branches. Remote branches are deleted only after a second confirmation naming each one. Moves the project to completed once none of its issues are open. |
| `linear-quick-fix` | For a fix with one obvious way to do it: explores, asks one to three questions in a dialog, files one Linear issue that carries the plan and its done-when list, asks worktree or branch (named from the issue) and then go, and builds straight through, test first by way of the `tdd-builder` agent, to a Done issue. Asks before merging or pushing. No docs; new issues only; anything bigger goes to `linear-brainstorming`. |
| `linear-build-as-we-chat` | Pair programming: starts building straight away on one Linear issue and its branch, with nothing to approve first, and hands back when there is something to look at or choose. Acceptance criteria are agreed in the chat, and tests stay off until you wrap up. A real build then has its broken tests put right and each criterion proved, by way of the `tdd-builder` agent, or signed off by you. A POC is dropped, leaving what it taught on the issue, or kept and hardened through a design, a plan and `linear-executing-plans`. Asks before merging or pushing. |
| `linear-tdd` | For existing code with no tests, missing cases or a weak suite: has the `tdd-builder` agent audit it, shows the list of gaps for approval, writes the approved list to a tests plan doc in `docs/plans/`, files one Linear issue for it on a yes, then has the agent prove each line test first and closes the record. Product code changes only where the intended behaviour is written down. Asks before merging or pushing. |
| `linear-code-review` | Reviews a branch, a feature or the changes since a commit along two axes: Standards (the repo's own rules, then a baseline of code smells) and Spec (what the issue or plan asked for), with a correctness check that is shallow by default and full when asked. Three `code-reviewer` agents read in parallel. Straightforward findings are fixed test first by `tdd-builder`; a smell, code nobody asked for or a complex fix that reaches beyond the feature is offered in a dialog; a U-turn on the plan is only recorded. Leaves a record: a Linear comment and a backlog issue per recorded finding, or a review doc in `docs/plans/`. Never pushes. |
| `h3nr7-components` | Pulls a reference component from this plugin into the project: lists the references by reading their READMEs, asks in a dialog where the copy goes and never guesses, copies the folder in with its specs and README, adds only the dependencies the project is missing with the project's own package manager, prints what to wire, and records what was copied and from which plugin version. |
| `mcp-inspector` | Inspects and tests an MCP server that runs over stdio, written in any language (TypeScript, Python, Go, Rust), with the `mcp-inspector` kit, which is always TypeScript on Node: copies the kit in if it isn't there (beside the code in a Node project, in its own `tools/mcp-inspector/` folder in any other), writes `mcp-inspect.json` with your answer on which tools are safe to call, then runs the modes picked: `mcp-inspect` commands for you to run, Claude's own checks with a pass/fail report, or vitest e2e tests in `*.e2e.spec.ts` for CI. `linear-writing-plans` asks for the modes when a design involves an MCP server. |
| `in-your-own-words` | Has Claude restate, in its own words, what it thinks your goals are and what problem you're trying to solve, so you can correct a misreading before work starts. Runs only when you type its slash command; Claude never starts it by itself. |
| `story-structure-marketing` | Writes marketing content that explains a product, service, project or idea to someone new to it: a website page, a deck, a one-page summary, a post or a first message. Gathers the audience's own words, the facts (marked available, coming or unconfirmed), the one action wanted, a reference and the voice, then works in three agreed stages: the chain of questions the reader asks, the headings as sentences that make a claim, then each section written to its question. Reads a reference for its structure and filters out its filling, cuts shorter formats from the same chain, and checks the piece against the chain before handing over. Not tied to any one business or market. |

## Agents

| Agent | What it does |
|---|---|
| `tdd-builder` | Proves behaviour with tests, test first: red, green, refactor. It has two jobs. **Audit** reads code and its tests and reports what is untested or weakly tested, and writes nothing. **Build** takes acceptance criteria one at a time: a failing test, the least code that passes, a tidy, then a commit and a report of what it watched fail and pass. Behaviour that already works is pinned: it breaks the code to see the test fail, then restores it. |
| `code-reviewer` | Reviews one axis of a diff (standards, spec or correctness) and reports findings, each with a file, a line and labels for type, size, reach and whether it fits or reverses the plan. Read-only: it edits nothing, commits nothing and never switches branch; it runs the checks in the working tree when the reviewed branch is checked out, and otherwise in a temporary worktree outside the repo. |

`linear-executing-plans`, `linear-quick-fix`, `linear-build-as-we-chat`,
`linear-tdd` and `linear-code-review` dispatch `tdd-builder` with a brief
and keep the record themselves. The agent never asks the user anything,
never writes to Linear, and never pushes or merges. Where agents don't load, the
skills run the same loop inline.

It can also be called directly, as
`@agent-h3nr7-coding-tools:tdd-builder`, with a brief in the form
`agents/tdd-builder.md` gives.

Its rules come from PractiTest's
[guide to test-driven development](https://www.practitest.com/resource-center/blog/tdd-guide/):
no code without a failing test, one small specific test per behaviour,
no duplicate tests, and error cases written on purpose. How each
behaviour was proved is recorded in `docs/proofs/tdd-proof/`.

`linear-code-review` dispatches `code-reviewer` three times in one
message, one per axis, and sorts what comes back: the agent only
reports, and the skill decides what is fixed, offered or recorded. It
cannot start agents of its own. Where agents don't load, the skill
reviews the axes itself and says it was a self-review. How each
behaviour was proved is recorded in `docs/proofs/code-review-proof/`.

## Reference components

Source folders under `references/`, each self-contained with a README
that says what it is, what it depends on and what to wire. They are
copies, not packages: once copied, the project owns the code. The
`h3nr7-components` skill does the copying.

| Reference | What it is | Dependencies |
|---|---|---|
| `webgpu-canvas` | An R3F canvas over three's `WebGPURenderer`, with the one rule (import three from `three/webgpu`) and the Vite alias recipe for dependencies that import `three` | three, @react-three/fiber |
| `flock` | A flock of butterflies on WebGPU compute, with a pointer repeller | three, @react-three/fiber |
| `mcp-inspector` | A stdio MCP client kit, in TypeScript on Node, for servers in any language: an engine (list, call, read, prompt), contract checks, the `mcp-inspect` CLI and vitest helpers, with an opt-in `callable` list for tools with side effects. Outside Node it lives in its own folder with its own `package.json` | @modelcontextprotocol/sdk, ajv, zod, tsx, vitest (all dev) |
| `ui` | h3nr7's own UI components (Dialog, Drawer, Tooltip, Popover, Switch, Slider, Controls, Field, Nav, ScrambleText), lib and design tokens, font independent | radix-ui, clsx, tailwind-merge; Tailwind v4 for Popover, Switch, Slider and Controls |

Each README names the three version the code was written against (0.185,
from h3nr7) and the one it was proved on (0.187).

## How the work maps to Linear

| Size | Docs | Linear |
|---|---|---|
| A quick fix | none | one issue carrying the plan and its done-when list |
| A pairing session | none, unless a POC is kept: then a design and a plan | one issue, filed at the start and kept current; a kept POC's tasks become its sub-issues |
| Test gaps | a tests plan doc holding the approved list | one issue with the list as its acceptance criteria, if wanted |
| A small change | a short design, no plan: `linear-writing-plans` hands it to `linear-quick-fix` | one issue carrying its done-when list |
| A feature | a design and a plan | an issue for the feature, a sub-issue per task |
| A large story | a story design, then a design and plan per feature | a project, an issue per feature, sub-issues as each feature is planned |
| A review | a review doc in `docs/plans/`, when there is no Linear | a comment on the issue, and a backlog issue per recorded finding |

A feature can go into any Linear project, or none. Nothing is written to
Linear until the plan is approved and the tree of issues has been shown.
A pairing session is the exception: it files its one issue as it starts,
and tells you which.
If no Linear connector is available, the skills write the docs and say
that Linear was skipped; a pairing session keeps its record in its
commits.

The skills read the team, project and label rules from the project's own
`CLAUDE.md` or `AGENTS.md` where it has them.

## Install

```bash
claude plugin marketplace add https://github.com/h3nr7/h3nr7-coding-tools.git
claude plugin install h3nr7-coding-tools@h3nr7-coding-tools
```

Linear needs its connector or MCP server set up in Claude Code.

## How to use

### The skills

Ask in plain words and Claude picks the skill from what you asked for,
or name one with its slash command. Each skill is
`/h3nr7-coding-tools:<skill>`, followed by what you want. The exception
is `in-your-own-words`, which only runs from its slash command.

| To | Say | Or run |
|---|---|---|
| Design something new | "I want to add a CSV export to the reports page" | `/h3nr7-coding-tools:linear-brainstorming add a CSV export` |
| Plan an approved design | "plan the CSV export design" | `/h3nr7-coding-tools:linear-writing-plans docs/plans/<date>-csv-export-design.md` |
| Build a plan | "build ABC-52", "carry on with the plan" | `/h3nr7-coding-tools:linear-executing-plans ABC-52` |
| Close out a merged plan | "the plan is merged, clean up", "close out ABC-50" | `/h3nr7-coding-tools:linear-completing-plans ABC-50` |
| Fix something small | "quick fix: the date shows in UTC" | `/h3nr7-coding-tools:linear-quick-fix the date shows in UTC` |
| Build something together | "pair with me on the reports header", "quick POC: a sparkline in each row", "help me find this bug" | `/h3nr7-coding-tools:linear-build-as-we-chat the reports header` |
| Add missing tests | "the parser has no tests, add them" | `/h3nr7-coding-tools:linear-tdd src/parser` |
| Review code | "review this branch", "review since main" | `/h3nr7-coding-tools:linear-code-review` |
| Copy a component in | "add the flock" | `/h3nr7-coding-tools:h3nr7-components flock` |
| Inspect or test an MCP server | "check the MCP tools", "add MCP e2e tests" | `/h3nr7-coding-tools:mcp-inspector` |
| Check Claude has understood you | (slash command only) | `/h3nr7-coding-tools:in-your-own-words` |
| Write marketing content | "write the home page for the new product", "turn this into a deck and a post" | `/h3nr7-coding-tools:story-structure-marketing the home page` |

A larger piece of work runs through four skills in order:
`linear-brainstorming` writes the design, `linear-writing-plans` turns
it into a plan and Linear issues, `linear-executing-plans` builds it
and ends with a review, and once it is merged `linear-completing-plans`
closes it out: branches, worktrees, open issues and the project. Once
you approve the design, brainstorming hands straight to the plan; the
plan stops once the issues exist, the build starts when you ask for it,
and so does the close-out.

**Pairing.** `linear-build-as-we-chat` suits work whose shape is found by
building it: UI, UX and design, a POC or spike, the next step on an
existing product, the discovery phase of a feature, and bug hunts. It
doesn't suit architecture across several repos or services, a fresh build
with no context, high-stakes code going straight to production (an urgent
hotfix is fine) or infrastructure: for those it recommends
`linear-brainstorming`, and pairs anyway if you say so. It works best on
Opus (`/model opus`). To pick a session up again, say "carry on pairing
on ABC-52". How each behaviour was proved is recorded in
`docs/proofs/build-as-we-chat-proof/`.

**Reviews.** `linear-code-review` reviews the checked-out branch, with
its uncommitted edits, from where it left the default branch. Name
another local branch to review it by ref instead (it gets a review and a
record, but no fixes), or a base to review from ("review since
a1b2c3d", "review since main"). The spec comes from the issue
identifiers in the commits or branch name, or from a plan you point it
at. Its correctness check is shallow (run the checks, flag plain bugs)
unless you ask for full correctness ("full review", "check security and
whether the tests prove the criteria"). Straightforward findings are
fixed straight away, bigger ones are offered in a dialog, and a U-turn
on the plan is only recorded: in Linear, or in a review doc without it.

### The agents

You don't need to call the agents: the skills dispatch them with a brief
and keep the record. Call one directly only when you want its report
without the skill around it. Mention it with `@`, followed by a brief in
the form its file gives:

```text
@agent-h3nr7-coding-tools:tdd-builder
Job:        build
Target:     the price formatter
Criteria:   docs/plans/2026-12-01-prices-plan.md, task 2
Intent:     docs/plans/2026-12-01-prices-design.md
Branch:     feature/prices, base a1b2c3d
Commit tag: ABC-52
```

`Job: audit` with a `Target` of files or a module reports what is
untested or weakly tested, and writes nothing. The full brief is in
[agents/tdd-builder.md](agents/tdd-builder.md).

```text
@agent-h3nr7-coding-tools:code-reviewer
Axis:        correctness
Depth:       full
Base:        main
Head:        feature/prices
Worktree:    yes
Spec:        docs/plans/2026-12-01-prices-plan.md
Standards:   CLAUDE.md
Built here:  a1b2c3d..HEAD
Rulings:     none
```

A direct `code-reviewer` covers one axis (`standards`, `spec` or
`correctness`) and only reports: nothing is sorted, fixed or recorded.
For the whole review, use `linear-code-review`. The full brief is in
[agents/code-reviewer.md](agents/code-reviewer.md).

Both agents run in their own context, so their reading stays out of the
conversation. A sub-agent can't start another, so `tdd-builder` and
`code-reviewer` never call each other: the skill that dispatched them
passes work between them.

## Evals

[evals/](evals/) holds golden tests for the skills. Each case runs a
skill in a real Claude session on a mock piece of work, against a fake
Linear and a fake `gh`, and compares what the session left behind with a
hand-written golden. The first set covers the three plan skills,
`linear-writing-plans`, `linear-executing-plans` and
`linear-completing-plans`, in eleven cases.

```bash
cd evals
pnpm install
pnpm test    # the kit's own unit tests: no Claude session, no cost
pnpm eval    # every case, live, on your Claude account
```

Run `pnpm eval` after changing a plan skill and before a release.
[evals/README.md](evals/README.md) has the commands, how to read a red
case and how to add one.

## Licence and credits

MIT; see [LICENSE](LICENSE).

The skills are adapted from `brainstorming`, `writing-plans` and
`executing-plans` in
[obra/superpowers](https://github.com/obra/superpowers) (MIT). See
[NOTICE.md](NOTICE.md).

The `linear-code-review` skill and the `code-reviewer` agent are
adapted from the `code-review` skill in
[mattpocock/skills](https://github.com/mattpocock/skills) (MIT): its two
axes, Standards and Spec, and its baseline of code smells. See
[NOTICE.md](NOTICE.md).

The `tdd-builder` agent's rules are drawn from Randall W. Rice's
[TDD guide](https://www.practitest.com/resource-center/blog/tdd-guide/)
on the PractiTest blog. The wording is this project's own.

The `story-structure-marketing` skill's rules for lines that catch
attention draw on principles published by the agency
[M+C Saatchi](https://mcsaatchi.com/about). The wording is this
project's own.

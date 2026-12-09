# tdd-builder, a test-first sub-agent, and the linear-tdd skill: design

Date: 2026-12-09
Status: approved
Size: feature
Linear: H3N-332 (sub-issues H3N-333 to H3N-338)
Project: h3nr7 coding tools
Builds on: none. It changes `skills/linear-executing-plans` and `skills/linear-quick-fix`.

## Intent

h3nr7-coding-tools gains its first sub-agent, `tdd-builder`, in a new
`agents/` folder. It is the one place the red, green, refactor loop
lives. A coding session dispatches it to prove behaviour with tests, in
a fresh context of its own, and gets back a report of what it watched
fail and pass.

Today the loop is written out twice, inline, in `linear-executing-plans`
(step 2) and `linear-quick-fix` (step 7), and it runs in the main
session. Nothing in the plugin handles code that already exists and has
no tests, too few, or tests that prove little. This feature covers both:
the two skills hand their tasks to the agent, and a new skill,
`linear-tdd`, points the agent at under-tested code.

The owner asked for the agent to follow the core of test-driven
development as set out in PractiTest's guide
(https://www.practitest.com/resource-center/blog/tdd-guide/), to have
read, write and git access, to use Linear when it is there and wanted,
and to work from the plan doc in `docs/plans/` when it is not.

## Goals

- `agents/tdd-builder.md` exists, is found by Claude Code without a
  manifest change, and is callable as `h3nr7-coding-tools:tdd-builder`.
- The agent has two jobs: **audit** (read code and tests, report the
  gaps, write nothing) and **build** (prove each criterion it is given,
  test first, commit, report).
- `linear-executing-plans` and `linear-quick-fix` hand each task to the
  agent and keep an inline fallback for where it can't be dispatched.
- `skills/linear-tdd/` exists: the front door for under-tested code. It
  runs the audit, gets the owner's approval of the gap list, writes the
  list to a plan doc, files a Linear issue on a yes, runs the build and
  closes the record.
- Every behaviour below is proved by a recorded run in
  `docs/proofs/tdd-proof/`.

## Non-goals

- The `SessionStart` tool-check hook, `scripts/ensure-tools.sh` and a
  plugin `package.json`, from the owner's earlier research note. A
  separate decision, later.
- Installing anything a task does not name. The agent never chooses a
  test runner, framework or dependency itself. A planned task that says
  to add one is built as written.
- Non-functional testing: performance, security, accessibility, load.
  The audit does not list these as gaps.
- Coverage numbers. No percentage target and no coverage tool.
- Deleting or rewriting existing tests.
- Refactoring product code to make it testable.
- Pushes, merges and pull requests by the agent.
- Linear writes by the agent.
- Issues for suspected bugs, unless the owner asks.
- Parallel agents, worktree isolation on the agent, and agents spawning
  agents.
- Changes to `linear-brainstorming` and `linear-writing-plans`.
- Anything from the second article the owner named
  (medium.com/@kubraozbaykus, "Best practices for test-driven
  development"). The page refused to load and its text was not supplied.

## Anti-goals

The feature has failed, even if every proof run is green, if:

- the loop's rules now live in three places that can drift: the agent,
  and two full inline copies;
- the agent changes product code to match its own guess at what the code
  is for;
- a test is recorded as proof without anyone having seen it fail;
- anything is written to Linear that the owner did not see first;
- the agent talks itself past a stop: builds on the default branch,
  installs a runner nobody planned, weakens a test to get green;
- `linear-tdd` is picked up for work that belongs to
  `linear-executing-plans` or `linear-quick-fix`.

## Constraints

- **Claude Code's plugin rules**, checked against the docs on
  2026-12-09 (`code.claude.com/docs/en/sub-agents.md`,
  `/plugins/components.md`, `/plugins/manifest-reference.md`):
  - `agents/*.md` at the plugin root is scanned by default.
    `plugin.json` gets no `agents` key; adding one would replace the
    scan.
  - A plugin agent's name is `<plugin>:<name>`.
  - Plugin agents ignore `permissionMode`, `hooks`, `mcpServers` and
    `initialPrompt` in frontmatter.
  - A sub-agent never has `AskUserQuestion`. It cannot talk to the user;
    it returns one final report to its caller.
  - With no `tools` line a sub-agent inherits the session's tools,
    including MCP tools.
  - `isolation: worktree` branches from the default branch, not from the
    caller's HEAD.
  - A sub-agent inherits the parent session's permission mode and rules.
- **Linear is optional.** Its connector may be absent, and its tool
  names differ by setup (`mcp__claude_ai_Linear__*` in the owner's
  session). Nothing may depend on a fixed Linear tool name.
- **The existing skills' rules hold**: never build on the default
  branch without the owner's say-so; nothing is written to Linear before the owner has seen it; a
  merge, push or pull request is the owner's choice; a deviation is a
  recorded `Ruling:`; a criterion that can't be proved stays unticked.
- **The project owns its test runner.** The agent uses what the project
  has.
- The plugin has no toolchain of its own. The proof's project is a
  throwaway.

## What the agent takes from the article

The article defines TDD as writing the tests that describe the wanted
behaviour before the code, then coding until they pass. The agent's
rules come from its principles and from the problems it lists:

| From the article | The agent's rule |
|---|---|
| Only write new code if a test has failed | No product code without a failing test first. |
| Tests limited to what is needed to show a failure; tests are specific, concrete examples | One test proves one behaviour with one concrete example, and is only as big as that needs. |
| Eliminate duplication | No two tests prove the same thing. Duplication in tests and code is removed in the refactor step. |
| Red: the first test fails | Run the test and watch it fail, for the expected reason, before writing code. |
| Green: get it working, not necessarily cleanly | The least code that makes it pass. |
| Refactor: simpler, no redundancy | Tidy after green and re-run. Still green, or the tidy is reverted. |
| Fast feedback | Run the one test while working; the whole suite before committing. |
| TDD tests tend to be confirmatory; error conditions are covered only if defined as tests | Error cases are written on purpose. The audit looks for missing ones. |
| Misapplication: many tests at once, large cumbersome tests | One criterion at a time. |
| Extra mock objects | Mock only what is outside the process or not built yet. A test never asserts on its own mock. |
| Non-functional attributes are not part of TDD | Out of scope. |

The article says TDD is not the same as testing code that already
exists, and gives no method for it. The **pinning** rule below is this
design's own answer for that case, not the article's.

## Approaches

All three ship the same agent and the same handover from the two
existing skills. They differ in who drives the direct way in, for
under-tested code. A sub-agent can't ask the user anything, so the
approval of the gap list and the yes to a Linear issue have to happen in
the main session.

**A. The agent plus a thin front-door skill.** A new skill runs in the
main session and dispatches the agent twice, audit then build, with the
approval, the plan doc and the Linear question between. The approval
gate is written down and happens every time, and the agent stays small.
Costs a sixth skill to maintain, whose description must not collide with
`linear-quick-fix`.

**B. The agent only.** No new skill. The owner @-mentions the agent for
the audit and again for the build; the agent writes the plan doc and
files the issue when its brief says the list was approved. Fewest files.
But the main session improvises the middle each time, nothing enforces
the approval or the Linear yes, and the agent files issues on the
strength of a brief saying the owner agreed.

**C. Inside `linear-quick-fix`.** No new skill; quick-fix gains a tests
path. One less entry point. But it breaks three of quick-fix's own
rules: no docs, one obvious change, no ceremony.

Also considered: a skill that runs itself inside the agent
(`context: fork` with `agent:`). The docs do not say that works with a
plugin agent, and a forked skill could not pause for approval.

**Picked: A**, by the owner. They asked for a clean transition with no
unnecessary overlap: the agent owns the loop, the skills own the
conversation and the record.

## The design

### How it fits together

```
 planned work                          existing under-tested code
 ------------                          --------------------------
 linear-executing-plans                linear-tdd (new)
 linear-quick-fix                        1. audit --> gap list --> owner approves
        |                                2. plan doc (+ issue on a yes)
        | one task, its criteria         3. build
        v                                       |
   +---------------------------------------------+
   | agents/tdd-builder.md                       |
   | audit: read, report gaps, write nothing     |
   | build: per criterion red -> green -> tidy   |
   |        commit, report what it watched       |
   +---------------------------------------------+
        | report: per criterion the fail and the pass,
        v commits, rulings, anything unproved
 the calling skill re-runs the checks and closes the record
```

The agent proves. It never talks to the owner and never decides scope.
The skills talk to the owner and keep the record. Once this lands,
nothing else in the plugin runs the loop except as a fallback.

### The parts

**1. `agents/tdd-builder.md` (new).**

Frontmatter: `name: tdd-builder`, a `description` that names both jobs,
`model: inherit`. No `tools` line, so the agent inherits the session's
tools, Linear included under whatever name it has. The tool that spawns
agents is disallowed. No `isolation`. The description does not say "use
proactively": the three skills dispatch it, and the owner can @-mention
it.

Body: the brief it expects, the audit job, the build job, the rules in
the table above, the stops, and the two report formats.

**2. `skills/linear-tdd/SKILL.md` (new).** The front door for existing
code with missing or weak tests. Its frontmatter description is scoped
to that: it must not trigger on "build this plan", "do ABC-52" or "quick
fix".

**3. `skills/linear-executing-plans/SKILL.md` (changed).** Step 2,
"Build it, test first", becomes: hand the task to `tdd-builder`, read
its report, re-run the checks it names, and go on to the completion
contract. If the agent can't be dispatched, run the loop inline. Setup,
statuses, rulings, the completion contract, the record step, the final
review and the finish are untouched.

**4. `skills/linear-quick-fix/SKILL.md` (changed).** Step 7, "Build",
gets the same handover and fallback. The rest is untouched.

**5. `README.md`, `.claude-plugin/plugin.json`,
`.claude-plugin/marketplace.json`, `NOTICE.md` (changed).** The README
gains `linear-tdd` in its skills table, an Agents section, and a credit
to the PractiTest article as the source of the agent's rules. The
version goes from 0.4.0 to 0.5.0, and the two descriptions and the
keywords mention the agent. NOTICE.md lists the agent and the new skill
among the files that restate parts adapted from Superpowers.

**6. `docs/proofs/tdd-proof/` (new).** The seed project and the README
of the proof runs.

### The brief

What a skill hands the agent. The field list lives in the agent file;
each skill names the fields it fills.

```
Job:        audit | build
Target:     the task's title, or the files or module to audit
Criteria:   (build only) one or more of:
              a Linear issue           H3N-123
              a plan doc task          docs/plans/...-plan.md, task 2
              the lines themselves     (quick-fix without Linear)
            and, for a long list, which lines: "criteria 1 to 8"
Intent:     documents it may cite for intended behaviour:
            the design, the issue, the project's docs
Branch:     <name>, base <sha>
            (on the default branch only: "the owner said to build here")
Commit tag: the issue identifier, or none
```

Where the brief gives both an issue and a plan doc task, the agent reads
the issue if it can and the plan doc if it can't. This is how Linear
stays optional: the plan doc is always enough.

The tree is clean when the agent is dispatched: the skill commits
anything of its own, the tests plan doc included, first. The agent
refuses the default branch unless the brief carries the owner's say-so.
Only `linear-executing-plans` can pass that on, since it is the only
skill that allows it.

### Build

For each criterion, in the order given:

1. Read the criterion's exact text from its source.
2. Write one test: one concrete example, named for the behaviour.
3. Run it and watch it fail, for the reason expected.
4. Write the least product code that makes it pass. Run it; watch it
   pass.
5. Tidy the code and the tests, removing duplication. Re-run. If
   anything goes red, revert the tidy.

**Pinning.** If the test passes the first time because the behaviour
already exists, the test has not been seen to fail. The agent breaks the
product line the test depends on, runs the test and watches it fail,
restores the line, and watches it pass. The criterion is reported as
**pinned**. A test it cannot make fail proves nothing and is rewritten.

**When a test fails against existing code**, what the agent does depends
on where the criterion's intent comes from:

- The intent is stated in a document it can cite (the issue, the plan,
  the design, the project's docs, the brief). The failure is a true red.
  It fixes the code to green and lists the change under "Product code
  changed".
- The criterion was read from the code, with no stated intent. It says
  what the code does now, so its test should pass and be pinned. If it
  fails, the audit misread the code. The agent changes no product code,
  commits no test for that criterion, and reports it as not proved,
  under "Suspected bugs, not fixed".

In `linear-tdd` the owner's own statement counts as stated intent. A
criterion the owner wrote or reworded in the approved list is recorded
in the plan doc with `Intent: the owner, in the approved list`, and a
failing test for it is a true red.

A criterion a test can't reasonably prove (a build passes, a page
renders, a script's output) is proved by running the command it names
and reading the output, as the skills do today.

A criterion that needs a test, in a project with no test runner and a
task that does not add one, is not proved: the agent reports it with
what it would take and installs nothing. Criteria a command proves are
not held up by that.

After the last criterion it runs the project's whole suite, then commits
on the branch it was given, with the commit tag in the message, in the
project's commit style. Several commits are fine. Where the criteria
came as lines in the brief, with no issue and no plan doc, the commit
message's body lists the lines it proved: that is the only record
`linear-quick-fix` has without Linear.

**Build report:**

```
Job: build   Branch: <name>   Commits: <base7>..<head7>

1. <criterion text> -- proved | pinned | not proved
   Test:  <path>::<test name>
   Red:   <command> -> <the failure seen>
   Green: <command> -> pass
2. ...

Checks: <suite command> -> <result>
Product code changed: <file, and which criterion needed it> | none
Rulings: <one line each> | none
Suspected bugs, not fixed: <behaviour, the example that shows it> | none
Not proved: <criterion, and what it would take> | none
Noticed, not done: <one line each> | none
Stopped: <the stop, and what would clear it> | no
```

### Audit

The agent finds the project's test command, runs the suite, and reads
the target code and its tests. It edits nothing. It reports each
behaviour that no test proves, and each existing test that proves
little: it asserts on its own mock, has no assertion, cannot fail,
covers only the success case, or repeats another test.

Each gap is written as a statement someone could check, the form an
acceptance criterion takes, with where its intent comes from. A gap with
no stated intent says what the code does now.

Behaviour that looks wrong and has no stated intent is not a gap: the
agent cannot say what it should do, and pinning it would lock the fault
in. It goes in a list of its own. When `linear-tdd` shows the audit to
the owner, they decide each one: say what it should do, which makes it a
criterion with the owner as its intent; pin it as it is; or leave it
out.

**Audit report:**

```
Job: audit   Target: <files>
Runner: <command> -> <result>

Gaps, most important first:
1. <behaviour, as a checkable statement> -- untested | weak: <why>
   Where:  <file>:<line>
   Intent: <the document that states it> | none (read from the code)
2. ...

Looks wrong, no stated intent:
- <what the code does, and why it looks wrong>   Where: <file>:<line>

Existing tests that prove little: <path>::<name>, <why>
Not read: <what it left out, and why> | nothing
```

### The linear-tdd flow

1. **Explore.** The code named, the project's instructions, whether
   Linear is available, whether an issue already covers this, and
   whether the project has a test runner. With no runner, say so and
   end: every criterion here needs a test.
2. **Is it this skill's work?** If the request is for new behaviour, say
   so and offer `linear-quick-fix` or `linear-brainstorming`.
3. **Play back, then ask** which code is in scope, one question at a
   time, in a dialog.
4. **Dispatch the audit.**
5. **Show the gap list** in a dialog, with the "looks wrong" list beside
   it. The owner trims it, adds to it, and decides each "looks wrong"
   entry. Nothing is written before their yes.
6. **Linear, if available.** Show the issue as it would be filed: one
   issue, the approved list as its acceptance criteria, the plan doc's
   path in its agent notes. File it on a yes. One issue however long the
   list is.
7. **Branch.** Ask worktree or branch here, as `linear-quick-fix` does,
   named from the issue where there is one. Never the default branch.
8. **Write the plan doc**, on that branch:
   `docs/plans/YYYY-MM-DD-<topic>-tests-plan.md`, in the task format
   `linear-writing-plans` uses, as one task, with
   `Design: none (from an audit)` and each approved gap as an acceptance
   criterion with its intent source. Its `Linear:` line holds the issue,
   `not available` or `not used`. Always written, with or without
   Linear. Commit it, so the tree is clean.
9. **Go.** One yes, then dispatch the build. A list of more than about
   eight criteria goes in batches, one dispatch after another, each
   brief naming its lines.
10. **Close the record.** Re-run the checks the report names. Tick each
    proved or pinned criterion in the plan doc, and in the issue if
    there is one; add the `Done in <base7>..<head7>` comment. If every
    criterion is ticked, move the issue to done. If one is not, the
    issue stays in progress with a comment saying what it needs, as the
    other skills do. Commit the plan doc.
11. **Final message**: what was proved, what was pinned, product code
    changed, suspected bugs, not proved, noticed. Then the merge, pull
    request or keep question.

A run that stopped partway is resumed by `linear-tdd`: the plan doc's
ticks and `git log` say where it got to. Because the plan doc is in the
ordinary task format, `linear-executing-plans` can build it too.

If the agent can't be dispatched, `linear-tdd` reads
`agents/tdd-builder.md` from the plugin and follows it in the main
session, with the same two passes and the same gate between them, and
says so in its final message. It keeps no inline copy of the rules. If
it can't read that file either, it says the skill needs the agent and
stops.

### In linear-executing-plans and linear-quick-fix

Take the task as today, then dispatch the build with the task's issue
and plan doc task as `Criteria`, and the design as `Intent`. When the
report comes back, re-run the checks it names, then apply the existing
completion contract and record step unchanged. The agent's rulings are
recorded by the skill as `Ruling:` comments on the issue.

The skill is the only writer of the record. That keeps every Linear
write in the session the owner can see, and makes the record step the
same whether the agent or the inline fallback did the work.

Each skill keeps a short inline version of the loop for the fallback,
and says that the agent file is the full statement of it.

`linear-executing-plans` gains one line in its setup: a plan whose
`Design:` line says `none (from an audit)` has no design to read; the
plan is the authority, and each criterion names its own intent source.

**When the agent reports a stop**, the skill never runs the loop inline
to get past it. It clears what the stop names, or records it:

- No runner, for a criterion that needs a test: that criterion couldn't
  be proved here. It stays unticked and the issue stays in progress, by
  the existing rule.
- The target's own tests are already red: something that should pass is
  failing. The skill finds the cause, by its existing rule, then
  dispatches again.
- The default branch, or a tree with someone else's changes: the skill
  puts that right, as its setup says, then dispatches again.

### Errors and edge cases

Before the agent writes anything:

| Case | What happens |
|---|---|
| A criterion needs a test, the project has no runner and the task adds none | That criterion is not proved; the agent reports what it looked for. Command-proved criteria carry on. Nothing unplanned is installed. |
| On the default branch without the owner's say-so in the brief, or the tree holds changes that are not its own | The agent refuses to write and reports. |
| The suite is already red | It records the failures as a baseline. Failures outside the target: carry on and list them. Failures in the target's own tests: stop. |
| The request to `linear-tdd` is new behaviour | The skill offers `linear-quick-fix` or `linear-brainstorming`. |
| The audit finds no gaps | It says so. No plan doc, no issue. |
| The target is too big to read | It reports the gaps it found and what it did not read; the skill asks the owner to narrow it. |

While building:

| Case | What happens |
|---|---|
| A criterion that needs production or a credential | Not proved, reported. The skill leaves it unticked. |
| Tidying breaks another test | The tidy is reverted. A test is never weakened to get green. |
| Something outside the process (network, clock) | Mocked. A test never asserts on its own mock. |

Around the agent:

| Case | What happens |
|---|---|
| The agent can't be dispatched | `linear-executing-plans` and `linear-quick-fix` run their short inline loop. `linear-tdd` reads the agent file and follows it. Each says so in its final message. |
| The agent reports a stop | The skill clears it or records it, as above. It does not go inline to get past it. |
| The report says pass and the skill's re-run fails | Not done. One re-dispatch with the failure output; if it fails again the skill takes the task inline. |
| The agent is cut off with no report | The skill reads `git log` and `git status`, then re-dispatches once for the criteria with no evidence, saying the tree may hold an interrupted change. |
| Linear absent or declined | The brief points at the plan doc, with no commit tag. The plan doc is the record, as the skills' "Without Linear" sections say. |
| The agent can't read the issue it was given | It uses the plan doc task the brief also carries. |

## Decisions

The owner's, as they made them:

1. The agent builds test first, red, green, refactor. It is one builder
   with two ways in: handed tasks by the two skills, and pointed
   directly at under-tested code.
2. The `SessionStart` tool-check hook is left out.
3. A failing test on existing code is fixed only where the intended
   behaviour is written down. A guess is reported.
4. For under-tested code, the owner approves the gap list before any
   test is written.
5. The approved list is always written to a plan doc. A Linear issue is
   added on top when Linear is there and wanted.
6. Proof is a project in `docs/proofs/`.
7. Approach A: a front-door skill.
8. Linear project: "h3nr7 coding tools".
9. The skill is named `linear-tdd`.
10. The skill records. The agent reads Linear and never writes to it.
11. Behaviour that already exists is pinned: break the code, watch the
    test fail, restore.
12. The proof may file one real issue in the H3N team.

My calls:

- No `tools` line on the agent, so Linear is inherited under any name.
  The research note's explicit list would have shut Linear out.
- No worktree isolation, since it would branch from the default branch.
- The agent cannot spawn agents.
- The agent's description does not invite automatic dispatch.
- The brief's field list lives in the agent file.
- One dispatch per task, in order, never in parallel.
- A gap list is one task and one issue however long; more than about
  eight criteria are built in batches.
- The tests plan doc's name and its `Design: none (from an audit)` line.
- Re-dispatch once, then inline.
- The baseline rule for a suite that is already red.
- Suspected bugs go in the final message; no issue is filed for them.
- Deleting existing tests and refactoring for testability are out.
- The README credits the article.
- Proof runs happen in a temporary copy of the seed with its own git
  repo; only the seed and the README are committed.
- The fallback proof denies the agent tool for the session.

From the builder check, a fresh read of this doc on 2026-12-09. All
mine:

- The no-runner stop applies per criterion, and only to criteria that
  need a test. The agent installs what a planned task names and nothing
  else.
- An agent stop is never bypassed by going inline; the skill clears it
  or records it.
- The agent accepts the default branch only on the owner's say-so,
  passed in the brief by `linear-executing-plans`.
- The audit lists "looks wrong, no stated intent" apart from the gaps,
  and the owner decides each entry at the approval. The owner's own
  statement is stated intent.
- An unticked criterion leaves a `linear-tdd` issue in progress.
- In `linear-tdd` the order is issue, branch, plan doc, commit, then
  dispatch, so the agent starts on a clean tree and the doc is on the
  branch it works on.
- `linear-executing-plans` gains one setup line for a plan with no
  design.
- With criteria given inline, the commit body lists the lines proved.
- `linear-tdd`'s fallback reads the agent file; it keeps no copy.
- The builder drives the proof runs, as below.

The owner, after the walk-through: write the plan once the builder check
has passed, and build it through on a new feature branch. The branch is
`feature/tdd-builder`, named as `feature/references` and
`feature/ui-reference` were.

## How we'd know it works

Nothing here can be unit-tested: it is prompts. Each behaviour is proved
by a run against a seeded project, recorded in the proof's README with
the prompt used, the agent's report, `git log --oneline`, the outcome,
the date and the plugin version.

**The seed**, `docs/proofs/tdd-proof/`: a small TypeScript and Vitest
project, the stack `docs/proofs/ui-proof` uses. One module with known
faults: a function with no tests; a test that only asserts on its own
mock; a test of the success case with the error case missing; one bug
that contradicts the seed's README; one odd behaviour with no stated
intent. And a small plan doc with one planned task of three criteria.
The first four are gaps. The fifth belongs under "Looks wrong, no stated
intent".

**Who drives.** The builder runs each proof in a nested Claude Code
session that loads the plugin from this working tree, and answers the
skills' gates as the owner would. The README says, for each gate, what
was asked and that the builder answered it. A run that can't be driven
that way is recorded as not proved, with what the owner would need to do
to run it.

| # | Run | Passes when |
|---|---|---|
| 1 | `claude plugin validate .` | It is clean, and the agent is listed as `h3nr7-coding-tools:tdd-builder`. |
| 2 | Audit of the module | The list names the four seeded gaps, the oddity is under "Looks wrong", and `git status` is clean afterwards. |
| 3 | `linear-tdd`, end to end, with Linear | The gap list is shown before anything is written. The plan doc is written. The issue is shown, then filed in "h3nr7 coding tools". Every criterion has a red and a green in the report. Behaviour that already worked is reported as pinned. The README bug is fixed. The oddity is left out at the approval, named in the final message, and its code untouched. The plan doc is committed before the build is dispatched. Commits are on a branch. The plan doc and the issue are ticked, and the issue is Done. |
| 4 | `linear-executing-plans` on the planned task, without Linear | The task goes to the agent, the skill re-runs the checks, and the plan doc is ticked with the commit range. |
| 5 | `linear-quick-fix`, one done-when line, without Linear | The line goes to the agent, the report has its red and green, the skill re-runs the checks, and the commit message's body carries the line. |
| 6 | Run 4, and the audit half of run 3, with agent dispatch denied | `linear-executing-plans` runs its inline loop. `linear-tdd` reads the agent file and returns the gap list. Each final message says the agent was not used. |
| 7 | The stops | With no test runner, a criterion that needs a test is reported as not proved and nothing is installed. On the default branch, with no say-so in the brief, the agent refuses to write. |

Run 3 files one real issue, titled so it is plainly a proof run. It
stays in Linear as the evidence.

## Left to the builder

- The wording of the agent file and of `linear-tdd`, in the voice of the
  existing skills.
- The exact name of the agent-spawning tool to disallow, the flag that
  denies it for run 6, and the way to load the plugin from a working
  tree in a nested session, all checked against the docs at build time.
- How the agent finds a project's test command across languages. The
  project's instructions first, then its manifest's scripts, then the
  language's convention.
- The seed project's module and its faults, within the list above.
- Whether `linear-tdd` needs a `references/` file, or fits in its
  SKILL.md.
- How short the inline fallback in the two skills can be while still
  being enough to run from.

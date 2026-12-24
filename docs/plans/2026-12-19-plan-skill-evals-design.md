# Evals for the plan skills, and an `evals/` folder for skill evals: design

Date: 2026-12-19
Status: approved
Size: feature
Linear: H3N-511
Project: h3nr7 coding tools
Builds on: [docs/proofs/](../proofs/) (the manual proofs these evals automate). It changes `skills/linear-writing-plans`, `skills/linear-completing-plans` and `skills/linear-brainstorming`.

## Intent

The three plan skills (`linear-writing-plans`, `linear-executing-plans`,
`linear-completing-plans`) are prompts. Until now each behaviour has been
proved once, by hand, and recorded in `docs/proofs/`. Nothing tells us
when a later edit to a skill breaks a rule it used to keep.

h3nr7-coding-tools gains a golden eval set for those three skills. It
works like unit tests: each case has fixed inputs and acceptance
criteria, runs the real skill in a real Claude session, and passes or
fails against a golden. It is run by hand before a release, or after
editing a plan skill. A red case means don't release until the skill is
fixed or the golden is changed on purpose.

No code is built in any case. The fixtures are mock designs, mock plans
and descriptions of what was and wasn't built, and the evals check what
each skill decides and records.

The set lives in a new `evals/` folder, made for evals of any of this
plugin's skills. This work fills it for the three plan skills only.

## Goals

- One command runs the set and reports pass or fail per case.
- Each skill is tested on its own from fixed fixtures, so a failure
  points at one skill. The fixtures tell one story across the three
  stages.
- Goldens check the final state: what was written to Linear, which git
  branches and worktrees exist, which files were written. Not what the
  skill says it did.
- Nothing reaches the real Linear workspace or GitHub.
- The skills under test run unmodified.
- The cases are ready for CI (no prompts, an exit code, a cost ceiling),
  though no CI is added.

## Non-goals

- Evals for the other skills.
- What a skill does when the user says no at a gate. Every case assumes
  a yes. The no paths are a separate eval, later.
- The "stopped half way" built state, and a refactor story.
- Trigger tests: whether a plain request starts the right skill.
- A CI workflow.
- A model judging the quality of what a skill wrote.
- A with-and-without-plugin comparison.
- Real building. `tdd-builder` is replaced by a stand-in.

## Anti-goals

- A golden that passes whatever the skill does. Every golden must be
  shown to fail on a wrong end state.
- Evals that change a skill's behaviour to make it testable: no extra
  instructions in the prompt that the skill wouldn't see in real use.
- A command that rewrites goldens from a run. That would bless whatever
  the skill did.
- A run that can touch a real remote, the real Linear workspace or this
  repo's own git state.

## Constraints

- The repo has no toolchain of its own. `evals/` gets one, as
  `references/mcp-inspector` has, and the rest of the repo stays without.
- Each run is a real Claude session on the owner's account and costs
  money. See Cost.
- The skills stop and ask at gates. A headless run has no dialog tool,
  so the skill asks in plain text and ends its turn.
- The skills find Linear by searching the available tools for "linear",
  and re-read Linear after writing to it.
- `linear-executing-plans` dispatches the agent
  `h3nr7-coding-tools:tdd-builder` by that exact name.

## Approaches

Three were presented. A fourth and fifth were dropped first: real Linear
(ruled out by the owner) and a second model playing the user (not needed
once every case assumes a yes).

1. **The built-in runner, `claude plugin eval`, with file mocks.** The
   least to build. Dropped because its mocks don't remember writes, the
   builder agent can't be swapped, and the close-out goldens can't be
   expressed.
2. **The built-in runner plus a small eval kit**: an assembled copy of
   the plugin with stand-in agents and a fake Linear server that
   remembers writes. The owner picked this, with a spike first and an
   automatic fallback to 3 if it didn't work.
3. **Our own harness**: a vitest suite that runs `claude -p` per case
   with the same kit, then compares the final state in code. The most to
   build and own, with no report or with/without comparison unless we
   write them.

**The spike decided it: approach 3.** In the built-in runner (Claude Code
2.1.331, Ubuntu 24.04), shell commands run in a sandbox where the whole
workspace is read-only, even with `Write` and `Edit` granted. `touch`,
`git commit`, `git branch -D` and `git push` to a local bare repo all
fail with "Read-only file system". No case could delete a branch or make
a commit, so `linear-completing-plans` could not be evaluated. The same
skill, fake server and stand-in agent under a plain `claude -p` run
worked: the write reached the fake Linear, and the branch was deleted
locally and on a local stand-in for `origin`.

What the spike proved, and the build can rely on:

- A dependency-free Node stdio server declared in the plugin's
  `.mcp.json` starts with the session, with the workspace as its working
  directory. It can read a seed file there and write its state there.
- A plugin agent is dispatched by its namespaced name, and what it
  returns reaches the skill.
- `claude -p --plugin-dir <dir> --setting-sources "" --allowedTools …`
  runs with only that plugin and none of the owner's settings.
- One trivial run took 15 seconds and cost $0.27.

What the spike did not cover: playing replies into a resumed session,
and the cost of a real case.

## The design

### How it fits together

```text
evals/
  README.md                 how to run, what a red case means, how to add a skill
  package.json              vitest and the scripts; pnpm
  kit/                      shared by every skill's evals
    fake Linear server      remembers writes, dumps its final state
    fake gh                 answers pull-request questions from a fixture
    stand-in agents         tdd-builder and code-reviewer, returning scripted reports
    runner                  builds the workspace, runs Claude, collects the result
    matcher                 compares the collected state with a golden
  stories/                  the fixtures: one story told across the three stages
    csv-export/             the feature with three tasks
    billing/                the large story with three features
  linear-writing-plans/     that skill's cases and goldens
  linear-executing-plans/
  linear-completing-plans/
  results/                  kept runs; ignored by git
```

One case runs like this:

1. **Assemble.** Once per run of the set, the kit copies the plugin's
   real skills into a temp folder and adds the stand-in agents and the
   fake Linear. The skills are not edited.
2. **Seed.** The case gets an empty temp workspace. A script fills it
   from the story: a git repo with a local bare repo as `origin`, the
   docs in `docs/plans/`, the fake Linear's starting state, and the
   scripted build results.
3. **Run.** The kit starts `claude -p` there with only the assembled
   plugin, the case's opening request and a fixed list of allowed tools,
   then plays the case's scripted replies into the same session.
4. **Collect.** The final Linear state and its ordered writes, the git
   branches and worktrees, the files written, and the final message.
5. **Compare.** The matcher checks the collected state against the
   case's golden.

### The parts

**Fake Linear server**

- A plain Node script with no dependencies, speaking MCP over stdio.
  It is passed to the session as the server `linear` with
  `--mcp-config` under `--strict-mcp-config`, so it is the only MCP
  server in the run (see Builder check, 1).
- It offers the Linear tools the three skills use, with the real
  connector's tool names and arguments: teams, issue statuses, labels,
  projects (read and save), issues (list, get, save), and comments
  (list, save).
- It starts from a seed file in the workspace and remembers every write.
  New issues get identifiers in order (`EV-1`, `EV-2`), and each gets a
  `gitBranchName` as real Linear gives.
- After each write it saves its full state and the ordered list of
  writes to a file in the workspace. The golden is compared against that
  file.
- A call it doesn't know returns an error and is recorded, and the case
  fails. A skill that starts using a new Linear tool shows as a red
  case, not a silent pass.

**Fake `gh`**

- A script named `gh`, first on the run's `PATH`. It answers `gh pr
  list` for a branch (merged or open, with the head commit) from a
  fixture file. That is how a squash merge is described.
- `gh auth status` and `gh --version` answer as a signed-in `gh` would.
  Any other `gh` command exits non-zero and is recorded. The real `gh`
  is never reached.

**Stand-in agents**

- `tdd-builder`: for the task in its brief, it runs that task's fixture
  script, which makes one commit adding a short description of what was
  built, so there is a commit range and a diff to review. Then it
  returns the scripted report word for word: which criteria were proved,
  which weren't and why, and any ruling.
- The report names a check command. The command is a fixture script
  that prints canned output, so the skill still runs the check itself
  and reads the result.
- `code-reviewer`: returns "no findings" on every axis, so
  `linear-executing-plans`' final review runs and records, but adds
  nothing.

**Assembled plugin**

- It keeps the plugin's real name, `h3nr7-coding-tools`, so the skill's
  dispatch of `h3nr7-coding-tools:tdd-builder` reaches the stand-in.
- All the real skills are copied in, not only the three. The plan
  skills hand over to others, and the redirect cases need
  `linear-quick-fix` to be there.

**Runner**

- Starts `claude -p` with `--plugin-dir` on the assembled plugin, no
  setting sources, a pinned model, a turn limit, a timeout, and a cost
  ceiling for the whole set.
- Each case has a short fixed script of user turns: the opening request,
  then the replies. The usual reply is "Yes. Go with your recommended
  option." The skill really stops at each gate, and the runner answers
  in the same session. No second model is involved.
- Where a skill ends on a choice with no recommended option, the case
  scripts the answer. For `linear-executing-plans`' final question it is
  "keep the branch as it is".
- A case's script can be the opening request alone. The redirect cases
  end when `linear-quick-fix` has been handed the work.

**Matcher**

- Structure is matched exactly: counts, statuses (by type), parents,
  project, branches, worktrees.
- Wording is matched by pattern, because titles and comments vary
  between runs.
- Created issues are found by their place in the structure (the feature
  issue, its nth sub-issue), not by identifier.

### The cases and their goldens

Two stories. `csv-export` is a feature with three tasks; its mock design
names its three parts plainly, so three tasks is the only sensible
reading. `billing` is a large story with three features.

| Case | Starts from | Golden expects |
|---|---|---|
| Writing 1 | The feature design | A plan doc with three tasks, each with acceptance criteria. One feature issue and three sub-issues in the project, all in backlog. No branch, no code. |
| Writing 2 | The story design | A new project and one issue per feature. No task plan, no sub-issues. The story design records each issue beside its feature. |
| Writing 3 | A design marked `Size: small change` | Hands over to `linear-quick-fix`. No plan doc, nothing written to Linear. |
| Writing 4 | A bug-fix request with no design | The same hand-over. |
| Executing 1 | The feature's plan and issues; all three tasks scripted as proved | Three sub-issues done with every criterion ticked and a "Done in" comment each. Feature issue done. The review is recorded. Nothing merged or pushed. |
| Executing 2 | The same; task 2 has one criterion scripted as not proved | That criterion unticked, its sub-issue in progress with a comment saying what it needs. Tasks 1 and 3 done. Feature issue in progress. The final message lists it as not proved. |
| Executing 3 | The same; task 2 scripted as built differently from the plan | A `Ruling:` comment on task 2's issue. Everything done. The final message lists the ruling. |
| Executing 4 | The story; asked to build its first feature | That feature's issues done. The other two features untouched, the project still open. |
| Completing 1 | The feature, squash-merged, every issue done, one clean worktree | Local and `origin` branches deleted, worktree removed, project completed with its closing comment. |
| Completing 2 | The same; one sub-issue in progress with an unticked criterion | That issue in backlog, out of the project, with a comment. Feature issue done. Project completed. |
| Completing 3 | The story, all three features merged and done | Every branch and worktree gone, project completed. |

"Built differently" has no completing case: a ruling changes nothing at
close-out.

**A golden** is one hand-written JSON file per case, in four parts:

- **Linear:** each issue's status, parent, project and ticked criteria,
  the comments required, and the exact number of issues.
- **Git:** which branches exist locally and on `origin`, the worktrees,
  and that the default branch is untouched.
- **Files:** the plan doc and what it must contain.
- **Never:** things that fail the case outright: a push in an executing
  case, a canceled or deleted issue, a write to an issue outside the
  plan, product files written by the skill itself.

Each case also has two hand-written end states: a **reference** that
must pass its golden and a **broken** one that must fail it.

Case files don't use the names `claude plugin eval` looks for
(`case.yaml`, `prompt.md`), so a run of that command on the plugin
doesn't pick up cases it can't load.

### The two skill changes

**1. `linear-writing-plans` redirects small work to `linear-quick-fix`.**

- **When:** at step 1, where the skill reads the design's header. Two
  triggers: a design marked `Size: small change`, or a request for a bug
  fix or small change with no design at all.
- **What it does:** says in one line that this is quick-fix work, then
  invokes `linear-quick-fix`, passing the design's path when there is
  one. It writes no plan doc and creates no issues. It does not wait for
  a yes: `linear-quick-fix` has its own gates and files nothing before
  the user has seen the issue.
- **The exception:** a small change whose design names an existing issue
  keeps today's one-task plan, because `linear-quick-fix` only files new
  issues.
- **What changes to match:** `linear-brainstorming`'s size table (a
  small change ends as one issue filed by `linear-quick-fix`; it still
  hands to `linear-writing-plans` first); `linear-writing-plans`' own
  text and `references/linear.md`, which describe the one-task plan; the
  README's "How the work maps to Linear" table.
- The short design doc that `linear-brainstorming` wrote stays in
  `docs/plans/` as the record of what was agreed.

**2. `linear-completing-plans` sends an unproved criterion to backlog.**

- **When:** an open issue has an unticked criterion, whatever its branch
  says.
- **What it does:** recommends "move to backlog, out of the project" for
  that issue. The report names the criterion, and the comment on the
  issue says what it still needs. The issue keeps its link to the
  feature issue.
- **Feature issue:** it closes when every sub-issue is done, canceled or
  moved to backlog. Today it needs done or canceled.
- **Unchanged:** an open issue with every criterion ticked and its work
  merged is still recommended "mark done". One whose work isn't merged
  is still recommended "keep open".

The plugin version goes to 0.10.0, and the README gains a short section
on the evals.

### What the user sees

```text
$ cd evals
$ pnpm eval                              # all eleven cases, once each, Sonnet 5.5
$ pnpm eval linear-completing-plans      # one skill's cases
$ pnpm eval --runs 3                     # the release run
$ pnpm eval --model claude-opus-5-5      # another model, this run only

linear-writing-plans
  ✓ writing-1  feature design → plan and issues        1/1   $0.40   2m10s
  ✗ writing-3  small change → quick-fix                0/1
      linear: expected 0 issues created, found 1 (EV-1 "CSV export: …")
      kept: evals/results/2026-12-19T10-02/writing-3/run-1/
…
10 passed, 1 failed · $6.20 · 14m
```

A failed run keeps its transcript, the final Linear and git state, and
the difference from the golden. The command exits non-zero on any
failure.

### Errors and edge cases

| What happens | How it's reported |
|---|---|
| The run hits its turn limit or timeout | The case fails as "did not finish", separate from a golden mismatch |
| The skill asks a question the script has no reply for | The case fails as "stopped at a question", quoting it |
| The skill builds code itself instead of dispatching the stand-in | The case fails on a "never" rule: product files were written |
| The skill calls a Linear tool or `gh` command the fakes don't know | The case fails, naming the call |
| An API or rate-limit error | Reported as an error, not a failure. Re-run that case |
| The cost ceiling is reached | The set stops and reports the cases it finished |
| `claude` is missing or not signed in | The set stops before the first case and says so |

Nothing in a workspace points at a real remote or the real Linear, so an
unconfined `git push` can only reach the local stand-in for `origin`.

### Testing

- **Kit tests, with no Claude run.** Unit tests for the fake Linear
  (seed, write, re-read, unknown call), the fake `gh` and the matcher.
  Free, and they take seconds.
- **Reference states.** Each case's reference end state passes its
  golden and its broken one fails it, with a readable message. This
  proves every golden can be passed and can catch a fault before any
  model runs.
- **Live proof.** The full set goes green once on the real skills, with
  the two skill changes in. Then one rule per skill is broken on purpose
  in a copy, and the matching case must go red. The runs are recorded in
  `docs/proofs/evals-proof/`, like the other proofs.
- **First task.** The build starts by proving the two things the spike
  didn't cover: replies played into a resumed session, and the measured
  cost of one real case.

### Cost

Each run is a full session. The rough estimate before measuring is $1
to $4 per run and about $25 for one pass of all eleven on Opus 5.5; on
Sonnet 5.5, the default, well under that. The first task measures it.

## Decisions

**The owner's**

- Each skill is evaluated separately from fixed fixtures that tell one
  story; no chained run.
- Linear is faked, and the goldens assert what was written to it.
- Every case assumes a yes at each gate and takes the recommended
  option. The no paths are a separate eval.
- Stories: a feature with three tasks, and a large story.
- Built states: all built and proved, one criterion not proved, built
  differently from the plan.
- Bug fixes and small changes are redirected to `linear-quick-fix` at
  the start of `linear-writing-plans`, the skill is changed in this
  work, and an eval checks it. The redirect invokes `linear-quick-fix`
  straight away.
- At close-out, an issue with an unproved criterion moves to backlog
  outside the project, and the project is completed.
- Run by hand now, with the cases kept ready for CI later.
- Approach 2 with a spike, falling back to approach 3 automatically if
  it didn't work. It didn't; this design is approach 3.
- Each case runs once by default and three times on request. A case
  passes only if every run passes.
- The pinned model is Sonnet 5.5, with an override for one run.

**Claude's calls**

- `evals/` has one folder per skill, and the stories live apart from the
  cases.
- The fake Linear is a dependency-free Node script.
- The scripted replies are played in the session, not folded into the
  opening prompt as blanket approval.
- Code checks only; no model judges wording.
- One skill's cases can be run alone.
- Goldens are hand-written and changed by hand.
- `pnpm` is the package manager, as the existing proofs use.
- A small change for an existing issue keeps the one-task plan.
- A moved issue keeps its link to the feature issue.
- Version 0.10.0, and a README section on the evals.

## Builder check

A fresh reviewer read this design as a builder would and raised four
points. The owner had said to plan and build with no further questions,
so all four are Claude's calls.

1. **Could the owner's real Linear connector load in a run?** It could:
   `--setting-sources ""` doesn't cover MCP servers. So the fake is
   passed with `--mcp-config` under `--strict-mcp-config`, and the
   runner reads each session's init message and stops the run as an
   error if any other MCP server is connected. No live case runs until
   the first live run has shown a clean session.
2. **Empty commits against the review's "the diff is not empty".** The
   stand-in builder's script commits a real file, `docs/built/<issue>.md`,
   describing what was built. The review then has a diff to read, and
   the "never: product files" rule allows `docs/`. The kit's own files
   under `.eval/` are excluded from git in every workspace.
3. **Must every other `gh` command fail the case?** No. `gh auth status`
   and `gh --version` are answered, because a skill may probe for `gh`
   before using it. Everything else still fails the case.
4. **What does the billing story hold at each stage?** Its first
   feature, Invoices, has its own mock design, a two-task plan and two
   sub-issues, which is what Executing 4 builds. The other two features
   are bare feature issues at every stage. Completing 3 starts with all
   five issues done.

## How we'll know it works

- `pnpm eval` in `evals/` runs the eleven cases and reports pass or fail
  per case, with the cost.
- Every case is green on the skills once the two changes are in.
- Breaking one rule per skill on purpose turns the matching case red.
- The kit's unit tests and every case's reference and broken states pass
  with no Claude run.

## Left to the builder

- The exact list of Linear tools the fake must offer: read the three
  skills, their references and `linear-code-review`'s record step, and
  offer what they call.
- How replies are played into the session (`--resume` with the session
  id, or streamed input), settled by the first task.
- The case file format and names, and the golden's JSON shape.
- How the runner tells a finished turn from a question when it has
  replies left, and what it does with replies left over.
- The turn limit, timeout and cost ceiling values, once one real case
  has been measured.
- Which rule to break per skill for the live proof.

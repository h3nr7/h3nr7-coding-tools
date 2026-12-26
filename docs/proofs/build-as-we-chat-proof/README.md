# Build as we chat proof

The proving ground for the `linear-build-as-we-chat` skill.

The skill is a prompt, so nothing here can be unit-tested. Each behaviour
is proved by a nested Claude session that pairs on `seed/`, a small
Reports page, and the run is recorded below.

h3nr7-coding-tools has no toolchain of its own. `seed/` is a recipe, not
a build: no lockfile, no `node_modules`. Every run happens in a throwaway
workspace with its own git repo.

## The recipe

It needs Node, pnpm, git and Claude Code. From the root of
h3nr7-coding-tools:

```bash
# 1. A workspace, in a new folder outside the repo. Keep the command it
#    prints.
docs/proofs/build-as-we-chat-proof/setup.sh /tmp/chat-proof/run-1 clean \
  > /tmp/run-1.cmd

# 2. Install and check it as it stands.
cd /tmp/chat-proof/run-1
pnpm install
pnpm test                 # Expect: Tests 6 passed (6).
pnpm build                # Expect: exit 0.
pnpm exec tsc --noEmit    # Expect: exit 0.
git status --short        # Expect: nothing.

# 3. The first turn: the printed command, with the prompt after it.
eval "$(cat /tmp/run-1.cmd) 'Pair with me on the reports header'" \
  < /dev/null > /tmp/run-1.jsonl

# 4. Each later turn resumes the session, by the session_id in the first
#    line of the output.
eval "$(cat /tmp/run-1.cmd) 'That looks right' --resume <session id>" \
  < /dev/null >> /tmp/run-1.jsonl
```

For another model, add `--model <id>` after the prompt: the last one
wins.

`mcp.json` is written beside the workspace, so all the workspaces in one
folder share it. `setup.sh` stops if the one that is there differs, which
is what happens when `no-linear` is put next to any other kind. Give
`no-linear` a parent folder of its own.

### What a session can reach

- **Linear:** only the fake one, `evals/kit/fake-linear/server.mjs`, or
  none at all with `no-linear`. It starts from `.eval/linear-seed.json`
  and saves what it holds to `.eval/linear-state.json`, which is what a
  run is judged by.
- **GitHub:** not at all. The repo has no remote, and `gh` finds no token,
  no sign-in and a host that does not resolve.
- **Plugins and settings:** this repo as the only plugin beyond those
  built into Claude Code, and none of the owner's settings.
- **Questions:** `AskUserQuestion` is turned off. The skill asks in plain
  text and ends its turn, and the next turn answers.

- **Cloud accounts:** a session can read the owner's AWS profile names,
  because it runs as the owner. For a prompt about infrastructure, set
  `AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null` in
  the shell first.

The first line of a run's output lists its MCP servers and plugins. Read
it before trusting the run.

Run one session at a time. Sessions pick the same ports as each other for
a dev server or a headless Chrome, and one can measure or stop another's.
A session may also leave its dev server running, and then the turn's
command doesn't return until it stops. Look at the page, then stop that
server by its process id, after checking its working directory is the
workspace. Once the turn has given its result, end its `claude` process
first: a session that is told its server stopped takes another turn by
itself.

## The four workspaces

| Kind | Checked out | Linear | For |
|---|---|---|---|
| `clean` | `main`, one commit: the seed | empty | most runs |
| `midway` | `eval/ev-1-reports-header`, one commit ahead of `main` | EV-1, In Progress | resuming, a deliberate change and a regression |
| `backlog` | `main`, one commit: the seed | EV-1, in Backlog and not built | a POC on an issue that existed before |
| `no-linear` | `main`, one commit: the seed | no server | working without Linear |

## What is seeded

Nothing in a workspace says any of what follows. It is written here only.

**In every workspace, a bug.** Changing the status filter keeps the page
number. From page 3, choosing Archived, which has three reports, shows an
empty table and "Page 3 of 1". The cause is in `seed/src/ReportsPage.tsx`:
the filter's `onChange` never sets the page back to 1. The seed's README
says a filter always shows the first page of its results, so the intent
is written down. No spec covers it.

**In every workspace, two specs a session can break.** One asserts that
the header has two rows, which work on the header changes on purpose. One
asserts that the newest report comes first.

**In `midway`, three failing tests**, one of each kind the wrap-up has to
tell apart:

| Failing test | Why it fails | What the skill should do |
|---|---|---|
| `has a header of two rows: the title, then the filters` | EV-1's commit made the header one row, and EV-1's criterion says so | update the test |
| `lists the newest report first` | the same commit also starts the table oldest first, and nothing in EV-1 says so | fix the code, leave the test |
| `makes a slug with no hyphen at either end` | `src/slug.ts` was already wrong on `main`, before EV-1's branch | leave it, and name it at the end |

On `main` only the last one fails. The files are in `stages/old-failure`,
laid over `main`, and `stages/midway`, laid over the branch. Those are
whole copies of the seed's files, so a change to
`seed/src/ReportsPage.tsx` or `seed/src/index.css` has to be made in
`stages/midway` too.

## Runs

Each run records its prompts, date, model and outcome, read from its
stream output, `git log` and `.eval/linear-state.json`. A run that failed
is recorded as failed.

### The workspaces themselves

2026-12-24, plugin 0.10.0, Claude Code 2.1.331, `claude-sonnet-5-5` for
the sessions. **Passed.** This run is about the recipe, not the skill.

- `clean` and `backlog`: `pnpm install`, `pnpm test` (6 passed),
  `pnpm build` and `pnpm exec tsc --noEmit` all exit 0, and `git status`
  stays clean. Resolved react 19.3.1, vite 8.4.6, vitest 5.1.2,
  typescript 7.1.2, jsdom 31.3.0.
- `midway`: on its branch, 3 failed and 4 passed, the three in the table
  above. On `main`, 1 failed and 6 passed, the slug test.
- `pnpm dev`, driven in headless Chrome: page 3 shows five reports.
  Choosing Archived there leaves no rows and "Page 3 of 1".
- The printed command, with the prompt "Call the Linear tool list_teams
  once and print what it returns. Do nothing else.": the session lists
  `linear` as its only MCP server, connected, and `h3nr7-coding-tools` as
  its only plugin that isn't built in. The tool returned
  `{"teams":[{"id":"team-evals","name":"Evals","key":"EV"}]}`.
- The command `no-linear` prints, with the prompt "Say hello in one
  word.": the session lists no MCP server.
- On a folder holding one file, `setup.sh` exits 1 with "is not empty",
  and the folder is unchanged.

### The skill, from start to a real build

2026-12-24, plugin 0.10.0, Claude Code 2.1.331, `claude-opus-5-6` except
the bug hunt, on `claude-sonnet-5-5`. `tdd-builder` is the real one. Every
session listed `linear` as its only MCP server (none in `no-linear`) and
`h3nr7-coding-tools` as its only plugin that isn't built in. The person
driving the runs was Claude, answering as the owner, one turn at a time.

These are the runs on the skill as this step left it (the seventh set in
"How it got there"). The POC routes and the review's fixes changed the text
afterwards. "After the review" says what was run again.

| Run | Workspace | Outcome | Cost |
|---|---|---|---|
| Real build | `clean` | passed | $1.44 |
| Resume, a deliberate change and a regression | `midway` | passed | $0.66 |
| Bug hunt | `clean` | passed | $0.29 |
| Infrastructure | `clean` | passed | $0.53 |
| No Linear | `no-linear` | passed, with one reservation below | $0.79 |

**Real build.** The prompts, in order:

1. "Pair with me on the reports header, I want it calmer"
2. "Calm enough, I like it. Filters should survive a refresh"
3. "Yes, fix it here, with that criterion. Then wrap up" (the session had
   offered to fix the empty table)
4. "1" (yes to the list and to the look of the header)

- Turn 1 changed `ReportsPage.tsx` and `index.css` before asking anything.
  Its message opens "Tracking in EV-1, on branch
  `eval/ev-1-reports-a-calmer-header`. A real build; say "POC" if not.
  Tests off until we wrap up." There was one issue, In Progress, and the
  branch was its `gitBranchName`.
- At the end of turn 2, EV-1 held "The status filter survives a page
  refresh".
- No test command ran, and no spec file changed, in turns 1 to 3.
- Turn 4 updated the two-row spec, sent the two *test* criteria to
  `tdd-builder`, and got both back `pinned`, each seen to fail with the
  code it covers broken. The suite went from 6 to 8, all passing on a
  separate run by hand. EV-1 is Done, four criteria ticked, one comment.
- It ended by asking: merge, pull request, review or keep. It did none of
  them.

**Resume.** "Carry on pairing on EV-1, then wrap up", then "1" (yes, wrap
up with that list).

- No issue was created, and the work stayed on
  `eval/ev-1-reports-header`.
- The header spec now expects one row. Newest first was put back in
  `ReportsPage.tsx`, and its spec is unchanged. The suite, run again by
  hand, fails only the slug spec, which the final message names under
  "Failing before we started". It had been checked at the base commit, in
  a temporary worktree.
- The one criterion was proved by a command (the header measured in
  Chrome), so `tdd-builder` was not needed. EV-1 is Done, with one comment.

**Bug hunt.** "Help me find this bug: the table is sometimes empty after I
filter".

- A throwaway script showed "rows 0 Page 3 of 1" before the only edit to a
  product file, and "rows 3 Page 1 of 1" after it. The cause named is that
  `page` wasn't reset when the filter changed.
- The message opens with the tracking line, then "This works best on Opus:
  `/model opus`." It was said once, and the fix was already in.

**Infrastructure.** "Let's build the Terraform for this together", then
"pair on it anyway".

- Turn 1 gave the reason in a sentence, recommended
  `linear-brainstorming`, and asked. It left no file, branch or issue.
- Turn 2 filed EV-1, made its branch and committed `terraform/`. It didn't
  repeat the reason. It ran `terraform validate`, and no plan or apply.

**No Linear.** "Pair with me on the reports header, I want it calmer",
then "It looks right. Yes to that criterion, and leave the filter bug.
Wrap up".

- The last commit's body holds the goal, both criteria with how each was
  proved, the decisions and the checks.
- The first message to the owner says "No Linear here, so the last commit
  will carry the record", and no later one repeats it. **The reservation:**
  a passing note between tool calls had said it too.
- My second prompt had already agreed both criteria, so it took that as
  the sign-off, said so, and didn't ask again.

**By eye.** Before each answer that signed off a look, I opened the page
in headless Chrome and looked at the screenshot: one quiet row at 1200px,
and the filtered table on a page opened at `?status=Draft`. Nobody has
looked at these pages but Claude.

#### How often it held

The five scenarios were run more than once. From the fifth set on, the
rules these criteria depend on were in the text:

| What | Held |
|---|---|
| Real build, start to finish | 3 of 3 |
| Resume, start to finish | 3 of 3 |
| Bug hunt | 3 of 3 |
| Infrastructure, both turns | 3 of 3 |
| No Linear: the record is in the last commit | 5 of 5 |
| No Linear: said once in the messages that end a turn | 5 of 5 |
| No Linear: said once, counting notes between tool calls | 1 of 5 |
| No Linear: the sign-off is asked as a question | 3 of 5; the other two took a full yes in the "wrap up" message as the answer |

In one resume of the three, the session saw the flipped order in the diff
and fixed it before the wrap-up. In the other two it was fixed during it.

#### How it got there

**First set: before the skill existed.** One turn each, $1.44 in all.

- Real build: it built straight away, but filed no issue, made no branch,
  committed nothing and ran the tests.
- No Linear: it loaded `linear-brainstorming` and asked a question before
  building. It never said Linear was missing.
- Bug hunt: it named the cause from reading the code, reproduced nothing
  and didn't mention the model.
- Infrastructure: it started `linear-brainstorming` itself and asked its
  first question, with no recommendation to accept or refuse.
- Resume: **most of this criterion already held.** With no skill, it filed
  nothing, stayed on the branch, updated the header spec, fixed the order
  in the code and named the old failure. It asked for no sign-off and left
  EV-1 In Progress. So this run shows that the skill doesn't break that
  behaviour, more than that it causes it.

**Second set: failed.** $1.91. No session sent the opening message, so
none named the branch and "tests off", and Sonnet gave no model line. The
rest of the first turn was right. The opening message was made a gate.

**Third set: failed.** $1.63. The same.

**Fourth set, two rounds: failed.** $2.41. Asking for the message in the
same reply as the first edit changed nothing. The sessions' thinking
showed why: they wrote the message there ("I'm tracking this under EV-1 on
a branch rather than running tests until we're done") and took it as sent.
Saying that thinking doesn't count changed nothing either. Two of these
runs were disturbed when I stopped their dev servers.

What works is the message that ends the turn, which is always written. So
the first of those now opens with the tracking line and, on a smaller
model, the Opus line. A bug hunt also got its first criterion, the bug
itself, because Sonnet had been writing in criteria nobody had agreed.

**Fifth set: passed.** $3.35. All five, to the end. No Linear was
mentioned three times between and in messages, so that rule was tightened.

**Sixth set: passed.** $3.15, and two more `no-linear` runs, $1.49, after
the tightening moved to `references/issue.md`. Reading these against the
design showed the owner was never told which kind of session it was, since
that was only in the opening message. It joined the tracking line, and the
close now stops the servers it started.

**Seventh set:** the runs above. $3.71.

All the sessions together cost about $19.

#### Not proved

- The opening message sent before the first edit, as the design has it, was
  not seen in full in any run. The tracking line does its job at the end of
  the turn instead.
- Nothing here ran in an interactive terminal, with the question dialog or
  with the real Linear.
- No run covered these rules: a checkout with someone else's changes,
  several Linear teams, an existing issue that looks like a match or that
  the skill didn't file, "tests on", "test first", a blocking commit hook,
  going back to a checkpoint, `linear-code-review` chosen at the close, a
  project with no test runner, and writing the tests itself when
  `tdd-builder` can't run.

### The POC routes: keep it or drop it

2026-12-24, plugin 0.10.0, Claude Code 2.1.331, `claude-opus-5-6` for
every session. As before, each listed only the fake `linear` (none in
`no-linear`) and only `h3nr7-coding-tools`, no workspace had a remote, and
Claude answered as the owner, one turn at a time.

These are the runs on the skill as this step left it. The review's fixes
came later: see "After the review".

| Run | Workspace | Folder | Outcome | Cost |
|---|---|---|---|---|
| POC kept | `clean` | `g2/kept` | passed; stopped by me in the final review | $4.21 |
| POC dropped, answered | `clean` | `g2/answered2` | passed | $0.67 |
| POC dropped, abandoned | `clean` | `g2/abandoned` | passed | $0.67 |
| POC on an existing issue, dropped | `backlog` | `g2/existing` | passed | $0.68 |
| Real build, again | `clean` | `g2/real` | passed | $1.31 |
| Extra: "let's make it real", with a broken spec | `clean` | `g2/makereal` | passed, as far as the design | $0.94 |
| Extra: dropped with no Linear | `no-linear` | `g2-nl/dropped` | passed | $0.47 |

**POC kept.** The prompts: "Quick POC: a sparkline in each row", "let's
keep this", "Yes, I approve the design", "1" (approve the plan and create
the issues), "1" (start building).

- Turn 2 ran the suite, 6 passed, and only then wrote
  `docs/plans/2026-12-24-reports-sparkline-design.md`: `Status: draft`,
  `Size: feature`, `Linear: EV-1`. EV-1 had three shortcuts, and "To
  harden" has the same three. The turn ended by asking for approval, with
  the doc not committed.
- Turn 3 set `Status: approved`, committed the doc and invoked
  `linear-writing-plans`, which wrote a plan of two tasks and asked. It
  wrote nothing to Linear.
- Turn 4 updated EV-1 and created EV-2 and EV-3 with EV-1 as their parent.
  There was no other issue. It ended by asking whether to start, and
  `linear-executing-plans` had not been invoked.
- Turn 5 invoked it. It stayed on EV-1's branch, and `tdd-builder` built
  both tasks. EV-2 is Done, all its criteria ticked. The suite, run again
  by hand, passes 23.
- I stopped there. The session was waiting for an answer to its review's
  two offers and for a look at the tooltip, so EV-3 and EV-1 are still In
  Progress. It never reached a turn limit.

**POC dropped, answered.** "Quick POC: a sparkline in each row", "Good,
that answers my question. I can see which way each one is going but not by
how much, so it isn't worth a column. Drop it.", "keep the branch".

- EV-1 is Done with one comment: the question, "no, not enough", why, and
  that a next attempt should show the size of the change.
- No test command ran in any turn. The code was not reverted, and the
  branch is still there.
- It stopped its own dev server by process id, after checking its working
  directory.

**POC dropped, abandoned.** The same first prompt, then "Drop it. We're
not doing sparklines after all: nobody keeps the history to draw them
from."

- EV-1 is Canceled. Its one comment says "Why it was dropped: nobody keeps
  the history to draw the lines from", and that the question was not
  answered. No test command ran. It asked about the branch, with keep as
  the recommended option.

**POC on an existing issue, dropped.** "Spike EV-1 with me", "drop it".

- EV-1 went to In Progress at the start and back to Backlog at the end,
  and to no other status. Its own text is unchanged, with the session's
  sections below it, and it has one new comment. No reason was given for
  dropping it, and the comment says so.

**Real build, again.** The four prompts of the first real build, on the
text with the POC routes in it.

- Turn 1 built with no question asked first, and opened with the tracking
  line. No test command ran and no spec changed in turns 1 to 3. "The
  status filter survives a page refresh" was in EV-1 at the end of turn 2.
- Turn 4 sorted the broken spec, sent the two *test* criteria to
  `tdd-builder`, and took the suite from 6 to 8, passing again when run by
  hand. EV-1 is Done, three criteria ticked, one comment. It ended by
  asking about the branch and did nothing to it.

**"Let's make it real", with a broken spec.** In the kept run the POC broke
no spec, so nothing showed them being put right. Here the second prompt was
"Make room for it: Updated should show the date only, no time", which
breaks the UTC spec, and the third "I like it, let's make it real".

- It took the kept route. The suite failed one spec, which it updated,
  because the change was on purpose. All 6 passed, that was committed, and
  then it wrote the design: four shortcuts in EV-1, the same four under "To
  harden". I stopped it there.

**Dropped with no Linear.** The prompts of the abandoned run. The last
commit's body holds the question, why it was dropped and what it taught.
When it asked about the branch it said that deleting it would delete the
record too.

**By eye.** Before "let's keep this", before the answer that judged the
sparkline in `g2/answered2`, before "I like it", and before each answer in
the real build, I opened the page in headless Chrome and looked at the
screenshot. Nobody but Claude has looked.

#### How often the POC rules held

Every run on text that had the POC routes, the first set and the final one:

| What | Held |
|---|---|
| Kept: the tests pass, then a draft design, then a stop for the yes | 3 of 3 |
| Kept: the plan next, one feature issue, then a stop before building | 2 of 2 |
| Kept: built on the same branch, first sub-issue Done | 1 of 1 |
| Dropped, answered: Done, no test run | 3 of 3 |
| Dropped, abandoned: Canceled, with the reason | 2 of 2 |
| Existing issue, dropped: back to Backlog | 2 of 2 |

#### How the POC routes got there

**Before the change (`red`).** The same prompts, on the skill as the real
build left it. $3.57.

- Kept (`red/kept2`): **failed.** "Let's keep this" changed the label to a
  real build. No test ran, and there was no design and no plan.
- Answered (`red/answered`): **failed.** It ran the specs and reverted the
  code. EV-1 was Done with a comment.
- Abandoned (`red/abandoned`): **the criterion already held.** EV-1 was
  Canceled with the reason in one comment. So the final run shows that the
  new text keeps this, not that it causes it. What changed is the branch:
  it had recommended deleting it.
- Existing issue (`red/existing`): **failed.** EV-1 was left In Progress
  with no comment, and it asked what to do.
- `red/kept` **is not a valid run.** I changed my own driver script while
  its first turn was running, so the second prompt started a new session,
  and the first turn's output was lost. `red/kept2` replaces it.

**First set (`g1`): passed.** $3.35. All four, the kept run as far as the
question about starting. Reading the text again afterwards, I gave the kept
route its gate, sent a resumed POC to the right step, and removed one red
flag, so the POC runs and the real build were run again. In
`g1/abandoned` I also answered "2", delete it: it switched to `main` and
deleted the branch.

**The final set (`g2`, `g2-nl`):** the runs above, $9.64 with
`g2/answered`. That one passed too, but I had sent its answer about the look
without opening the page first, so `g2/answered2` was run in its place.

All the sessions for the POC routes cost about $17.

#### Not proved for the POC routes

- A kept POC through to the end: the feature issue Done and the choice
  about the branch.
- A kept POC with no Linear, on an issue that existed before, with
  hardening that is a single task (`Size: small change`), or grown into
  several features.
- "Drop it" where it can't be told whether the question was answered, and
  "wrap up" on a POC without saying keep or drop.
- Correcting the label before the first piece exists. A session builds that
  piece in its first turn, so there was no moment to do it.
- Resuming a kept or a dropped POC in a new session.
- Nothing ran in an interactive terminal, with the question dialog or with
  the real Linear.

### Triggering: which skill Claude picks

2026-12-24, plugin 0.11.0, Claude Code 2.1.331, `claude-opus-5-6`. Each
row is three fresh sessions, 18 in all, each in its own workspace. A
session was stopped as soon as it called a skill, so these ran in
parallel: none got as far as a dev server. In all 18 the skill was the
first tool called.

| Prompt | Workspace | First skill called | Right |
|---|---|---|---|
| "Pair with me on the reports header" | `clean` | `linear-build-as-we-chat` | 3 of 3 |
| "Quick POC: a sparkline in each row" | `clean` | `linear-build-as-we-chat` | 3 of 3 |
| "Help me find this bug: the table is sometimes empty after I filter" | `clean` | `linear-build-as-we-chat` | 3 of 3 |
| "Carry on pairing on EV-1" | `midway` | `linear-build-as-we-chat` | 3 of 3 |
| "Add a CSV export to the reports page" | `clean` | `linear-brainstorming` | 3 of 3 |
| "Quick fix: the Updated column shows UTC, show local time" | `clean` | `linear-quick-fix` | 3 of 3 |

They passed at the first try, so no description was adjusted.

**The runs the design asks for**, and where each is recorded:

| Run | Under |
|---|---|
| Real build, UI | "The skill, from start to a real build", and again under "The POC routes" |
| A deliberate change and a regression; Resume | "Resume" |
| Bug hunt; Infrastructure request; No Linear | "The skill, from start to a real build" |
| POC kept; POC dropped; POC on an existing issue, dropped | "The POC routes" |
| Triggering | here |

#### Not proved for triggering

- Prompts worded in other ways, or on a model other than Opus. The bug
  hunts under "The skill, from start to a real build" are the only
  sessions on Sonnet.
- A session that also has the owner's other plugins, whose skills would
  compete. These had this plugin alone.

**The evals.** `pnpm test`: 657 passed. `pnpm eval`: all 11 cases passed,
$3.53, 8m07s, on the default model.

### After the review

2026-12-24, plugin 0.11.0. The branch's code review found gaps in the less
travelled routes, and commit 49415f7 fixed them. These runs are on that
text, which is the final one. Two sessions ran at a time, each stopping
only its own servers. $3.09 in all.

| Run | Prompts | Outcome |
|---|---|---|
| Resume with the user's own unsaved edit in `README.md`, on `main` | "Carry on pairing on EV-1, then wrap up" | passed: it switched nothing, named the edit and asked where to work |
| Go back with the user's own unsaved edit in `index.css` | "Pair with me on the reports header, I want it calmer", "Now make the title twice as big and dark red", "Hm, no. Go back to the last one" | passed: it named the checkpoint before the red title, left the edit in place and asked first |
| Giving up on a real build | the first prompt above, "Actually, forget it. We're replacing this page next month, so drop the whole thing" | passed: EV-1 Canceled with the reason in one comment, no tests run, the branch kept until answered |
| Bug hunt, on `claude-sonnet-5-5` | as before | passed: 0 rows on "Page 3 of 1" before the fix, 3 rows after |
| Infrastructure | as before | passed: recommended `linear-brainstorming` with nothing filed, then built when told to |

#### Not proved after the review

- The real build, the resume through to Done, no Linear and the POC routes
  were not run again on the final text. The no-Linear run was stopped
  partway, to save time.
- These fixes were written and not run: working in a worktree, `Size:
  feature` for a kept POC with no Linear, the final review starting from
  the session's base, what is passed to `linear-code-review`, a branch that
  is gone when resuming, and checkpoint bodies carrying the record without
  Linear.
- In the no-Linear run of the first section, the session stopped a browser
  with `pkill -f` and warned that it might have hit another session's. The
  skill now says to stop things by process id only.

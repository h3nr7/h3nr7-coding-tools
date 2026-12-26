---
name: linear-build-as-we-chat
description: "Use this when the user asks to pair, spike or build something together in conversation (\"pair with me on the reports header\", \"let's build this together\", \"quick POC\", \"spike this\", \"let's play with the design\", \"help me find this bug\"), or to carry on such a session (\"carry on pairing on ABC-52\"). It starts building straight away with nothing to approve: one Linear issue, its branch, a first piece, then a hand-back whenever there is something to look at or choose. Criteria are agreed in the chat and tests stay off until the user wraps up; then broken tests are put right, each criterion is proved or signed off, and the issue is closed. It suits UI, UX and design work, POCs and spikes, iterating on an existing product, the discovery phase of a feature, and bug hunts. The kind of work alone doesn't call for it: a plain request to add or change something goes to linear-brainstorming, and a small bug with one obvious fix to linear-quick-fix. Without Linear, the last commit carries the record."
---

# Linear Build As We Chat

Build something with the user in conversation, the way two engineers
pair. They give you some context, you start building, and the two of you
look at what exists, talk and adjust. What "done" means is agreed on the
way, not up front, because this is work whose shape is only found by
building it.

The freedom is in the middle. Both ends are fixed: a session starts with
one Linear issue and one branch, and it ends with the tests put right and
an issue that says what was agreed, what was built and what was proved.

<HARD-GATE>
Without the user's yes, never push, merge, deploy, publish, write to a
live system, rewrite history or delete a branch.

Never build on the default branch.

Never loosen, skip or delete a test to get it to pass, and never tick a
criterion that nobody proved or signed off.

There is no gate before the first piece. Don't ask for approval of a
plan, an approach, the issue or the branch. Only the five reasons in
"Before the first piece" let you ask first.

What the user gets in place of an approval is the tracking line in step 4.
Once the branch exists, the first message that ends your turn always
starts with it.
</HARD-GATE>

## Before the first piece

Read, then file, branch, say what you are doing, and build, all in the
same turn. Five things stop you to ask, and only these:

1. **There is nothing to go on.** You can't tell what to build or where,
   even after reading the code. "Calmer" about a header you can see is
   enough to start on. "Let's build something" is not.
2. **The checkout has uncommitted changes from other work.** Ask where to
   build: a worktree (`EnterWorktree`, named from the issue's branch), or
   here once they have dealt with the changes.
3. **An issue the user didn't name looks like a clear match.** Ask
   whether to use it or file a new one.
4. **Linear has several teams** and nothing says which to use.
5. **The work is unsuitable for pairing** (step 2).

A choice between two ways to do it is not on the list. Take the one you'd
recommend, build it, and say so: they can react to something real.

## The steps

Work through these in order, and close each step's gate before the next
step. Steps 1 to 4 are one turn: their gates are yours to check, and none
of them waits for the user, apart from the five reasons above. From step
5 on, a gate that names the user's words or their yes waits for them.

## 1. Read

- **The project's instructions** (`CLAUDE.md`, `AGENTS.md`): the Linear
  team, label rules, branch naming, the checks required before work is
  called done. These override this skill's defaults.
- **The code** the request touches, until you know what your first piece
  changes.
- **Linear**, by `references/issue.md`: whether it is available, the
  issue the user names, or one that already covers this.

"Carry on pairing on `<KEY>`", or an issue whose agent notes say it is
worked with this skill, is a session to resume: go to Resuming.

**Gate:** you know what the first piece is.

## 2. Is it pairing work?

Some work needs the thinking done before the building:

- architecture across several repos or services
- a fresh build with no context to work from
- high-stakes code going straight to production
- infrastructure

If one fits, stop before you file or build anything. Give the reason in
one line, recommend `linear-brainstorming`, and wait. Don't start it
without a yes, and don't start its questions here.

If they say to pair anyway, pair, and don't raise that reason again. An
urgent hotfix skips this check.

Check again whenever the scope grows. Partway through a session, commit
the work and update the issue before you raise it.

**Gate:** it is pairing work, or they said to pair anyway.

## 3. The issue and the branch

File the issue as `references/issue.md` says, or take the one they named,
and set it to in progress. Nobody approves it first.

Make the branch Linear names for the issue (`gitBranchName`) from the
default branch, fetched first if there is a remote. Stay on the current
branch if it already belongs to this work. The project's instructions
override the name.

Then write the branch and its base commit into the issue's agent notes.
The base is what the wrap-up compares old failures with.

**Gate:** one issue, in progress, and you are on its branch.

## 4. Say so, then build

Once the branch exists, and before the first edit, send one short opening
message as reply text, and go straight on to build in the same turn:

```
Pairing on: a calmer header for /reports. Treating this as a real build; say "POC" if not.
Tracking in ABC-52, on branch me/abc-52-reports-header. Tests off until we wrap up.
First: collapse the two rows into one and move the filters behind a button.
```

It is information, not a question. Don't wait on it.

**The first message that ends your turn starts with the tracking line**,
whether or not you sent it above. Text between tool calls is easily
missed or never shown, and the user can't see an issue being filed or a
branch being made. So that message, usually the first hand-back, opens
with these lines, before anything about the work:

```
Tracking in ABC-52, on branch me/abc-52-reports-header. A real build; say "POC" if not. Tests off until we wrap up.
This works best on Opus: `/model opus`.
```

- **The tracking line** is always there, in a resumed session too. It
  names four things: the issue, the branch, a real build or a POC, and
  that tests are off.
- **The Opus line** is only for a model smaller than Opus. Check which
  model you are: a Sonnet or a Haiku adds it, Opus or anything larger
  leaves it out. This is the one place it is said in a session. Don't
  wait on it.

**Real build or POC.** Take it from their words, say which you took, and
let them correct it. The label changes how you pair:

- **Real build:** the code is meant to stay. Handle the errors and edges
  as you go, and take a shortcut only to get something in front of them
  sooner.
- **POC:** the code is there to answer a question. Say what the question
  is, build only what answers it, and take shortcuts freely.

Either way each shortcut goes on the list (step 5). Until the first piece
exists, a correction only changes the label. Once a POC has code, "let's
make it real" means keeping it, and that is step 7.

**Gate:** the first piece exists.

## 5. Pair

**Carry on through the obvious pieces. Hand back when:**

- two sensible options would look or behave differently to a user
- the result has to be judged by eye: layout, motion, wording, feel
- it would be costly to undo: a data model, a public API, a new
  dependency
- you found something that changes the goal, or contradicts a criterion
- the next step is destructive, security-sensitive or reaches outside the
  checkout: a push, a deploy, a live system

For the first two, build your pick and hand it back. For the other three,
hand back before you do it.

**Before each hand-back**, in this order:

1. Make sure the app still runs. Look at the page yourself if you can.
2. Commit: a checkpoint, with the issue's identifier in the message. Add
   the files you changed by name, never everything in the tree. A change
   you didn't make is the user's: leave it alone, and ask whether it
   belongs to this work.
3. Save the issue's description, if anything in it changed.

**A hand-back is short:** what changed, how to see it, what you decided,
what is next. The first one opens with the tracking line (step 4). It is
plain chat. Use the question dialog only for a clear pick between options
(see How to ask).

**Criteria.** When they say something that can be checked ("filters
should survive a refresh"), answer `Criterion: filters survive a page
refresh`, build it, and have it in the issue by the end of that turn.
When they change their mind, change the criterion. You can suggest one at
a hand-back; it goes in when they agree. What they chose between goes
under Decided, with the reason.

**Tests are off.** Don't run, edit, skip or delete the project's tests,
even when you know a change breaks one: the wrap-up sorts that out.
Running the app, the type check and the build is fine. "Tests on" runs
the tests at each checkpoint. "Test first" writes the failing test first,
for that one piece.

**Bug hunts.** The first criterion is the bug itself, as what should
happen instead. Reproduce the bug before you touch the code: drive the
running app, or run a throwaway script that shows it. Keep the script out
of the project's tests and out of the commits. Reading the code gives you
a suspect, not a reproduction. Then show the evidence for the cause, fix
the cause, and reproduce again to see it gone. One fix at a time: a fix
that didn't work comes out before the next goes in.

**Checkpoints.** "Go back" restores the files from an earlier checkpoint
in a new commit; history stays as it is. "The last one" is the checkpoint
before the work they are turning down, which is usually not HEAD: say
which one you went back to. Read `git status` first. Commit your own
unsaved work, so it can be got back, and if the user has unsaved edits,
ask before you touch those files. If a commit hook runs
the tests and blocks a checkpoint, ask once whether to bypass it for the
session.

**Shortcuts.** Keep a list in the issue of what you faked or left out
(fake data, no error state). Take a line off when it is no longer true.

**Pace.** "Smaller steps" or "run with it" changes how often you hand
back, for the rest of the session.

**Gate:** the user says they are finished ("that's it", "wrap up"). You
may suggest it when every criterion looks met. Never start it yourself. A
real build goes to step 6. A POC goes to step 7, also on "keep it", "make
it real" or "drop it". A real build they give up on ("forget it", "drop
it") goes to 7.2.

## 6. Wrap up: a real build

Work through these in order. The order matters: `tdd-builder` stops if
the tests of the code it works on are already failing, if the tree is
dirty, or on the default branch.

If the tree holds edits the user made, ask before you start whether they
belong to this work. Commit them if they do. If they don't, the user
moves them: never stash or discard them yourself.

### 6.1 Sign-off

Clear the shortcuts that are small. Then show, in one message:

- every criterion, marked with how it will be proved: *test*, *command*
  or *by eye*
- how to see the *by eye* ones
- the shortcuts that are left

Mark a criterion *test* wherever the project's test runner can prove it,
and *command* where running something shows it. *By eye* is for what only
a person can judge. If the list misses something you built and agreed,
propose the line.

One question confirms the list and signs off the *by eye* ones. If they
send you back to change something, that is pairing: do it, then ask
again.

**Gate:** their yes. The issue's description holds the confirmed list.

### 6.2 Broken tests

Run the full suite. Sort each failure before you edit anything:

| The failure | What you do |
|---|---|
| The behaviour was changed on purpose, and a criterion or a decision says so | Update the test to the new behaviour |
| Nothing says so | It is a regression. Fix the code, leave the test |
| It was failing before the session | Leave it, and name it in the final message |
| You can't tell which | Ask |

"The commit did it" doesn't make it on purpose. A criterion or a line
under Decided does.

To see whether a failure is older than the session, run that test at the
base commit in the agent notes, in a temporary worktree outside the
checkout (`git worktree add --detach <folder> <base>`; it needs the
project's dependencies too). Remove the worktree afterwards. When you are
resuming, the base is still the one in the notes, not the commit you
started today from.

Commit what you changed.

**Gate:** every failure left is one that was there at the base.

### 6.3 New proof

The *test* criteria go to the `tdd-builder` agent, all of them, also
those an updated test seems to cover: it reports what it saw fail and
pass. With a clean tree, dispatch `h3nr7-coding-tools:tdd-builder` once,
with this brief:

```
Job:        build
Target:     <the issue's title>
Criteria:   <the issue's identifier>, these lines only, word for word:
            <each *test* criterion, one a line>
Intent:     <the issue's identifier>
Branch:     <the branch>, base <the current commit>
Commit tag: <the issue's identifier>
```

**Read the report.** For each line it says `proved`, `pinned` (the
behaviour was already there, and the agent broke the code to watch the
test fail) or `not proved`. If it changed product code, read that diff.
Its rulings go in the wrap-up comment.

- **No report**, because it was cut off: read `git log` and `git status`,
  and dispatch once more for the lines with no evidence, saying the tree
  may hold an interrupted change.
- **It stopped:** clear what it names, then dispatch again. The one stop
  you work around is old failures, below.
- **There is no test runner:** don't add one. Ask whether they sign those
  criteria off by eye or leave them unproved.

**Write the tests yourself** in two cases only: the agent can't be
dispatched (no subagent tool, or no agent by that name), or tests of the
same code were already failing before the session, so the agent would
stop. For each criterion: write the test, run it and see it pass, break
the line of code it depends on and see it fail, restore the line and see
it pass. Commit, and say in the final message that you wrote them and
why.

**Gate:** each *test* criterion has a test that was seen to fail and to
pass, or is listed as not proved.

### 6.4 Final checks

Run the full suite again, and whatever else the project requires (type
check, lint, build), and read the output. The agent's report is its word;
this run is the evidence. Run the command each *command* criterion
names.

Then, on the issue, by `references/issue.md`:

- Tick each criterion that was proved or signed off.
- Add the session's one comment.
- Move it to done, if everything is proved or signed off. Otherwise it
  stays in progress, and the comment says what is missing.

**Gate:** the last run of the checks came after the last edit, and the
work is committed.

### 6.5 Close

Stop any server or browser you started, by its own process id. Never stop
one by a name or a pattern (`pkill -f`): that can hit the user's own.

Your final message says what was built and what state it is in, then gives
these lists, leaving out the empty ones:

- **Not proved**: each criterion left unticked, and what it needs
- **Failing before we started**: each old failure left alone
- **Shortcuts left**
- **Rulings**, yours and the agent's, each with what it costs if wrong
- **Noticed but not done.** File no issues for these unless they ask.

End it by asking what to do with the branch, and wait:

1. Merge it into the base branch locally.
2. Push it and open a pull request.
3. Review it first, with `linear-code-review`.
4. Keep the branch as it is.

Recommend the review when the code is going live or the change is large.
For a pull request, follow the repo's conventions and name the issue in
it so Linear links the two.

For a review, invoke `linear-code-review` with these, then ask again
about the other three:

- **Depth:** `full` when the code is going live or the change is large,
  otherwise `shallow`
- **Spec:** the issue, or without Linear the goal and criteria
- **Built here:** `<base>..HEAD`, with the base from the agent notes
- **Rulings:** the lines under Decided and your own rulings, one line each

**In a worktree**, the user's own checkout may hold the base branch, and
their unsaved changes with it. Look at that checkout before a local
merge. If it has uncommitted changes, say so and ask; otherwise merge
there, with `git -C <that checkout>`. Leave the worktree in place and say
how to remove it (`ExitWorktree`, or `git worktree remove`): that is
their call.

**Gate:** their choice, carried out.

## 7. Wrap up: a POC

A POC ends kept or dropped. "Let's keep this" and "let's make it real"
mean kept; "drop it" means dropped. If they only say they are finished,
say what it showed and ask which.

### 7.1 Kept

The code stays, and it is hardened through a written design and a plan. A
change of label would let its shortcuts ship. In this order:

1. **Broken tests.** Do 6.2 now, before you write the design: the
   hardening starts from green. Skip the rest of step 6, which the plan
   covers.
2. **The design.** Write `docs/plans/YYYY-MM-DD-<topic>-design.md` from
   the chat, as below.
3. **Their yes to it.** Link the doc, list what in it they haven't seen,
   and ask whether they approve it. "Let's keep this" was a yes to the
   code, not to the design. On their yes, set `Status: approved` and
   commit the doc.
4. **The plan.** Invoke `linear-writing-plans` with the doc's path. It
   asks for its own yes, and then makes the session's issue the feature
   issue, with the sub-issues under it.
5. **Their yes to starting.** Once the plan is filed, ask whether to
   start building now, and wait. On a yes, invoke `linear-executing-plans`
   with the issue, or the plan's path without Linear, on this branch. Tell
   it that its final review starts from the session's base, not from its
   first task: otherwise nobody reviews the POC's own code. On a no, stop
   there: the issue stays in progress.

The design has the header `linear-writing-plans` reads:

```markdown
# <Topic>: design

Date: YYYY-MM-DD
Status: draft
Size: feature
Linear: <the session's issue>
Project: <the issue's project, or "none">
```

Write `Size: small change` when the hardening is a single task and the
session has an issue. Without Linear always write `feature`:
`linear-writing-plans` gives a small change with no issue to
`linear-quick-fix`, which would start again from the default branch. Then
cover, in short sections:

- the intent, the goals, non-goals and anti-goals, and the constraints
- what the POC showed, and the approaches tried or turned down
- the design: what is there now, with the branch and the session's base
  commit, and what it becomes
- the acceptance criteria agreed in the chat, and the issue's own if it
  existed before
- **To harden:** every line under Shortcuts in the issue, each with what
  replaces it. Where that is the user's call, such as where the real data
  comes from, write your pick and name it when you ask for their yes
- the decisions, theirs and yours, marked as such
- how they'd know it works, and what is left to the builder

If what they want to keep has grown into several features that would each
ship on their own, it is not pairing work any more (step 2). Commit,
update the issue, recommend `linear-brainstorming` and wait.

**Gate:** three yeses, each asked for on its own: the design, the plan,
the start.

### 7.2 Dropped

For a POC, and for a real build they give up on. No sign-off, no tests
and no checks: this code goes nowhere. "Drop it" is all the yes you need
for steps 1 and 2.

1. Commit your own work that is still in the tree, and stop what you
   started, as 6.5 says. Leave the code on the branch as it is: don't
   revert it or tidy it.
2. Add one comment on what it taught and move the issue, as
   `references/issue.md` says:
   - Its question was answered: done. "No, it doesn't help" is an answer.
   - The idea was abandoned, whatever the POC showed, or it was a real
     build: canceled, with the reason.
   - The issue existed before the session: back to the status it had,
     either way.

   If their words don't tell you which of the first two it is, ask.
3. Say what it taught and where the issue stands, and ask about the
   branch: keep it (Recommended), or delete it. Then wait. Delete it only
   on a yes, from the default branch. In a worktree the branch can't be
   deleted until the worktree is removed, so say how to do both.

**Gate:** their choice, carried out.

## Resuming

Start from the issue, not from memory. File nothing. If its agent notes
name a plan, the POC was kept: carry on with `linear-executing-plans`. If
they say it was dropped, start afresh on the same issue at step 3, with a
new branch: Linear's name for it, with `-2` on the end if the old one is
still there.

1. Read the issue and its comments. The description holds the current
   goal, criteria, decisions and shortcuts.
2. Read `git status`. Uncommitted changes that aren't this session's are
   the second reason to ask, above, before you switch. Then switch to the
   branch in the agent notes; the base there still stands. If the branch
   is gone, look for it on the remote. If it isn't there either, say so,
   and ask whether to start afresh on the same issue.
3. Read the checkpoint commits, `git log <base>..HEAD`, and the diff.
4. Say where it stands, after the tracking line, and carry on at step 5.
   If they asked to wrap up and nothing is left to build, go to step 6,
   or step 7 for a POC.

## Statuses

For an issue this skill filed, in this session or an earlier one:

| When | Issue |
|---|---|
| The session starts | in progress |
| Wrap-up, everything proved or signed off | → done |
| Something can't be proved here | stays in progress, with a comment |
| POC kept | stays in progress, and becomes the feature issue |
| POC dropped, its question answered | → done, with what it taught |
| POC dropped, the idea abandoned | → canceled, with the reason |
| A real build given up on | → canceled, with the reason |

An issue that existed before pairing began closes by stricter rules. They
are in `references/issue.md`.

Pick statuses by type, since names differ between teams: in progress is
the "started" type, done the "completed" type, canceled the "canceled"
type. Where a team has two of one type (In Progress and In Review are
both "started"), take the one whose name matches. The project's
instructions override this table.

## Without Linear

If `references/issue.md`'s check finds no Linear, carry on. Everything
else applies, with these swaps:

- **The tracking line** says so: "No Linear here, so the last commit will
  carry the record. On branch pair/reports-header. A real build; say
  "POC" if not. Tests off until we wrap up." That is the one time you
  mention it.
- **The branch** is named by the project's rules, or `pair/<topic>`.
- **The goal, criteria, decisions and shortcuts** so far go in the body
  of each checkpoint commit, with the base. Say `Criterion: ...` as usual.
  A session that stops early is resumed from the branch and its last
  commit.
- **The brief:** `Criteria` is the lines alone, `Intent` is those same
  lines, and `Commit tag` is `none`.
- **The record** is the body of the wrap-up commit, made last, after the
  final checks: the goal, the criteria with how each was proved, the
  decisions, and anything not proved. If there is nothing left to commit,
  make it an empty commit (`git commit --allow-empty`).
- **A kept POC** needs no such commit. Its design says `Linear: not
  available`, and the plan doc carries the record from there.
- **Dropped work** has its question and what it taught, or why it was
  abandoned, in the body of its last commit. Say so when you ask about
  the branch: deleting it deletes the record.

## How to ask

Pairing happens in plain chat. The question dialog (`AskUserQuestion` in
Claude Code; load it first if it isn't loaded) is for the few places with
a clear pick: the five reasons before the first piece, a choice between
options you can name, the sign-off, the yeses a kept POC needs, and what
to do with the branch.

- **One question at a time**, with two to four concrete options, each
  with a line on what picking it means. Put yours first, marked
  "(Recommended)". The dialog adds its own "Other".
- **The question stands on its own.** While the dialog is open they may
  see nothing else.
- **No dialog tool:** ask in plain text, the options as a short numbered
  list with your pick marked, and stop there.

Silence is not a yes to a gate. While pairing it is different: an opinion
you didn't get is not a reason to stop.

## Red flags

| Thought | Reality |
|---------|---------|
| "I'll check the approach with them first" | Build your pick and show it. They can't react to a question about something they can't see. |
| "I'll show them the issue before I file it" | Not here. File it, name it, build. |
| "They know about the issue, I filed it" | They saw nothing. The first message opens with the tracking line. |
| "I'll just run the suite to be safe" | Tests are off until the wrap-up. Run the app. |
| "This change breaks a spec, I'll fix it now" | The wrap-up sorts it. Say so at the hand-back if it matters. |
| "I can see the bug in the code, I'll fix it" | That is a suspect. Reproduce it first. |
| "It's only a small choice, I'll keep going" | Would a user see the difference? Hand it back. |
| "They said it in passing, I'll remember it" | If it can be checked, it is a criterion. It goes in the issue this turn. |
| "It all looks finished, I'll wrap up" | Suggest it. They start it. |
| "The test is out of date, I'll update it" | Only if a criterion or a decision says so. Otherwise the code is wrong. |
| "The old failure is easy, I'll fix it while I'm here" | It was there before. Name it. |
| "The agent stopped, so I'll do it inline" | Only for old failures in the same code. Otherwise clear the stop. |
| "The code clearly does this, I'll tick it" | Proved or signed off, or it stays open. |
| "They want to keep it, so it's a real build now" | It has shortcuts. Tests, design, plan (7.1). |
| "There's a change here I didn't make, I'll commit it with mine" | It is the user's. Leave it and ask. |
| "It's dropped, I'll check the tests first" | No test pass. Comment, status, branch. |
| "It's done, I'll merge it" | That's theirs. Ask. |

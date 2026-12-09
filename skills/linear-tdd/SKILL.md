---
name: linear-tdd
description: "Use this when existing code has no tests, is missing cases, or has a test suite that proves little, and the user wants that put right (\"add tests for the price module\", \"this file has no tests\", \"the suite for the parser is weak\", \"cover the error cases in checkout\"). It has the tdd-builder agent audit the code, shows the list of gaps for the user to approve, writes the approved list to a tests plan doc in docs/plans/, files one Linear issue for it if Linear is there and wanted, then has the agent prove each line test first, red then green, and closes the record. Not for building a plan or an issue (use linear-executing-plans), not for a quick fix (use linear-quick-fix), and not for new behaviour (use linear-brainstorming). Without Linear the plan doc is the whole record."
---

# Linear TDD

Take existing code that is under-tested from a request to a proved set
of tests, with a record of what was proved.

The proving is done by the `tdd-builder` agent, in a context of its own.
It audits first and writes nothing; later it writes each test, watches
it fail, and watches it pass. You run the conversation around it: what
is in scope, which gaps the user wants closed, where the record goes,
and whether the agent's report holds up. The agent cannot ask the user
anything, so every decision that is theirs is asked here, before the
agent is sent to build.

<HARD-GATE>
Nothing is written before the user has approved the gap list in step 4:
no test, no plan doc, no issue, no branch.

Nothing is written to Linear before the user has seen the issue as it
will be filed, in step 5.

Nothing is built on the default branch.
</HARD-GATE>

## Is it this skill's work?

This skill is for behaviour that already exists and that no test, or no
good test, proves.

- **New behaviour.** A request to add or change what the code does is
  not a test gap. Say so in a line and offer `linear-quick-fix` for a
  small change or `linear-brainstorming` for anything bigger.
- **A plan or an issue that already exists.** That is
  `linear-executing-plans`. This skill only starts new work, and resumes
  its own (see Resuming).
- **A bug the user already knows about.** That is a fix:
  `linear-quick-fix`.

Check this at step 1, and again if the audit or an answer changes the
picture. If most of what the audit finds is code that is wrong, not
code that is untested, say so: the user may want a fix first.

## The steps

Work through these in order. If you have a task or todo tool, create a
task for each when you start. Each step ends in a gate, and you don't
pass it on your own.

## 1. Explore

Read before your first message:

- **The code** the request names and the tests that cover it, enough to
  say what is there. The agent does the close reading.
- **The project's instructions** (`CLAUDE.md`, `AGENTS.md`): the test
  command, the Linear team and label rules, branch naming, and the
  checks required before work is called done. These override this
  skill's defaults.
- **The test runner.** Find the project's test command and run it once.
  If the project has no test runner, say so and stop: every line of this
  work needs a test, and choosing a runner for a project is the user's
  decision, not this skill's. If the target's own tests already fail,
  say so in the playback and ask what to do: fix them first (that is
  `linear-quick-fix`), or narrow the target to code whose tests pass.
  Don't audit a red target: the build could not tell its breakage from
  what was there, and fixing it is work nobody has approved.
- **Where the code is.** Note the current branch, and whether the code
  you are reading is on the default branch as it stands. Step 6
  branches from wherever it is.
- **Linear**: whether it is available, and whether an issue already
  covers this. Read `references/issue.md` for both. If one does, name it
  and ask whether this is that work.

**Gate:** you know which code is meant, the suite runs with the target's
own tests passing, and you know whether Linear is there.

## 2. Play back, then ask

Your first message says, in about 100 words, what you understood and
what you found: which code, what tests it has today, how the suite
runs, and anything that changes what they asked for.

Then ask what the project can't tell you, one question at a time, as
"How to ask" says. Usually that is the scope: which files or module,
and anything to leave alone. Don't ask what the code or their message
already answers.

**Gate:** you could name the audit's target without guessing.

## 3. Audit

Dispatch the agent `h3nr7-coding-tools:tdd-builder`:

```
Job:        audit
Target:     <the files or module in scope, and the tests that cover them>
Intent:     <the documents that say what this code should do: the
            project's docs, a design, an issue>
Branch:     <the current branch> (an audit: nothing is written)
Commit tag: none
```

It returns a report with four lists: the gaps, most important first,
each with where its intent comes from; behaviour that looks wrong with
no stated intent; existing tests that prove little; and anything it did
not read.

- **No gaps.** Say so and stop. Nothing is written.
- **Too big.** If the report's "Not read" says the target was too much
  to read properly, show what it found and ask the user to narrow the
  scope. Audit again with the narrower target.

**Gate:** you have an audit report with at least one gap.

## 4. Approve the list

Show the user the audit. They may not see anything else while a dialog
is open, so put the list in your message first, then ask.

Show the gaps as the agent wrote them, numbered, each with its intent.
Then show "Looks wrong, no stated intent" as a separate list: these are
not gaps, and each one needs a decision before it can be a test.

Ask, in a dialog, what to prove:

- **All of the gaps**, or a subset they pick, or the list with changes.
  They can drop a line, reword one, or add one of their own.
- **Each "looks wrong" entry**, one of three ways. They say what it
  should do, which makes it a criterion with the owner as its intent.
  Or it is pinned as it behaves today. Or it is left out. Left out is
  the default: don't pin a suspected fault because nobody answered.

A line the user wrote or reworded carries
`Intent: the owner, in the approved list`. That matters at the build:
the agent fixes product code only for a criterion whose intent is
written down.

**Gate:** their yes to an exact list. Nothing has been written yet.

## 5. Linear

If Linear is available, show the issue as it will be filed, in a
dialog: title, labels, project, and the approved list as its acceptance
criteria. `references/issue.md` has the shape. The options are "File
it", "Change something" and "No issue, the plan doc is enough".

One issue, however long the list is.

On "File it", create the issue as shown. Note its identifier and the
branch name Linear gives it (`gitBranchName`).

If Linear isn't available, say so in a line and go on. The plan doc
carries the record either way.

**Gate:** the issue exists, or the user said no, or there is no Linear.

## 6. Branch

The branch starts from the code you audited. If that code is on the
default branch as it stands, start from the default branch. If it is
only on the current branch (the user asked for tests for work they have
not merged), start from the current branch's HEAD, or build on the
current branch itself if the user says so. Never build on the default
branch itself.

Ask in a dialog where to build it:

- **A worktree** (recommended when the current checkout has other work
  in it, and offered only when the audited code is on the default
  branch, since a new worktree may start from there). Call
  `EnterWorktree` with `name` set to the issue's `gitBranchName`, or to
  `tests/<topic>` where there is no issue.
- **Here.** `git switch -c <that name>` from the starting point above,
  after fetching the default branch where that is the start. If the
  working tree has uncommitted changes that aren't yours, stop and ask.

If the project's instructions name branches differently, follow them.
Load `EnterWorktree` first if it is a deferred tool. Without it, offer
only "here".

**Gate:** you are on the work's own branch, with a clean tree.

## 7. Write the plan doc

On that branch, write
`docs/plans/YYYY-MM-DD-<topic>-tests-plan.md`, with today's date. It is
always written, with or without Linear: it is what the agent builds
from, and what a later session resumes from.

```markdown
# Implementation Plan: tests for <topic>

Design: none (from an audit)
Linear: <the issue's identifier> | not available | not used

## Overview

One paragraph: which code, what the audit found, and what this plan
proves.

## Tasks

### 1. Tests for <the target>

**Goal:** Each behaviour below is proved by a test that was seen to
fail and then pass.

**Files affected:**
- `<the target's files>`
- `<its test files>`

**Acceptance criteria:**
- [ ] <a gap, word for word as approved>
  Intent: <the document that states it> | none (read from the code) |
  the owner, in the approved list
- [ ] ...

**Left out at the approval:** <each "looks wrong" entry or gap the user
dropped, one line each, or "nothing">
```

`not available` means there was no Linear; `not used` means the user
said no to an issue. One task, however long the list.

If an issue was filed, its criteria are these same lines, word for
word. An issue that says one thing while the plan says another is worse
than either alone.

Commit the plan doc, and nothing else, before going on. The agent
refuses to work on a tree that has changes it didn't make.

**Gate:** the plan doc is committed and `git status` is clean.

## 8. Go

Ask once, in a dialog: "Prove these `<N>` lines on `<branch>`?" Name the
checks it will run, and say that product code changes only where a
line's intent is written down.

On yes, move the issue to the team's in-progress status, if there is
one, and start. From here, keep going: no progress prompts. Only the
four stops below stop you.

**Gate:** their yes.

## 9. Build

Note the current commit as the base. Dispatch the agent:

```
Job:        build
Target:     <the plan doc task's title>
Criteria:   <the issue's identifier, if any>; <the plan doc's path>, task 1
Intent:     <the plan doc's path, and the documents its Intent lines name>
Branch:     <the branch>, base <the base commit>
Commit tag: <the issue's identifier, or none>
```

A list of more than about eight criteria goes in batches: one dispatch,
then the next, each brief naming its lines ("criteria 1 to 8"). Never
two at once: they share a working tree.

**Read the report.** For each criterion it says `proved`, `pinned` (the
behaviour already worked, and the agent broke the code to watch the
test fail) or `not proved`, with the test, the failure it saw and the
pass. Then run the checks the report names yourself and read the
output. The report is the agent's word; your run is the evidence.

Then run the project's full checks: the whole test suite, and whatever
else its instructions require before work is called done.

**When the report and your run disagree.** Compare your run with the
baseline on the report's `Checks` line. A failure that was already in
the baseline isn't the agent's: name it in your final message. If the
report says pass and your run has a failure the baseline didn't, it
isn't done. Dispatch once more, with the failure output in the brief. If that fails too, follow the agent file yourself
(see "If the agent can't be dispatched").

**When there is no report.** If the agent was cut off, read `git log`
and `git status` to see how far it got. Dispatch once more for the
criteria that have no evidence, and say in the brief that the tree may
hold an interrupted change.

**When the agent reports a stop.** Don't do its work yourself to get
past it. A tree with changes that aren't yours, or the wrong branch:
put it right, then dispatch again. Tests of the target already failing:
step 1 found them passing, so something changed since. Don't change
product code or existing tests to clear it, because nobody approved
that. Record the criteria as not proved, with the failing tests named,
and say so in your final message.

**Four things stop you, and only these:**

1. an irreversible or destructive operation
2. a security-sensitive action
3. a side effect outside this working tree that you'd normally ask
   about first: a merge, a push, a publish, a deploy, a write to a live
   system
4. a list so unclear that every way forward is a guess

For those, stop and ask in a dialog. Anything else, decide, and record
it as a ruling:

`Ruling: <what you decided>. Why: <reason>. If wrong: <what it costs>.`

Rulings, yours and the ones in the agent's report, go on the issue as
comments, or under the task in the plan doc where there is no issue.

**Gate:** every criterion has an outcome from a report, and your own run
of the checks passed after the last change.

## 10. Close the record

For each criterion the report calls proved or pinned, and that your own
run bears out:

- Tick it in the plan doc. Under the task's title add:
  `**Status:** done, <base7>..<head7>. Checked: <command> → <result>`
- If there is an issue, tick the same line in its description and add
  one comment:

  ```
  Done in <base7>..<head7>.
  Checked: <command> → <result>
  Pinned: <the lines that were pinned, or "none">
  Product code changed: <file and line, or "none">
  Rulings: <one line each, or "none">
  ```

**A criterion that was not proved stays unticked.** Say in the plan doc
and in the comment exactly what is unproved and what it would take.
Never tick a line on the strength of the code looking right.

Move the issue to the team's done status only if every criterion is
ticked. If any is not, the issue stays in progress and the plan doc's
status line says `in progress`, not `done`.

Commit the plan doc.

**Gate:** the plan doc and the issue say the same thing, and it is
true.

## 11. Finish

Your final message says what state the work is in, then gives these
lists, each complete:

- **Proved**: lines with a test that was seen to fail and then pass
- **Pinned**: lines whose behaviour already worked
- **Product code changed**: each fix, and the written intent behind it
- **Suspected bugs, not fixed**: from the report, and the "looks wrong"
  entries left out at the approval
- **Not proved**: lines left unticked, and what each needs
- **Rulings**, each with what it costs if wrong
- **Noticed but not done**

Don't file issues for the suspected bugs unless the user asks.

Then ask what to do with the branch, in a dialog, and wait:

1. Merge it into the base branch locally.
2. Push it and open a pull request.
3. Keep the branch as it is.

For a pull request, follow the repo's conventions, name the issue in it
so Linear links the two, and report the link. If the work is in a
worktree, leave it in place and say how to leave it. This skill never
calls `ExitWorktree`: removing a worktree is the user's call.

**Gate:** their choice, carried out.

## If the agent can't be dispatched

Where there is no subagent tool, or no agent named
`h3nr7-coding-tools:tdd-builder`, do the agent's job in this session.

Read `agents/tdd-builder.md` from this plugin. It is two folders above
this skill's own: `../../agents/tdd-builder.md` from the folder this
file is in. Follow it as written, for the audit and then for the build,
with the same steps and the same gates around them as above: the list
is still approved before anything is written. Say in your final message
that the agent was not used.

This skill does not carry a copy of the agent's rules. If that file
can't be read, say that `linear-tdd` needs the `tdd-builder` agent and
stop.

## Resuming

A run that stopped partway is picked up from the plan doc: its ticks and
status line, with `git log`, say where it got to. Trust those over what
you remember. Dispatch the build for the criteria that are still
unticked.

The tests plan doc is in the ordinary plan format, so
`linear-executing-plans` can build it too.

## Statuses

| When | Issue |
|---|---|
| Created, step 5 | the team's default (usually backlog) |
| Go, step 8 | → in progress |
| Every criterion ticked, checks pass, step 10 | → done |
| A criterion not proved | stays in progress, with a comment |

Pick statuses by type, since names differ between teams: in progress is
the "started" type, done the "completed" type. Where a team has two of
one type (In Progress and In Review are both "started"), take the one
whose name matches. Move one step at a time, never backwards. The
project's instructions override this table.

Touch only the issue this run created. Don't change its assignee,
priority or anything else, and don't cancel or delete it.

## Without Linear

If there are no Linear tools, or the user says no to an issue, the plan
doc is the whole record. Steps 5 and the issue's half of step 10 are
skipped, the brief has no commit tag, and rulings go under the task in
the plan doc as `**Ruling:**` lines. Everything else applies.

## How to ask

Ask through the question dialog (`AskUserQuestion` in Claude Code; load
it first if it isn't loaded). It is quicker to answer than a paragraph,
and it shows plainly that you have stopped and are waiting.

- **One question at a time.** The next usually depends on the answer.
- **Two to four concrete options**, each with a line on what picking it
  means. Put the one you'd pick first and mark it "(Recommended)". The
  dialog adds its own "Other"; don't add one.
- **The question stands on its own.** While the dialog is open the user
  may see nothing else, so put what they need into the question and the
  option descriptions. A long gap list goes in your message, just before
  the dialog.
- **No dialog tool:** ask in plain text, the options as a short numbered
  list with your pick marked, and stop there.

Never take your own guess, their silence or wording you couldn't parse
as an answer.

## Red flags

| Thought | Reality |
|---------|---------|
| "The gaps are obvious, I'll have the agent write the tests now" | The list is approved first. Step 4. |
| "I'll trim the list to what matters" | They trim it. Show all of it. |
| "This looks like a bug, I'll add it as a gap" | It goes under "looks wrong", and they decide. |
| "Nobody answered about the odd one, I'll pin it" | Left out is the default. A pinned fault is a locked-in fault. |
| "I'll file the issue and show them after" | They see it before it exists. Step 5. |
| "I'll write the plan doc, then branch" | Branch first. The doc belongs on the work's branch, committed. |
| "The agent's report says it passed, that's enough" | The report is its word. Run the checks it names. |
| "The agent stopped, so I'll write the tests myself" | Clear the stop and dispatch again. |
| "One line wasn't proved, but the rest is done, so Done" | Done means every line is ticked. Leave it in progress. |
| "I'll write the tests in this session, it's quicker" | The agent does the proving. Only if it can't be dispatched. |
| "There's no test runner, I'll add vitest" | That is the user's decision. Say so and stop. |
| "It's done, I'll push and open the PR" | That's a stop. Ask. |

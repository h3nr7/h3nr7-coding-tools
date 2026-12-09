---
name: linear-code-review
description: "Use this to review code that has been written: a branch, a feature, work in progress, or the changes since a commit (\"review this branch\", \"code review\", \"review since main\", \"check what I built against the plan\"). It reviews along two axes, Standards (the repo's own rules and a baseline of code smells) and Spec (what the issue or plan asked for), with a correctness check that is shallow by default and full when asked for. Three code-reviewer sub-agents do the reading in parallel, so the conversation stays clear. Straightforward findings are fixed test first by tdd-builder, bigger ones are offered, and a U-turn on the plan is only recorded. Each review leaves a record: a Linear comment and a backlog issue per recorded finding, or a review doc in docs/plans/ without Linear. linear-executing-plans runs it as its final review. Never pushes."
---

# Linear Code Review

Review what was built, against the rules the repo writes down and what
the issue or plan asked for, then act on what the review finds and
leave a record of it.

You coordinate. Three `code-reviewer` sub-agents read the diff, one per
axis, each in a fresh context: Standards, Spec and Correctness. They
report back to you, and you decide what happens to each finding. Their
full reports never go into the conversation: the user gets a short
summary, and the reports go into the record.

The axes stay separate. A change can follow every rule and do the wrong
thing, or do exactly what was asked and break every rule. Report the
axes side by side, and never merge their findings into one ranked list:
that is how one axis hides another.

This skill is adapted from Matt Pocock's `code-review` skill. See
`NOTICE.md`.

## The steps

1. **Pin the target**: the branch and the base it is compared with.
2. **Find the spec**, and the spec issue.
3. **Find the standards.**
4. **Dispatch** three reviewers, in parallel.
5. **Sort** each finding: fix now, offer, or record only.
6. **Fix** what is fixed now.
7. **Summarise and offer.**
8. **Record**, once.

Then stop. There is no second review.

## Called by another skill

`linear-executing-plans` runs this skill as its final review. It gives
you:

- **Depth:** `full`.
- **Spec:** the plan and design paths, and the feature issue as the spec
  issue. Skip step 2.
- **Built here:** the feature's commit range, base to HEAD. That range
  is the target: the branch is HEAD and the base is the range's base.
  Skip step 1's defaults for choosing them, but do its checks and notes.
- **Rulings:** the rulings it made, one line each.

Work through step 1's checks and notes, then steps 3 to 8 as written,
and hand back four things: the
summary, the offers declined or still open, the findings recorded (with
their issues or the review doc), and where the record is. The calling
skill puts these in its final message.

## 1. Pin the target

A review has a **branch** and a **base**.

- **The branch** is the checked-out one, unless the user names another
  local branch.
- **The base** is the ref the user names (a commit, a branch, a tag,
  `HEAD~5`). If they named none, it is the merge-base with the default
  branch: `git merge-base <default> <branch>`.
- **On the default branch with no base named**, the merge-base is HEAD
  and the diff would be empty. Ask the user for the base instead of
  stopping (see How to ask).

Then check, before anything is dispatched:

- `git rev-parse --verify <base>` and `<branch>` resolve. If either
  doesn't, stop and say which ref didn't resolve.
- The diff is not empty. For a branch that isn't checked out it is
  `git diff --merge-base <base> <branch> --stat`. For the checked-out
  branch it is the working tree against the base,
  `git diff --merge-base <base> --stat`, so uncommitted edits count,
  plus untracked files (`git ls-files --others --exclude-standard`). If
  there is nothing, stop and say so.

Note three things for later: the base and head commits, whether the
branch is the checked-out one, and whether the tree is clean
(`git status --porcelain` is empty; untracked files count). Then, when
the branch is checked out, run the project's test suite once in the
tree, as the baseline step 6 compares with: a test failing here is not
one a fix broke. A branch that isn't checked out gets no fixes, so it
needs no baseline. Send long output to a file and read its tail.

**A branch that isn't checked out** is read by ref and never switched
to. It gets a review and a record but no fixes (step 6).

**Built here** is the reviewed range, `<base>..<branch>`: the branch's
own work. When another skill calls you, it is the range that skill
gives.

## 2. Find the spec

The spec is what the change was meant to do. Look in this order, and
stop at the first that gives one:

1. **Issue identifiers** in the commit messages of the reviewed range
   only (`git log <base>..<branch>`), not the base's history, and in the
   branch name. With Linear, read each issue and its comments. When the
   identifiers are sub-issues of one feature issue, the spec issue is
   that feature issue, and its agent notes give the plan and design
   paths. When they belong to unrelated issues, ask which one is the
   spec, or none.
2. **A path the user gave.**
3. **The `docs/plans/` design and plan pair** that matches the branch:
   by the branch name, or by the files the plan names.

If none gives a spec, ask the user once where it is. If there isn't
one, the Spec axis is skipped, and the summary and the record say so.

Without Linear, an identifier still tells you the issue's name; use the
plan doc it points to, if any.

## 3. Find the standards

List every file in the repo that documents how code should be written:
`AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `CODING_STANDARDS.md`,
style guides under `docs/`, and the like. When `CONTRIBUTING.md` or
`CODING_STANDARDS.md` exists, it is on the list. Give the reviewer the
paths; it reads them itself. The code smell baseline lives in the agent,
so you don't send it.

## 4. Dispatch

**Depth** is `shallow` unless the user asked for full correctness, or a
calling skill said `full`.

Dispatch `h3nr7-coding-tools:code-reviewer` three times **in one
message**, so the three run in parallel, with one brief each:

```
Axis:       standards | spec | correctness
Depth:      shallow | full            (correctness only)
Base:       <base sha>
Head:       <head sha>
Worktree:   yes | no
Spec:       <plan and design paths; or the issue's description and criteria, pasted; or none>
Standards:  <the paths from step 3, or none>
Built here: <base7>..<head7>, or the range the calling skill gave
Rulings:    <one line each, or none>
```

`Worktree: yes` when the branch is the checked-out one: the reviewer
then reads the working tree, so uncommitted edits and untracked files
are part of the change. `no` for a branch read by ref.

Give paths, not pasted text, except for an issue: the reviewer has no
Linear tools, so paste the issue's description and acceptance criteria
into `Spec`. With no spec, dispatch only the standards and correctness
reviewers, and note that the Spec axis was skipped.

**A reviewer that fails**, or returns no `Findings` part, is dispatched
once more with the same brief. If that fails too, its axis is
`not reviewed`, and the summary says so. Don't fill an axis in from your
own reading.

**If the named agent can't be dispatched** but other sub-agents can,
dispatch a general-purpose one with the same brief and this line first:
"Read `agents/code-reviewer.md` in the h3nr7-coding-tools plugin and
follow it as your instructions." The plugin's folder is the one this
skill's own `SKILL.md` is in, two levels up.

**With no sub-agent tool at all**, review the three axes yourself, one
after another, each against the agent's rules, and keep each axis's
notes apart. Say in the summary and the record that this was a
self-review, which is weaker: the reviewer is also the coordinator, and
the axes share one context.

**Use the most capable model available** for the reviewers when you can
choose. They are the one fresh pair of eyes the change gets.

Check the reports in. You don't redo their reading, but a finding with
no file and line, or missing a label, goes back with the reviewer's
retry, or is sorted as an offer if there is no retry left.

## 5. Sort

Each finding gets one kind. Apply this table, first match wins:

| Finding | Kind |
|---|---|
| `type: failing check` in a file the diff doesn't touch | **record only** |
| `plan: reverses`, or `size: highly complex` | **record only** |
| `type: smell` | **offer** |
| `type: not asked for` | **offer** |
| `size: complex` and `reach: beyond` | **offer** |
| anything else | **fix now** |

- **Record only** is a U-turn on the plan, something too big to fix in
  a review, or a check that was already failing before this change. It is reported and recorded, and fixed later as its own
  request: `linear-quick-fix` for a contained fix, `linear-brainstorming`
  for a U-turn.
- **Offer**: the user picks which to fix, in step 7. A smell is a
  judgement call, and scope creep is working code someone wrote on
  purpose, so neither is ever changed without a yes.
- **Fix now** is straightforward, or inside what was built here. It is
  fixed in step 6.

**One place, two axes.** When two axes report the same problem at the
same place, it is one fix and stays in both reports. If their kinds
differ, the more cautious kind wins: record only over offer, offer over
fix now. One exception: a `failing check` in a file the diff touches is
fixed now over an offer, because the branch broke it. Record only still
wins over it: a U-turn is never undone without a yes.

**A label that is plainly wrong** (say, `straightforward` on a change
that rewrites the plan's data model) goes back to that reviewer once,
with the reason, as a missing label does. If the retry keeps it and you
are still sure, sort the finding your way and say so beside it in the
record: `Ruling: <kind>, not <kind>. Why: <reason>.` A calling skill
also records that ruling on its feature issue.

**When fixing isn't possible** (step 6's conditions), every fix-now
finding becomes an offer, with the reason beside it.

## 6. Fix

Fix only when all of these hold. Otherwise turn the fix-now findings
into offers, with the reason:

- The branch is the checked-out one. A branch read by ref gets no
  fixes; offer to check it out, and don't switch without a yes.
- The branch is not the default branch. Offer to create a branch for
  the fixes.
- The tree is clean, untracked files included, because tdd-builder
  stops on any change that isn't its own. Never stash on your own.

Then, in this order:

**1. Red tests first.** A `failing check` in a file the diff touches
(the test's own file or the code it exercises) is broken code, and
tdd-builder stops on a red target. So, as `linear-quick-fix` does, find
the cause yourself, in this session: read the failure, read the code,
fix the cause, and never weaken or skip the test. Run the suite until
those tests pass, then commit with `review` in the message, saying which
test it makes pass. If you can't find the cause, leave it: its outcome is
`fix attempted, stopped: <what you found>`. A failure in a file the diff
doesn't touch was not caused by this change: it is record only (step 5),
not fixed here. Before committing, check the suite against step 1's
baseline: nothing that passed there may fail now.

**2. Then the rest.** Dispatch `h3nr7-coding-tools:tdd-builder` once,
with every other fix-now finding as a criterion:

```
Job:        build
Target:     review fixes on <branch>
Criteria:   the lines below, one per finding
            1. <file>:<line> <what must be true when it is fixed, from the finding>
            2. ...
Intent:     <the spec paths, or the issue>; the standards files
Branch:     <branch>, base <head before the fixes>
Commit tag: review, plus the spec issue's identifier when there is one
```

Write each line as the behaviour that must hold, not the edit to make:
"`applyCoupon(cart, "save10")` applies `SAVE10`", not "lowercase the
code". A standards finding with no behaviour to test, such as a rename,
is a line that says so; the agent does it as a refactor under the
existing green tests.

Read the report. Then run the suite yourself and compare it with the
baseline on the report's `Checks` line. A new failure is the agent's:
dispatch once more with the failure in the brief. A failure that was
already in that baseline is not the agent's; it is already a finding
(record only, if it is outside the diff). A line the report calls
`not proved`, or a `Stopped:` the agent couldn't clear, is
`fix attempted, stopped: <reason>`.

**If tdd-builder can't be dispatched**, fix each line yourself, test
first: a test that reproduces the finding, watched failing, then the
least change that passes, then the suite. Say in the summary that the
agent was not used.

## 7. Summarise and offer

Give the user this, and nothing longer:

```
Review: <branch>  (<base7>…<head7>, <n> commits)   correctness: <shallow | full>
Standards    <n> findings   worst: <file:line, one line>
Spec         <n> findings   worst: <file:line, one line>    (or: skipped, no spec)
Correctness  <checks in a few words>; <n> findings   worst: <one line>
Fixed now <n> (<first7>..<last7>)   Offered <n>   Recorded <n>
Record: <where it will be>
```

The worst finding is picked within each axis. Don't name one worst
finding across axes. Name any axis that was `not reviewed`, a
self-review, a fix that stopped, and anything you didn't do because
fixing wasn't possible, with the reason. The full reports go in the
record; print one only when the user asks.

**The offers.** If there are any, ask in one multi-select dialog which
to fix: each offer as an option, with its file and line and why it
wasn't fixed automatically. Fix the ones they tick by step 6's path, and
record the rest as `offered, declined`. If what blocked step 6 still
blocks a ticked fix, ask next, one question at a time:

- **The branch isn't checked out:** check it out, or stop. On a yes,
  switch (the tree must be clean to switch) and fix.
- **The default branch is checked out:** create a branch for the fixes
  from HEAD, named by the project's rules or `review/<topic>`, or stop.
  On a yes, create it, switch, and fix there.
- **The tree is dirty:** stash (`git stash push -u`), or stop so they
  can commit first. On a yes: stash, fix, then always `git stash pop`,
  also when a fix stopped. If the pop conflicts, stop there: git keeps
  the stash, so don't resolve, drop or re-apply it. Tell the user the
  stash entry and the conflicting files, and leave the record
  uncommitted.

Nothing is switched, created or stashed without that yes.

If the dialog can't be answered (a session with no one to ask), record
the offers as `offered, open`.

## 8. Record

Write the record once, after the fixes and the offers are settled, so
it shows what happened. `references/record.md` has the formats.

- **With Linear and a spec issue:** one comment on the spec issue, and
  one backlog issue for each record-only finding and each fix that
  stopped, related to the spec issue, in its project. A spec issue that
  is already done gets the comment and stays done.
- **Without Linear, or with no spec issue:** the review doc,
  `docs/plans/YYYY-MM-DD-<topic>-review.md`. The topic is the plan
  pair's, or else the branch name. A second review of the same branch
  adds a dated section to the same file. With Linear but no spec issue,
  offer to file the record-only findings as issues, and ask which
  project.

Commit the review doc as the last commit on the reviewed branch, with
the message `review: record`, so it never dirties the tree for a later
fix. Commit only the record, whatever else is staged:
`git add -- <doc> && git commit --only -m "review: record" -- <doc>`
(add the plan doc to both lists when its `Review:` line changed). On the
default branch, or a branch that isn't checked out, leave it uncommitted
and say so.

A review with no findings still leaves a record that says so.

**If a Linear write fails** partway, stop writing to Linear, write the
review doc instead, and say what did reach Linear.

## How to ask

Ask through the question dialog (`AskUserQuestion` in Claude Code; load
it first if it isn't loaded). Each question stands on its own: the user
may see only the dialog. Put your recommendation first, marked
"(Recommended)". With no dialog tool, ask in plain text, one question,
the options as a short numbered list, and stop.

You ask at most these: the base, when on the default branch with none
named; which issue is the spec, when the commits name unrelated ones;
where the spec is, when none is found; which offers to fix; check out
the branch, create one, or stash, when step 6's conditions still block a
ticked fix (step 7); and which project, when filing with no spec issue.

## Never

- Push, merge or open a pull request.
- Switch branch, or create one, without a yes.
- Stash without a yes.
- Commit on the default branch.
- Merge the axes or rank findings across them.
- Run a second review after the fixes.
- Change the status, assignee or labels of an existing issue.

## Thoughts that mean stop and check

| Thought | Reality |
|---------|---------|
| "I can see the problems in the diff, I'll skip a reviewer" | You coordinate. Same eyes, same blind spots, and the reading floods the conversation. |
| "One ranked list is easier to read" | The axes stay apart. Ranking across them hides one behind the other. |
| "This smell is a one-line fix, I'll just do it" | A smell is a judgement call. Offer it. |
| "That extra function isn't in the spec, I'll delete it" | Someone wrote it on purpose. Offer it. |
| "The tree has a stray file, I'll stash it and fix" | Not without a yes. Offer the fixes. |
| "The user will want to see the full reports" | They get the summary. The reports go in the record. |
| "The fixes changed a lot, another review would be safer" | There is no second review. Record what's left. |
| "The reviewer said straightforward but it touches the plan" | Sort by the labels. A label that is plainly wrong goes by step 5's rule: one retry, then a recorded ruling. |
| "The test is red, I'll loosen it" | Find the cause. A test the branch broke is the branch's bug. |
| "I'll write the record now and update it after the offers" | Once, after the offers are settled. |

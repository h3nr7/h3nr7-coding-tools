# The issue behind a pairing session

Read this at step 1, to check Linear and find the issue, at step 3,
before filing one, and at step 6 or 7, before closing it.

One session has one issue. Its description always holds the current
truth, so a new session can carry on from it with the checkpoint commits
and nothing else.

## Contents

- Is Linear available?
- Team, project and labels
- Look for an issue that covers it
- Title
- What it holds: at filing, midway, at the end
- When to write
- An issue that existed before
- What this never does

## Is Linear available?

Linear is available when this session has Linear tools: a connector or
MCP server whose tools read and save issues. Their names vary by setup
(`save_issue`, `create_issue`, `list_teams`), and they may need loading
before use, so search the available tools for "linear" before deciding
there are none. Then make one cheap read, such as listing teams, to
confirm the connection works.

If there are no Linear tools, or the read fails for lack of
authorisation, follow the skill's "Without Linear" section. Say nothing
about it as you find out: the tracking line tells them, once. Don't ask
for an API key, don't try another route into Linear, and don't put the
issue into a different tracker instead.

## Team, project and labels

**Start with the project's instructions.** `CLAUDE.md` or `AGENTS.md`
often has a section on tracking: the workspace, the team, its label
rules. Those rules win over everything below.

**Team.** Use the team the instructions name. Otherwise list the teams:
if there is one, use it; if several, ask which.

**Project.** Only one the instructions or the user name. Otherwise none,
and don't ask.

**Labels.** List the team's labels and use only labels that exist. Follow
the project's label rules where it has them: usually one type label
(`Bug`, `Improvement`, `Feature`) and an area label for each part
touched. Where it has none, give a type label if the team has an obvious
set, and nothing more. If a label seems to be missing, leave it off.

**Everything else.** Leave assignee, priority, estimate, cycle and
milestone unset unless the user asks or the project's instructions say
otherwise.

## Look for an issue that covers it

If the user names an issue, use it. If its agent notes say it is worked
with `linear-build-as-we-chat`, you are resuming.

If they name none, search the team's open issues once, by the words a
person would use for this work. Only a clear match, the same work and not
just the same page, is worth a question: use it, or file a new one? If
nothing is clear, file a new one without mentioning the search.

## Title

`<Area>: <what is true when it's done>`, as a sentence a person could act
on, in the project's own words for the area: "Reports: a calmer header".
Don't put the activity in it ("Pair on reports header").

## What it holds

Write it for a person reading it cold. Short sentences, the same word for
the same thing throughout.

**At filing**, the goal, the empty criteria and the agent notes:

```markdown
## Goal
The /reports header takes less room and reads at a glance.

## Acceptance criteria
(agreed as we go)

+++ Agent notes
* Worked with linear-build-as-we-chat. Mode: real build. Tests: off until wrap-up.
+++
```

Linear gives the branch name in its answer. Once the branch exists, add
its line to the agent notes: `* Branch: <branch>, base <base7>`.

**Midway**, the sections that have something in them:

```markdown
## Goal
The /reports header takes less room and reads at a glance.

## Acceptance criteria
- [ ] The header is one row at 1024px and up
- [ ] Filters survive a page refresh
- [ ] The motion on opening filters feels calm (by eye)

## Decided
* Filters sit behind a button, not a sidebar: keeps the table full width.

## Shortcuts
* The saved filters are hard-coded.

+++ Agent notes
* Worked with linear-build-as-we-chat. Mode: real build. Tests: off until wrap-up.
* Branch: me/abc-52-reports-header, base a1b2c3d
+++
```

- **Goal** changes when the goal does.
- **Acceptance criteria** hold what the user said or agreed to, each one
  an observable result someone else can check, with exact values. The
  first one replaces "(agreed as we go)".
- **Decided** holds a choice and its reason, on one line. The wrap-up
  reads it to tell a deliberate change from a regression, so a change to
  what the page did before belongs here or in a criterion.
- **Shortcuts** hold what is faked or left out today.
- **Mode** is `real build` or `POC: <the question it answers>`. Change it
  when the user corrects it. A dropped POC's becomes
  `POC, dropped: <the question>`, and a real build they gave up on
  `real build, dropped`.

**At the end**, the same, with each proved or signed-off criterion
ticked.

The collapsible section goes last. The connector's own instructions say
how to write one; at the time of writing it opens with `+++ Agent notes`
on its own line and closes with `+++`. It may read back with different
markers (`>>>`).

## When to write

- **At the start:** create the issue in progress, then the branch line.
- **At a hand-back:** save the description, and only if something in it
  changed. No comment, however long the session.
- **At wrap-up of a real build:** tick the criteria, add one comment, set
  the status.
- **When a POC is kept:** save the description before you write the
  design, so Shortcuts and Decided are complete. No comment and no change
  of status: `linear-writing-plans` takes the issue from there.
- **When a POC is dropped, or a real build given up on:** change the
  mode, add one comment, set the status. Tick nothing.

The comment for a real build:

```
Wrapped up in <base7>..<head7>.
Checked: <command> → <result>
Proved by test: <n>, by command: <n>
Signed off by eye: <each criterion, or "none">
Not proved: <each criterion and what it needs, or "none">
Failing before the session: <each test, or "none">
Rulings: <one line each, or "none">
```

The comment for a dropped POC:

```
POC dropped. It asked: <the question>
What it taught: <the answer, and what a next attempt should know>
Why it was dropped: <their reason>
Code: <base7>..<head7> on <branch>, not merged, tests not run.
```

For a real build they gave up on, the first line is `Dropped. It set out
to: <the goal>`, and the rest is the same.

If a save fails, don't retry blindly: it may have succeeded on Linear's
side. Read the issue, or search for its title, and then save only if the
change isn't there.

## An issue that existed before

An issue the user names that this skill didn't file. (One it filed in an
earlier session is not one of these: its agent notes have no `Existed
before` line, and it closes by the skill's own table.)

**At the start**, keep every word of its text. Add the new sections below
it, with the criteria agreed in chat under `## Agreed while pairing` if
it already has criteria of its own. Its agent notes, a section of their
own at the end, gain one line:

`* Existed before this session. Status before: <status>.`

**At wrap-up**, tick its original criteria too, where they were proved or
signed off. That is the only change to its own text.

- It moves to done only when this was a real build, its original criteria
  and the ones agreed in chat are all proved or signed off, and it has no
  open sub-issues.
- A dropped POC, or a real build given up on, puts it back to the status
  in its agent notes, with the comment, whether or not a question was
  answered.
- Otherwise it stays in progress, and the comment says what is left.
- It is never canceled.

## What this never does

- Create labels, teams, projects or templates.
- Assign people, or set priority, estimates or dates, unless asked.
- Delete anything.
- File a second issue, or an issue for something it noticed, unless
  asked. A kept POC's sub-issues are filed by `linear-writing-plans`.
- Edit, re-parent or close any issue but the session's own.

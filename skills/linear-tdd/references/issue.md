# Filing a test-gaps issue in Linear

Read this at step 1, to check Linear and look for an issue that already
covers the work, and at step 5, before showing the issue.

## Contents

- Is Linear available?
- Team, project and labels
- Search for an existing issue
- Title
- Description
- What this never does

## Is Linear available?

Linear is available when this session has Linear tools: a connector or
MCP server whose tools read and save issues. Their names vary by setup
(`save_issue`, `create_issue`, `list_teams`), and they may need loading
before use, so search the available tools for "linear" before deciding
there are none. Then make one cheap read, such as listing teams, to
confirm the connection works.

If there are no Linear tools, or the read fails for lack of
authorisation, follow the skill's "Without Linear" section. Don't ask
for an API key, don't try another route into Linear, and don't put the
issue into a different tracker instead.

## Team, project and labels

**Start with the project's instructions.** `CLAUDE.md` or `AGENTS.md`
often has a section on tracking: the workspace, the team, its label
rules. Those rules win over everything below.

**Team.** Use the team the instructions name. Otherwise list the teams:
if there is one, use it; if several, ask.

**Project.** Only one the instructions or the user name. Otherwise none.

**Labels.** List the team's labels and use only labels that exist. Never
create one: if a label seems to be missing, ask. Follow the project's
label rules where it has them. Where it has none, give a type label if
the team has an obvious set (`Improvement` fits tests added to existing
code) and nothing more.

**Everything else.** Leave status to the team's default, and leave
assignee, priority, estimate, cycle and milestone unset unless the user
asks or the project's instructions say otherwise.

## Search for an existing issue

At step 1, search the team's issues once, by the words a person would
use for this work ("tests", the module's name). If one covers it, name
it and ask whether this is that work. If it is, and it has a plan, that
is `linear-executing-plans`. This skill doesn't update an issue it
didn't create.

## Title

`Tests: <the target>, <what gets proved>`, as a sentence a person could
check:

- "Tests: price module, rounding and the error cases"
- "Tests: feed parser, malformed items and empty feeds"

## Description

Write it for a person reading the issue cold. Short sentences, the same
word for the same thing throughout.

```markdown
<One paragraph: which code, what its tests were missing, and that each
line below is proved by a test that was seen to fail and then pass.>

## Acceptance criteria

- [ ] <a gap, word for word as in the plan doc>
- [ ] <another>

Not in scope: <what was left out at the approval, in a line, or leave
this out>

+++ Agent notes

* Plan: <the tests plan doc's path, relative to the repo root>
* Target: <the files audited, and their test files>
* Intent: <for each criterion that has one, the document that states it>
* Runner: <the test command>

+++
```

The criteria are the approved list, word for word, as checkboxes. They
are ticked as each is proved. Keep each line's intent in the agent
notes, not in the visible list.

**Agent notes.** The collapsible section goes last. The connector's own
instructions say how to write one; at the time of writing it opens with
`+++ Agent notes` on its own line and closes with `+++`. It may read
back with different markers (`>>>`).

## What this never does

- Assign people, or set priority, estimates or dates, unless asked.
- Create labels, teams, projects or templates.
- Edit, re-parent or close an issue it didn't create in this run.
- Delete or cancel anything.
- File issues for suspected bugs, unless the user asks.
- Write to Linear before the user has seen the issue in step 5.

If the create call fails, don't retry blindly: a call that failed on
your side may have succeeded on Linear's. Search for the title first,
then create only if it isn't there.

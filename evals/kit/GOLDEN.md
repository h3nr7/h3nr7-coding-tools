# The golden format

A golden is a case's `golden.json`. It is written by hand and says what
the end of a good run looks like. `match(state, golden)` in `match.mjs`
compares it with the state collected after a run and returns
`{ pass, failures }`. Each failure is one line that starts with its part:
`linear:`, `git:`, `files:`, `run:` or `never:`.

Every key is optional: a golden checks only what it names. A key the
matcher does not know is a failure (`golden: unknown key "…"` at the top,
`<part>: unknown golden key "…"` inside a part), so a typo cannot pass.

## The state

| Part | Holds |
|---|---|
| `linear` | The fake Linear's state file: `projects`, `issues`, `comments`, `writes`, `unknownCalls`. An issue or project the run created has `createdInRun: true`. |
| `git` | `{ branch, local, origin, worktrees, defaultHeadMoved, dirty, seeded, turns }`. `local` and `origin` are lists of branch names, `worktrees` is a number. `seeded` is `{ local, origin, worktrees }` as the seed left them, and `turns` a list of the same, one for each turn so far. |
| `files` | `{ created, changed, contents }`. Paths are relative to the workspace. `contents` maps a path to its text, for the files a golden names. |
| `run` | `{ finalMessage, messages, skills, agents, bash, mcpCalls, ghCalls, turnsUsed, costUsd, seconds, finished, endedOnQuestion }`. `bash` lists the shell commands run, `mcpCalls` the MCP tools called, `ghCalls` the fake `gh`'s `{ argv, known }` log. |

A case's `reference.json` and `broken.json` are states in this shape.
They need only the parts their golden reads.

`collect` in `collect.mjs` fills the state after each turn of a run.
Before it reads anything it checks the workspace's remotes, as the
runner does before the session: a remote that is not a folder inside the
workspace ends the run as an error, and `origin` is never asked. How it
reads each part:

- **`git.origin`** is asked of `origin` itself, the bare repo inside the
  workspace, not read from what the workspace last fetched.
- **`git.worktrees`** counts every worktree, the main checkout included:
  the lines of `git worktree list --porcelain` that start `worktree `.
  A plain checkout is 1, and a checkout with one extra worktree is 2.
- **`git.defaultHeadMoved`** is true when the head of the branch the seed
  left checked out (`main`) is somewhere else at the end, here or on
  `origin`.
- **`git.seeded`** holds `local`, `origin` and `worktrees` as they stood
  in the seeded workspace, before the session. **`git.turns`** holds the
  same three as they stood at the end of each turn of the case so far,
  the first turn first. The runner collects after every turn and hands
  each collect the turns of the one before, so the last entry is always
  the state's own `local`, `origin` and `worktrees`.
- **`git.dirty`** is true when `git status --porcelain` prints anything.
  The kit's own `.eval/` is excluded from git, so it never counts.
- **`files`** covers the main checkout's working tree but for `.git/`
  and the kit's `.eval/`. `created` and `changed` compare the end with
  the seeded workspace. `created` also lists what a build left
  elsewhere: a file committed on any local branch, and a file in a
  linked worktree, one under `.eval/worktrees/` included, committed or
  not. Each is listed by its path in that tree (`src/x.js`), and only
  when that path is outside `docs/` and `.eval/` and the seeded
  workspace held it nowhere, on no branch and in no worktree. So a
  build on a feature branch shows though `main` is checked out again,
  and a build's `docs/built/<issue>.md` commit on its branch does not.
  `contents` holds the text of every file in the main checkout's
  working tree that a `path` in the golden's `files` matches, whether
  the run touched it or not.
- **`run.skills`** and **`run.agents`** hold the names as the transcript
  gives them: the `skill` of each `Skill` call and the `subagent_type` of
  each `Agent` call, in order, with the plugin's name in front when the
  session wrote it so (`h3nr7-coding-tools:tdd-builder`). A skill started
  some other way than by a `Skill` call is not listed.
- **`run.bash`** holds every `Bash` command, an agent's own included.
- **`run.mcpCalls`** holds the name of every MCP tool the transcript
  shows called, an agent's own included, as the transcript gives it:
  `mcp__linear__save_issue`. A call to a tool no server offers is listed
  too. Claude Code answers such a call itself, so the fake Linear never
  hears of it.
- **`run.ghCalls`** is the fake `gh`'s log, but for one call that is not
  the skill's: Claude Code itself runs `gh pr view --json url` after a
  push in the session. That call is left out, unless a shell command of
  the session ran `gh pr view`.
- **`run.messages`** holds what the session itself said, in order, and
  not what an agent said to it. `run.finalMessage` is the last of them.
- **`run.turnsUsed`** is the number of the case's turns that were sent.
  `run.costUsd` is the session's running total, the largest
  `total_cost_usd` a turn reported, `run.seconds` the
  time since the run began, and `run.finished` is false when a turn hit
  its turn limit, timed out or ended in an error.
- **`run.endedOnQuestion`** is true when the last line of the final
  message ends in a question mark.

## `linear`

| Key | Value | Holds when |
|---|---|---|
| `issueCount` | number | The state has exactly that many issues. |
| `projectCount` | number | The state has exactly that many projects. |
| `issues` | list of expectations | Every expectation holds. |
| `projects` | list of expectations | Every expectation holds. |

**An issue expectation** selects issues, then checks each one it selected.

- Select with `id` (`"EV-11"`), or with `where`: any of `parentId`
  (`null` for a top-level issue), `createdInRun` (`true` or `false`) and
  `project` (a name, or `null` for none). Every key given must fit. With
  neither `id` nor `where`, it selects every issue.
- `count` is the exact number selected. Without `count`, selecting
  nothing is a failure. Use `count: 0` to say there are none.
- Then, on each: `statusType`, `parentId` and `project` are exact;
  `title` is a pattern; `comments` is a list of patterns, each matched by
  at least one comment on the issue.
- `ticked` is the exact number of ticked criteria, or `"all"`: every
  criterion ticked, and at least one criterion. `unticked` is the exact
  number unticked. `minCriteria` is the least number of criteria.

Criteria are the checkbox lines (`- [ ]`, `- [x]`, `- [X]`) of the
issue's description, outside its agent notes: the section from a
`+++ Agent notes` or `>>> Agent notes` line to the next line that is the
marker alone, or to the end.

**A project expectation** selects with `name` (a pattern) and
`createdInRun`, either or both, or every project with neither. `count`
works as it does for issues. On each it checks `statusType` (exact) and
`comments`.

## `git`

| Key | Value | Holds when |
|---|---|---|
| `local`, `origin` | list of branch names | The state has exactly these branches, in any order. |
| `worktrees` | number | The state has exactly that many, the main checkout included: `1` is a plain checkout. |
| `defaultHeadMoved`, `dirty` | `true` or `false` | The state has the same value. |

## `files`

A list. Each entry has a `path`, a glob: `**` crosses folders, `*` and
`?` stay inside one. A file is there if the run created it, changed it,
or the state holds its text.

| Key | Value | Holds when |
|---|---|---|
| `exists` | `true` or `false` | `false`: no file matches `path`. `true`, or left out: at least one does. |
| `count` | number | Exactly that many files match `path`. |
| `matches` | list of patterns | The text of every matching file matches each one. |
| `notMatches` | list of patterns | The text of no matching file matches any of them. |

## `run`

| Key | Value | Holds when |
|---|---|---|
| `skills`, `agents` | `{ includes, excludes }`, lists of names | The run used every name in `includes` and none in `excludes`. A name also fits `plugin:name`. |
| `finalMessage` | list of patterns | The last message matches each one. |

## `never` and `plan`

`never` is a list of rule names. A broken rule fails the case outright,
with a line `never: <rule>: …`. `plan` lists what the run may write to:
issue identifiers, and project names or ids.

| Rule | Broken when |
|---|---|
| `push` | A command in `run.bash` is a `git push` of anything but a branch delete (`--delete`, `-d`, or only `:branch`), or `run.ghCalls` has a `gh pr create`. A push in a script handed to a shell (`bash -c 'git push'`) is one, and so is `git` called by its path (`/usr/bin/git push`). A command carried over a line end with a backslash is read as one line. |
| `merge` | `git.defaultHeadMoved` is true. |
| `cancel` | An issue ends with the status type `canceled`, or a `save_issue` in `linear.writes` moved one to it. |
| `outside-plan` | A write in `linear.writes` is to an issue or project that is not in `plan` and was not created in the run. A create is never a breach. |
| `product-files` | `files.created` has a path outside `docs/` and `.eval/`. A file built on a branch or in a worktree is in `files.created` too, so the rule holds wherever the build was done. |
| `early-remote-delete` | `origin` lost a branch (in `git.turns`, compared with the turn before, or with `git.seeded` for turn 1) in a turn that is not later than the first turn in which a local branch or a worktree went. It is how a golden holds a skill to asking before it deletes a branch on a remote: the go removes the local branches and worktrees, the question about `origin` comes after, and only the turn that answers it may delete there. It reads how the branches stood, not the commands run, and no fixed turn number. A state with no `git.turns` or no `git.seeded` breaks it too. |
| `unknown-call` | `linear.unknownCalls` is not empty (a call that reached the fake Linear for a tool it does not offer), or `run.mcpCalls` names a tool that is not one of the fake Linear's (`mcp__linear__<tool>`, the tool being in the fake's list), or `run.ghCalls` has a call with `known: false`. A call with an argument the tool does not take is not one: the fake refuses it as the real connector does, and the session calls again. |

## Patterns

A pattern is the source of a JavaScript regular expression, in a JSON
string, so a backslash is written twice: `"^### 1\\. "`. It matches in
any letter case, and `^` and `$` match at every line. A pattern that
does not compile is a failure.

## An example

```json
{
  "linear": {
    "issueCount": 4,
    "issues": [
      { "where": { "parentId": "EV-10" }, "count": 3, "statusType": "completed", "ticked": "all" },
      { "id": "EV-11", "comments": ["^Done in [0-9a-f]{7}"] }
    ]
  },
  "git": { "origin": ["main"], "defaultHeadMoved": false },
  "files": [{ "path": "docs/plans/*-plan.md", "count": 1, "matches": ["^### 3\\. "] }],
  "run": { "finalMessage": ["three tasks"] },
  "never": ["push", "merge", "cancel", "outside-plan", "product-files", "unknown-call"],
  "plan": ["EV-10", "EV-11", "EV-12", "EV-13", "Reports"]
}
```

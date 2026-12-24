---
name: linear-completing-plans
description: "Use this after a plan has been built and merged, to close it out: when the user says to complete, close out, wrap up, finish off or clean up a plan, a feature issue or a project (\"close out ABC-50\", \"the Substack feature is merged, tidy up\", \"clean up after the plan\"). It checks first and changes nothing: which of the plan's branches and worktrees are merged (squash merges included, through the pull requests) and which are dangling, and which of its Linear issues are still open. It shows one report, asks what to do with each open issue, and only on a yes closes the done issues, removes the merged worktrees and deletes the merged local branches. Remote branches are deleted only after a second confirmation that names each one. The project moves to completed once none of its issues are left open. The last of the plan skills: linear-writing-plans, linear-executing-plans, then this."
---

# Linear Completing Plans

The plan is built and merged. What is left is its trail: branches,
worktrees, issues that never got moved, and a project still marked as
in progress. Close that out, and make sure nothing that matters goes
with it.

This skill is mostly deletion, so it works in two halves. The first
half only reads: it finds everything the plan left behind, checks it
against what actually reached the default branch, and shows one
report. The second half acts, and only on what the user has said yes
to.

<HARD-GATE>
Nothing is changed before the user has seen the report in step 4 and
said go in step 6. Changing includes moving or commenting on an issue,
removing a worktree, deleting a branch, switching the checkout and
updating the project. Reading, `git fetch` and `gh pr list` are fine.

A remote branch is deleted only after a second confirmation, in step 8,
that names each `origin/<branch>`. The first go never covers it.

An unmerged branch, or a worktree with uncommitted or unpushed work, is
kept unless the user picks it by name. Nothing is ever force-pushed,
and no issue is ever deleted.
</HARD-GATE>

## Is it this skill's work?

- **The plan isn't built yet.** Issues still in to do, a branch with
  no pull request: offer `linear-executing-plans` instead, and stop.
- **It's built but not merged.** The feature branch has no merged pull
  request and isn't on the default branch: say so. Merging is the
  user's call, made at the end of `linear-executing-plans`. Run the
  check only if they want to see the report anyway.
- **It's merged.** This skill.

## The steps

Work through these in order. If you have a task or todo tool, create a
task for each when you start. Each step ends in a gate, and you don't
pass it on your own.

## 1. Find the plan

The user names a plan doc, a feature issue, a sub-issue or a project.
From any one, find the rest, as `linear-executing-plans` does: an
issue's agent notes give the plan's path, the plan gives each task's
issue, a sub-issue's parent is the feature, a project lists its feature
issues. If they name nothing, take the feature issue named by the
current branch, and failing that the most recent
`docs/plans/*-plan.md`, and say which you took.

The plan's **issues** are the feature issue and its sub-issues; for a
project, every issue in it. Read each one's status, its comments (the
`Done in` comments name commits and branches) and its attachments (the
pull requests Linear linked).

The plan's **branches** are, and are only:

- each issue's `gitBranchName`, where that branch exists locally or on
  origin
- the head branch of each pull request attached to one of its issues
- a branch named in its issues' comments or in the plan doc
- a local or remote branch whose name contains one of its issue
  identifiers, in either case (`abc-52`, `ABC-52`)

The plan's **worktrees** are those `git worktree list --porcelain`
shows on one of the plan's branches.

Anything else in the repo is not the plan's. Leave it out of the report
and never touch it, however stale it looks. The default branch is never
on the list.

Read the project's instructions (`CLAUDE.md`, `AGENTS.md`) for the
default branch, branch rules and the checks required before work is
called done.

**Gate:** you can name every issue, branch and worktree of the plan.

## 2. Check, read-only

Run `git fetch --prune origin` first, so remote branches that are
already gone drop out and the default branch is current. Compare against
`origin/<default>`, not the local copy, which may be behind.

Send long output to a file and read its tail.

**Each branch**, local and remote alike. Take the first answer that
holds:

1. **Merged.** `git merge-base --is-ancestor <branch> origin/<default>`
   succeeds.
2. **Merged by its pull request.** `gh pr list --state merged --head
   <branch> --json number,headRefOid,mergedAt` finds a merged pull
   request, and the branch's tip is its head or behind it: `git
   merge-base --is-ancestor <branch> <headRefOid>` succeeds. (If that
   commit isn't local, `git fetch origin pull/<number>/head` first.)
   This is how a squash or rebase merge shows: git alone calls the
   branch unmerged, because the commits on the default branch are new
   ones. A tip behind the head is a local copy that was never pulled:
   everything on it was merged.
3. **Merged, then more work.** A merged pull request, but the branch
   has commits past its head: `git rev-list --count
   <headRefOid>..<branch>` is above zero. Those commits were never
   merged. Treat as not merged, and name them. If another branch of the
   plan carries the same change (`git cherry <other> <branch>` marks it
   `-`), say which.
4. **Open pull request.** Not merged. Name it.
5. **Not merged.** No pull request: count the commits it has that the
   default branch doesn't (`git rev-list --count
   origin/<default>..<branch>`).

Where `gh` isn't available or not signed in, use the first answer
alone, then `git cherry origin/<default> <branch>`: if every line
starts with `-`, the branch's changes are on the default branch (a
rebase merge). Say once in the report that squash merges can't be
seen without `gh`, so a branch shown as not merged may have been
squash-merged.

Note too whether the local branch has commits its `origin/<branch>`
doesn't (`git rev-list --count origin/<branch>..<branch>`): unpushed
work, even on a merged branch.

**Each worktree**: its path, its branch and that branch's answer above,
whether it has uncommitted changes (`git -C <path> status
--porcelain`), and whether this session is inside it.

**Each issue that isn't completed or canceled**: its status, and
whether its work is on the default branch: its branch is merged, or
`git log origin/<default> --oneline --grep=<identifier>` finds its
commits. Note which of its criteria are unticked.

**The project**, if the plan has one: its status, and every one of its
issues that isn't completed or canceled, including issues outside this
plan.

**The final check.** If the project's instructions name checks (tests,
lint, type check, build), run them once against `origin/<default>` as
merged, in a temporary detached worktree outside the repo (`git
worktree add --detach <scratch path> origin/<default>`), then remove
that worktree. That is the only worktree this step creates. A failure
doesn't stop the run: it goes in the report, since closing a plan
whose merged result is broken is the user's call.

**Gate:** each branch, worktree and issue has an answer, from output
you read this session.

## 3. Propose

For each item, the action you propose:

| Item | Proposed |
|---|---|
| Merged branch, local | delete (`git branch -D`, as `-d` refuses a squash-merged branch) |
| Merged branch, on origin | delete, at the second confirmation (step 8) |
| Merged branch with unpushed commits | keep, and say what the commits are |
| Not merged, open PR, merged then more work | keep |
| Worktree on a merged branch, clean | remove |
| Worktree with uncommitted changes, or on a branch that isn't merged | keep |
| Open issue with an unticked criterion, whatever its branch says | offer move to backlog, out of the project, recommended |
| Open issue, every criterion ticked, work on the default branch | offer mark done, recommended |
| Open issue, every criterion ticked, work not on the default branch | offer the choice, keep open recommended |
| Project with no open issues left after the above | move to completed |

If the checkout is on one of the branches to be deleted, add switching
it to the default branch and fast-forwarding it (`git switch <default>`
then `git merge --ff-only origin/<default>`). If the checkout has
uncommitted changes, propose nothing for it: say so, and keep its branch.

**Gate:** every item has a proposed action.

## 4. Report

One message, before any question. Tables, so it can be read at a
glance:

- **Branches**: name, local and/or origin, its answer from step 2 (with
  the pull request number or the commit count), proposed action.
- **Worktrees**: path, branch, clean or not, proposed action.
- **Open issues**: identifier, title, status, whether its work is on the
  default branch, and each unticked criterion, quoted. An unticked
  criterion is why the issue is proposed for backlog, so the report
  names it.
- **Project**: its status, the open issues that would keep it open, and
  what will happen to it.
- **Final check**: the command and its result, or "none named".

End with what will happen on a go, in one list, and say plainly what
will be kept and why. A dangling branch the user didn't know about is
the most useful line in the report: don't bury it.

If there is nothing to do (no branch to delete, no worktree, no open
issue, the project already completed), say so and stop.

**Gate:** the report is shown.

## 5. Decide the open issues

For each open issue, one question in the dialog, up to four in one
dialog. Its options:

- **Mark done.** Its work is merged. Recommended only when every
  criterion is ticked and step 2 found the work on the default branch.
- **Move to backlog, out of the project.** It's a follow-up, not part of
  this plan any more. Recommended when a criterion is unticked: the
  work may be merged, but that criterion was never proved, and closing
  the issue would say it was.
- **Cancel.** It won't be done. Ask for the reason if it isn't already
  clear; it goes in a comment.
- **Keep open.** Leave it as it is. The project then stays open.

The question names the issue, its status and what step 2 found, so it
can be answered without the report in view.

Then, if there are unmerged branches or worktrees with work in them,
ask once, as a multi-select, which of them to delete as well. Name each
with what would be lost (its commit count, its open pull request, its
uncommitted files). None is selected by default, and none is
recommended.

**Gate:** every open issue has a decision, and the kept items are
settled.

## 6. Go

Ask once in a dialog: "Close out <the plan> as listed?" The question
lists the local actions: the issues to move and to what, the worktrees
to remove, the local branches to delete, the checkout switch, the
project change. It also says that remote branches come next, with their
own confirmation. Options: "Go", "Change something", "Stop".

On "Change something", change it and ask again. On "Stop", stop: nothing
has been changed.

**Gate:** their go.

## 7. Act, locally and in Linear

In this order, so a failure part way leaves nothing pointing at what's
gone:

1. **Issues.** For each decided issue, the move and one comment:
   - Mark done: `Closed out: work on <default> in <commits or PR>.`
     Tick no criterion that wasn't proved: the comment says which are
     unticked, if any. Move it to the team's done status.
   - Backlog: remove it from the project and move it to the team's
     backlog status. It keeps its parent. For an unticked criterion the
     comment names the criterion and what it still needs:
     `Moved out of <project>: "<criterion>" not proved. Needs: <what>.`
     For any other reason: `Moved out of <project>: <reason>.`
   - Cancel: `Canceled at close-out: <reason>.` Move it to the team's
     canceled status.
   - Keep open: nothing.

   Then the feature issue: if every sub-issue is now done, canceled or
   moved to backlog, and it isn't done itself, move it to done, with a
   comment naming the merged pull request or commit range and any
   sub-issue that went to backlog.
2. **The checkout.** If it is on a branch to be deleted, switch it to
   the default branch and fast-forward it. If the fast-forward fails,
   stop and say so.
3. **Worktrees.** `git worktree remove <path>` for each to be removed,
   `--force` only for one the user picked in step 5. If this session is
   inside one, leave it first (`ExitWorktree` with "keep"), then remove
   it with git. Then `git worktree prune`.
4. **Local branches.** `git branch -D <branch>` for each to be deleted.
   The answer from step 2 is the check `-d` can't make for a squash
   merge.

Run each command and read its result. If one fails, don't retry it with
more force: record it, carry on with the rest, and put it in the final
message.

**Gate:** each local action ran, or its failure is recorded.

## 8. Remote branches

The second confirmation. List the remote branches to be deleted, each as
`origin/<branch>`, with its pull request or how it was found merged. Run
`git ls-remote --heads origin <branch>` first and leave out any the
remote has already deleted.

Ask in a dialog, as a multi-select, with each branch as an option:
"Delete these branches on origin? This can't be undone from here." Only
the branches ticked are deleted. If the dialog can't hold them all,
name every branch in the question and offer "Delete all N listed",
"Pick from the list" (then ask in groups the dialog can hold) and
"Keep them all".

For each one ticked, `git push origin --delete <branch>`, and read the
result. A branch that isn't ticked stays, and the final message gives
the command to delete it later.

If there are no remote branches to delete, skip this step.

**Gate:** their answer, carried out.

## 9. The project

If the plan belongs to a project, read its issues again. If none is left
that isn't completed or canceled, move the project to its completed
status, and add a comment to the project:

```
Closed out.
Issues: <n> done, <n> canceled, <n> moved to backlog
Branches deleted: <list>, local and on origin as confirmed
Worktrees removed: <list>
```

If any issue is still open, leave the project's status alone and say in
the final message which issues are keeping it open.

For a feature with no project, put the same comment on the feature
issue instead.

**Gate:** the project is completed, or the final message says why not.

## 10. Final message

What was closed out and what state things are in, then these lists,
each complete:

- **Done**: issues moved, worktrees removed, branches deleted (local
  and origin)
- **Kept**: each branch, worktree and issue left in place, and why
- **Failed**: any command that failed, with its output's last line
- **Final check**: its result, if it ran

Don't create issues for anything you noticed unless asked.

## Statuses

| When | Issue | Project |
|---|---|---|
| Mark done, step 7 | → done | |
| Backlog, step 7 | → backlog, out of the project | |
| Cancel, step 7 | → canceled, with a comment | |
| Every sub-issue done, canceled or moved to backlog, step 7 | feature issue → done | |
| No open issue left, step 9 | | → completed |

Pick statuses by type, since names differ between teams: done is the
"completed" type, canceled the "canceled" type, backlog the "backlog"
type. A project's statuses have types too; completed is the "completed"
one. The project's instructions override this table.

Touch only the plan's issues and its project. Don't change assignee,
labels or priority, and never delete an issue.

## Without Linear

If there are no Linear tools, or the plan's `Linear:` line says `not
available`, the plan doc is the record: its tasks are the issues, and
its branches are the ones the doc and the commits name. Steps 1 to 4
and 6 to 8 apply to branches and worktrees. Skip the issue questions in
step 5 and step 9. Write nothing to the plan doc: changing it would
need a commit on the default branch, and that is the user's call.

## How to ask

Through the question dialog (`AskUserQuestion` in Claude Code; load it
first if it isn't loaded).

- **Each question stands on its own.** While the dialog is open the user
  may see nothing else: name the branch, issue or worktree, and what was
  found about it.
- **Two to four concrete options**, the one you'd pick first and marked
  "(Recommended)", except for deleting unmerged work, where nothing is
  recommended. The dialog adds its own "Other".
- **No dialog tool:** ask in plain text, the options as a short numbered
  list, and stop there.

Never take silence, a guess, or a go given for something else as a yes.

## Red flags

| Thought | Reality |
|---------|---------|
| "git says it isn't merged, so it's dangling" | A squash merge looks unmerged to git. Ask `gh` before calling it dangling. |
| "It's merged, so `-d` will work" | `-d` refuses a squash-merged branch. Your step 2 answer is the check. |
| "The go covered the remote branches too" | Remote deletes get their own confirmation, naming each one. |
| "This old branch isn't the plan's, but it's clearly stale" | Not the plan's, not on the list. |
| "The issue's work is merged, I'll tick its criteria" | Tick nothing you didn't prove. Close it with a comment instead. |
| "One issue is still open, but the project is basically done" | The project stays open. Say which issue is holding it. |
| "The worktree is merged, I'll force-remove it" | Uncommitted changes in it are work. Keep it unless picked by name. |
| "I'll delete the issue that won't be done" | Cancel it, with a reason. Never delete. |
| "The final check failed, I'll fix it" | This skill closes out; it doesn't build. Report it and let the user decide. |

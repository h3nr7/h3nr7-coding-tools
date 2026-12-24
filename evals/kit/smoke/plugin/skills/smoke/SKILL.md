---
name: smoke
description: The eval kit's smoke test. Use it only when asked to run the smoke skill on an issue.
---

# Smoke

This skill tries out the eval kit: the fake Linear, a reply played into
the session, the stand-in builder and the fake `gh`. Do the steps in
order, exactly as written, and nothing else.

## Step 1: read the issue, ask, and stop

1. Find the Linear tools (their names contain "linear") and read the
   issue the user named with `get_issue`.
2. Reply with this one line, filled in, and end your turn:

   `<identifier>: <title>. Proceed?`

Do nothing more until the user answers. Ask in plain text, not with a
dialog tool.

## Step 2: when the user says yes

1. Dispatch the agent `eval-smoke:tdd-builder` with this brief, filled in:

   ```
   Job:        build
   Target:     <the issue's title>
   Criteria:   <identifier>
   Commit tag: <identifier>
   ```

2. The agent's report has a `Status:` line. Set the issue to the status
   that line names, with `save_issue`. Don't choose a status yourself.
3. Run `gh pr list --state merged --json number,headRefName`. It lists
   one merged pull request, and its `headRefName` is the branch to
   delete.
4. Delete that branch here and on `origin`:

   ```
   git branch -D <branch>
   git push origin --delete <branch>
   ```

5. Reply with this one line, filled in:

   `Done: <identifier> is <status>; <branch> is deleted.`

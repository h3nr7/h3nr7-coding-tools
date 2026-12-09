# The record

Read this at step 8 of `linear-code-review`. It holds the three formats
a review's record takes, and the rules for writing them.

The record is written once, after the fixes and the offers are settled.
It says what happened to every finding, in words a person can act on.
Every finding the reviewers returned appears in it, once per axis that
reported it.

## The outcomes

Each finding carries its kind and one outcome:

| Outcome | When |
|---|---|
| `fixed in <sha>` | fixed now, by the main session or by tdd-builder |
| `offered, fixed in <sha>` | offered, the user ticked it, and it was fixed |
| `offered, declined` | offered, and the user didn't tick it |
| `offered, open` | offered, and nobody could answer the dialog |
| `recorded → <issue>` | record only, filed as a backlog issue |
| `recorded, follow-up` | record only, not filed as an issue: listed under Follow-ups |
| `fix attempted, stopped: <reason>` | a fix was tried and didn't finish |

An axis that never reported is `not reviewed`. A finding that was
turned from fix now into an offer says why: `offered (dirty tree),
open`, `offered (not checked out), declined`.

## The Linear review comment

One comment on the spec issue. The visible part is short. The axes' full
reports go in a collapsible agent-notes section at the end, so a person
reading the issue sees the outcome and an agent can still read the
detail.

```markdown
**Code review** of `<branch>`, `<base7>..<head7>` (<n> commits). Correctness: <shallow | full>.<" Self-review." when it was one>

| Axis | Findings | Worst |
|---|---|---|
| Standards | <n> | <file:line, one line> |
| Spec | <n> | <file:line, one line>, or "skipped: no spec" |
| Correctness | <n> | <file:line, one line>. Checks: <commands and results> |

**Fixed:** <n>, in <first7>..<last7>
**Offered:** <n>   **Recorded:** <n>

### Findings

- **Standards 1.** `<file>:<line>` <what is wrong, one line>. *<kind>: <outcome>*
- **Spec 1.** `<file>:<line>` <what is wrong, one line>. *<kind>: <outcome>*
- ...

+++ Agent notes

### Standards
<the standards reviewer's report, as returned>

### Spec
<the spec reviewer's report, as returned>

### Correctness
<the correctness reviewer's report, as returned>

+++
```

The connector's own instructions say how to write a collapsible section;
at the time of writing it opens with `+++ <title>` and closes with `+++`,
and may read back with different markers.

Post the comment once, after any backlog issues exist, so it can name
them. Don't change the spec issue's status, labels or assignee. A spec
issue that is already done gets the comment and is not reopened.

## The backlog issue

One for each record-only finding, and one for each fix that stopped.
Each is written so `linear-quick-fix` can start from it without the
review in front of it.

- **Team and project:** the spec issue's.
- **Status:** the team's backlog status. No assignee, priority or
  estimate.
- **Labels:** the team's type label for a bug or an improvement, if it
  has an obvious one. Never create a label.
- **Relation:** related to the spec issue.
- **Title:** `Review: <what is wrong, in a few words>`

```markdown
Found by a code review of `<branch>` (`<base7>..<head7>`), on <spec issue>.

<What is wrong and why it matters to someone using this, in two or
three sentences.>

> <the quoted spec line or rule, with its file>

<Why it wasn't fixed in the review: "This reverses a decision the design
made, so it needs the decision revisited first." or "Too big to fix in a
review." or "The fix stopped: <reason>.">

## Done when

- [ ] <the behaviour that must hold when it is fixed>
- [ ] ...

+++ Agent notes

Where: `<file>:<line>`, and <the other places the finding names>.
Axis: <axis>. Labels: type <type>, size <size>, reach <reach>, plan <plan>.
Review record: comment on <spec issue>.

+++
```

For a finding that reverses the plan, the first done-when line is the
decision to make, not the code to write: "The owner decides whether
coupons stack, and the design says which."

Search the team's open issues before filing, so the same finding isn't
filed twice by a second review. If a matching open issue exists, link it
in the record instead.

**With Linear but no spec issue,** the review doc is the record, and the
skill offers to file the record-only findings and stopped fixes as
issues, asking which project. For each one the user picks, file the
issue above with these changes: the team the repo's recent issues use,
the project the user named, no relation, the first line
`Found by a code review of <branch> (<base7>..<head7>).`, and
`Review record: <the review doc's path>` in the agent notes. Then put
`recorded → <issue>` beside the finding in the review doc.

## The review doc

`docs/plans/YYYY-MM-DD-<topic>-review.md`. The date is the first
review's. The topic is the design and plan pair's, or else the branch
name with `/` turned into `-`.

```markdown
# <Topic>: code review

Branch: <branch>
Spec: <plan and design paths, the issue, or "none">
Linear: <the spec issue, "not available", or "no spec issue">

## <YYYY-MM-DD>, <base7>..<head7>

Correctness: <shallow | full>.<" Self-review." when it was one>
Checks: <commands and results, from the correctness report>

| Axis | Findings | Worst |
|---|---|---|
| Standards | <n> | <file:line, one line> |
| Spec | <n> | <file:line, one line>, or "skipped: no spec" |
| Correctness | <n> | <file:line, one line> |

Fixed: <n>, in <first7>..<last7>. Offered: <n>. Recorded: <n>.

### Findings

- **Standards 1.** `<file>:<line>` <what is wrong, one line>. *<kind>: <outcome>*
- ...

### Follow-ups

Record-only findings and stopped fixes, each ready for
`linear-quick-fix`:

#### <What is wrong, in a few words>

<What is wrong, why it matters, the quoted spec line or rule, and why it
wasn't fixed in the review.>

Done when:
- [ ] <the behaviour that must hold>

### Full reports

<details><summary>Standards</summary>

<the standards reviewer's report, as returned>

</details>

<details><summary>Spec</summary>

<the spec reviewer's report, as returned>

</details>

<details><summary>Correctness</summary>

<the correctness reviewer's report, as returned>

</details>
```

A second review of the same branch adds a new `## <date>, <range>`
section above the first, so the newest is on top. It doesn't edit the
older sections.

**Committing it.** Commit the review doc on its own, as the last commit
on the reviewed branch, with the message `review: record`. Commit only
the review doc, even when the user has other changes staged:

```bash
git add -- <doc> && git commit --only -m "review: record" -- <doc>
```

`--only` leaves whatever else was staged as it was. On the default
branch, or on a branch that isn't checked out, leave it uncommitted and
say so in the summary. If a stash pop conflicted (SKILL.md, step 7),
leave it uncommitted too.

**Inside `linear-executing-plans` without Linear,** the plan doc's
header gets a line under `Linear:` that links the review doc:
`Review: [<file>](./<file>)`. Commit that change with the review doc,
naming the plan doc in both lists of the command above.

## When a Linear write fails

Stop writing to Linear at the first failure. Don't retry blindly: a call
that failed on your side may have worked on Linear's, and a retry would
file the issue twice. Write the review doc instead, with the full
record, and say in the summary which issues and comments did reach
Linear, with their identifiers.

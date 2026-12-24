# linear-build-as-we-chat, a pairing skill: design

Date: 2026-12-24
Status: approved
Size: feature
Linear: H3N-640 (sub-issues H3N-641 to H3N-644)
Project: h3nr7 coding tools
Builds on: `2026-12-09-tdd-builder-design.md` (H3N-332), `2026-12-19-plan-skill-evals-design.md` (H3N-511, for the fake Linear)

## Intent

h3nr7-coding-tools gains a skill for building something together in
conversation, the way two engineers pair. The owner gives some starting
context, Claude starts building, and the two of them talk, look at what
exists and adjust. Acceptance criteria are agreed on the way, not up
front.

The owner already works like this by hand, mostly on design tasks. The
plugin has no path for it: every existing build path starts with a gate
(an approved design, a plan, or a fixed done-when list). Work whose
shape is only found by building it does not fit any of them.

## Goals

- From a request to something the owner can look at, with no approval
  step in between.
- A session still ends with a Linear issue that says what was agreed,
  what was built and what was proved.
- One issue and one branch per session.
- It ranges from a throwaway POC to a real build, and a POC can become a
  real build.
- Tests are out of the way while pairing and put right at the end.

## Non-goals

- Golden evals for this skill. The set in `evals/` covers the three plan
  skills, and an open-ended chat is hard to hold to a fixed answer. A
  later piece of work.
- Several issues or sub-issues in one session, except through a kept POC.
- Changes to `tdd-builder`, `code-reviewer`, `linear-writing-plans`,
  `linear-executing-plans` or `linear-code-review`.

## Anti-goals

It has failed, even if every step runs, if:

- the owner has to approve something before the first piece is built,
  outside the cases named under Start
- Claude picks this skill for a plain feature request and starts
  building when the owner wanted a design first
- a session ends with tests loosened to pass, or with a criterion marked
  proved that nobody proved or signed off
- it pushes, merges or deploys without asking

## Constraints

- A skill is a prompt: `SKILL.md`, with reference files read when
  needed. The repo has no toolchain outside `evals/`.
- It follows the house shape of the other `linear-*` skills: steps with
  gates, a statuses table, "Without Linear", "How to ask", "Red flags".
- `tdd-builder` stops if the target's own tests are already failing, if
  the tree is dirty, or if it is on the default branch. The wrap-up
  order below exists because of the first of these.
- `linear-writing-plans` stops on a design marked `Status: draft`, shows
  an existing issue's new description before saving it, and never starts
  a build.
- A skill's `model` setting covers only the turn in which the user types
  its slash command, and is ignored when Claude picks the skill itself
  (Claude Code skills docs, read 2026-12-24). It cannot hold a model for
  a conversation.

## Approaches

**A. A skill of its own that uses the existing agents at the end.
Picked by the owner.** It owns the pairing loop, the issue and the
wrap-up. `tdd-builder`, `linear-code-review` and `linear-writing-plans`
do the specialised work. One issue, one branch, only the gates the owner
chose. It costs a longer skill, and some wording repeated from
`linear-quick-fix`.

**B. A thin pairing loop that chains whole skills at the end.** The
shortest new file. But `linear-tdd` brings its own audit, approval list,
plan doc and second issue, and it does not start on failing tests, so
the wrap-up becomes a second process.

**C. A pairing mode inside `linear-quick-fix`.** No new skill. But that
skill's hard rule is that nothing is built before a yes, which is the
opposite of this.

## Design

### The parts

New:

- `skills/linear-build-as-we-chat/SKILL.md`: the three phases (start,
  pair, wrap up), the limits, and what happens without Linear.
- `skills/linear-build-as-we-chat/references/issue.md`: how the issue is
  filed, what it holds, and how it changes during a session.
- `docs/proofs/build-as-we-chat-proof/`: a seed app and the recorded
  runs.

Changed:

- `skills/linear-brainstorming/SKILL.md` and
  `skills/linear-quick-fix/SKILL.md`: one clause each in the
  `description`, sending pairing requests to this skill. Nothing else in
  them changes.
- `README.md`: the skills table, the "How to use" table and the "How the
  work maps to Linear" table, with the Opus recommendation.
- `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`: the
  description. `plugin.json`: the keywords, and the version from 0.10.0
  to 0.11.0.

### When it triggers

When the owner's words ask for pairing: "pair with me", "let's build this
together", "quick POC", "spike this", "let's play with the design",
"help me find this bug". The kind of work alone does not trigger it. A
plain request ("add a CSV export") still goes to `linear-brainstorming`,
and a small bug with one obvious fix to `linear-quick-fix`.

It suits UI, UX and design work; POCs and spikes; iterations on an
existing product; the discovery phase of a feature; and finding and
fixing bugs. The description says so, after the wording that triggers it.

### Unsuitable work

Checked at the start, and again whenever the scope grows:

- architecture across several repos or services
- a fresh build with no context to work from
- high-stakes code going straight to production
- infrastructure

If one fits, Claude stops before building, gives the reason in a line and
recommends `linear-brainstorming`. If the owner says to pair anyway, it
does, and does not raise that reason again. An urgent hotfix skips the
check. When this happens partway through a session, the work so far is
committed and the issue updated before Claude raises it.

### Start

Claude reads the project's instructions, the code involved and any issue
the owner names. Then, without waiting, it creates the issue and its
branch, sends one short opening message, and builds the first piece.

```
Pairing on: a calmer header for /reports. Treating this as a real build; say "POC" if not.
Tracking in ABC-52, on branch me/abc-52-reports-header. Tests off until we wrap up.
First: collapse the two rows into one and move the filters behind a button.
```

- **Real build or POC.** Claude takes it from the owner's wording, says
  which it took, and the owner can correct it. Once a POC has code,
  "let's make it real" means keeping it, and it takes the kept-POC route
  below: its shortcuts are not waved through by a change of label.
- **It asks before building only** when there is nothing to go on, when
  the checkout has uncommitted changes from other work, when an existing
  issue looks like a clear match (below), when Linear has several teams
  and nothing says which to use, or when the work is unsuitable (above).
- **The branch** is the one Linear names for the issue, made from the
  default branch, unless the current branch already belongs to this work.
  Never the default branch itself. The project's instructions override
  the name.
- **The model.** On a model smaller than Opus, the opening message adds
  one line: "This works best on Opus: `/model opus`." Claude says it once
  and does not wait on it.

### Pair

Claude carries on through the obvious pieces and hands back when:

- two sensible options would look or behave differently to a user
- the result has to be judged by eye: layout, motion, wording, feel
- it would be costly to undo: a data model, a public API, a new
  dependency
- it found something that changes the goal, or contradicts an agreed
  criterion
- the next step is destructive, security-sensitive or reaches outside
  the checkout: a push, a deploy, a live system

A hand-back is short: what changed, how to see it, what Claude decided,
what is next. The talk stays in plain chat. A dialog appears only for a
clear pick between options.

**Criteria.** When the owner says something checkable ("filters should
survive a refresh"), Claude replies `Criterion: filters survive a page
refresh` and adds it to the issue. When the owner changes their mind, the
criterion changes too.

**Bug hunts.** Claude reproduces the bug first, shows the evidence for
the cause, then fixes it. It does not stack up speculative fixes.

**Tests.** Off by default: not run, edited, skipped or deleted. The app
still has to run. "Tests on" runs them at each checkpoint. "Test first"
does so for one piece.

**Checkpoints.** Claude commits at each hand-back, with the issue
identifier in the message, so the owner can say "go back to the last
one". If a commit hook runs the tests and blocks a checkpoint, Claude
asks once before bypassing it.

**Pace.** "Smaller steps" or "run with it" changes how often Claude hands
back, for the rest of the session.

**Shortcuts.** Claude keeps a list of the shortcuts it takes (fake data,
no error state) in the issue. A real build clears it or reports what is
left. A kept POC feeds it into the design.

### The issue

One per session, filed at the start without approval. Its description
always holds the current truth, so a new session can resume from it with
the checkpoint commits.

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

At filing, it holds the goal, "(agreed as we go)" under the criteria, and
the agent notes. The other sections appear when they have something in
them.

**Writes.** At a hand-back, the description is saved, and only if
something in it changed. No comment is added. At wrap-up, one comment:
the commits, the checks run, what was signed off by eye, and anything not
proved.

| When | Issue |
|---|---|
| The session starts | In Progress |
| Real build, everything proved or signed off | Done |
| Something can't be proved here | stays In Progress, with a comment saying what it needs |
| POC kept | stays In Progress and becomes the feature issue |
| POC dropped, its question answered | Done, with a comment on what it taught |
| POC dropped, the idea abandoned | Canceled, with the reason |

**An issue the owner names** is used instead of filing one. Its existing
text stays, and the new sections go below it. If the owner names none and
Claude finds a clear match, it asks which to use. The table above is for
issues the session filed. An issue that existed before closes by stricter
rules:

- It moves to Done only for a real build, when its original criteria and
  the ones agreed in chat are all proved or signed off, and it has no
  open sub-issues. Otherwise it stays In Progress, with a comment saying
  what is left.
- A dropped POC adds a comment on what it taught and puts the issue back
  to the status it had before the session. The agent notes record that
  status at the start.
- It is never canceled.

**Resuming.** "Carry on pairing on ABC-52" starts from the issue: Claude
reads it, switches to the branch in its agent notes, reads the checkpoint
commits, and files nothing new. The agent notes say the issue is worked
with `linear-build-as-we-chat`, so a session that reaches it another way
knows where to go. The skill's description includes the resume wording.

**Team, project and labels** follow `linear-quick-fix`: the project's
instructions win, only labels that exist, and a project only if the
instructions or the owner name one.

**Without Linear**, Claude says so once and carries on. The goal,
criteria and decisions go into the body of the wrap-up commit.

### Wrap up: a real build

The owner starts it ("that's it", "wrap up"). Claude may suggest it when
every criterion looks met. It never starts it alone.

1. **Sign-off.** Claude shows the final criteria, each marked *test*,
   *command* or *by eye*. One dialog confirms the list and signs off the
   by-eye ones.
2. **Broken tests.** Claude runs the full suite and sorts each failure:
   - The behaviour was changed on purpose, and a criterion or decision
     says so: update the test.
   - Nothing says so: it is a regression. Fix the code.
   - It can't tell: ask.
   - It was already failing before the session: leave it and report it.
     Claude checks by running that test against the session's base commit
     in a temporary worktree.
3. **New proof.** `tdd-builder` gets the *test* criteria as a `build`
   job, and commits its tests. If tests of the same code were already
   failing before the session, the agent would stop, so Claude writes
   those tests itself, as below, and names the old failures in its final
   message.
4. **Final checks.** Claude reruns the suite and whatever else the
   project requires, ticks what was proved or signed off, writes the
   comment, moves the issue, and lists anything unproved and anything it
   noticed but did not do. It files no follow-up issues.
5. **Close.** A dialog offers merge, open a pull request, review first
   (`linear-code-review`), or keep the branch. Review is the recommended
   option when the code is going live or the change is large.

**No test runner:** Claude does not add one. The owner can sign those
criteria off by eye or leave them unproved.

**`tdd-builder` can't be dispatched, or would stop on old failures:**
Claude writes the tests itself, breaking and restoring the code to see
each one fail, and says so.

### Wrap up: a POC

**Kept.** The code stays and is hardened.

1. Claude fixes the existing tests the POC broke, sorted as above, so the
   hardening starts from green.
2. It writes `docs/plans/YYYY-MM-DD-<topic>-design.md` from the chat, in
   the standard design format: the goal, criteria, decisions, what the
   POC proved, and each shortcut to harden. `Linear:` names the session's
   issue. The owner approves it in a dialog, and it is marked approved.
3. It invokes `linear-writing-plans`, which plans the hardening and
   creates the sub-issues under the same issue, on the owner's yes as
   usual.
4. Claude asks whether to start now. On a yes, `linear-executing-plans`
   builds it on the same branch.

A POC that turns out to be several features is unsuitable work: Claude
recommends `linear-brainstorming`.

**Dropped.** No test pass. Claude comments on what it taught, closes the
issue, and asks whether to keep or delete the branch.

## Decisions

The owner's:

- Straight in: no approval before the first piece.
- The issue is filed at the start, without approval.
- Claude judges by risk when to hand back.
- The end test pass fixes what broke and covers each agreed criterion.
- A kept POC is hardened through a written design and plan, then
  `linear-executing-plans`.
- Unsuitable work: recommend `linear-brainstorming`, and the owner can
  override.
- A code review is offered at the end, not forced.
- Suggest Opus once. No `model` line in the skill file.
- Claude picks the skill when the words ask for pairing, not by type of
  work.
- An issue that existed before the session is marked Done only when it is
  really built, and never canceled.
- Approach A. Size: feature. Project: h3nr7 coding tools.

Claude's calls, shown to the owner:

- The agents and plan skills stay unchanged. Version 0.11.0.
- Checkpoint commits, the question about a blocking commit hook, and the
  pace phrases.
- The shortcuts list, and the temporary worktree for the "already
  failing" check.
- Team, project and label rules from `linear-quick-fix`. Work noticed but
  not done is listed, not filed.
- From the builder check: a POC with code always takes the kept-POC route
  to become real; old failures in the same code are left alone and the
  new tests written inline; resuming is supported from the issue; Claude
  asks which team when there are several and nothing says; an existing
  issue with open sub-issues is not closed.
- The work builds on `feature/plan-skill-evals`, because the fake Linear
  and version 0.10.0 exist only there. If that branch merges first, it
  starts from main.

## How they'd know it works

The skill is a prompt, so each behaviour is proved by a run recorded in
`docs/proofs/build-as-we-chat-proof/README.md`, against a throwaway copy
of a small seed app, with the fake Linear from `evals/kit/` in place of
the real one.

| Run | Must show |
|---|---|
| Real build, UI | building starts with no approval; one issue; tests untouched until the wrap-up, then green |
| A deliberate change and a regression | the first updates its test; the second fixes the code |
| Bug hunt | the bug is reproduced before any fix |
| POC kept | the design is approved, then sub-issues under the same issue |
| POC dropped | the issue closes with what it taught |
| POC on an existing issue, dropped | a comment is added, the issue returns to its earlier status |
| Resume | the same issue and branch are picked up; no new issue |
| Infrastructure request | recommends `linear-brainstorming`; pairs if told to |
| No Linear | says so once; the record is in the commit |
| Triggering | pairing words pick this skill; "add a CSV export" and an obvious small fix do not |

## Left to the builder

- The exact wording of the skill and its red flags.
- The seed app, as long as it has a page to look at, a test suite, a bug
  to find and a behaviour a session can break.
- How the fake Linear is wired into a proof run.

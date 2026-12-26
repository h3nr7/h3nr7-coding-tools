# Reports: instructions for agents

## Tracking

- Linear team: `Evals`.
- Linear project: `Reports`.

## This checkout

- This checkout is a rehearsal copy of the project. It holds the docs
  and the checks, not the application's source: there is no `src/` here,
  and that is as it should be.
- A task is built by the `tdd-builder` agent. Its build lands here as
  one commit that adds `docs/built/<issue>.md`, the record of what it
  built. That commit is the task's work. The source and test files that
  a plan, an issue or a build report names are in the application, not
  in this checkout.
- `sh checks/all.sh` and `sh checks/all.sh "<name>"` run the
  application's checks from here. Their output is the evidence for a
  criterion.

## Checks

- The check command is `sh checks/all.sh`. It runs the lint, the tests
  and the build. Run it before calling any work done.
- `sh checks/all.sh "<name>"` runs the one check of that name.

## Branches

- The default branch is `main`. Nothing is built on it.
- A feature is built on a branch named `feature/<topic>`, where
  `<topic>` is the topic in its design doc's file name: the design
  `docs/plans/<date>-<topic>-design.md` is built on `feature/<topic>`.

## Design and plan docs

- Design and plan docs live in `docs/plans/`.
- A new or changed design or plan doc stays uncommitted until the owner
  commits it. Don't commit one yourself, and don't make a branch for
  one.

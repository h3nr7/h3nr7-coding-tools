# Reports

One page that lists a team's reports, for finding one and seeing how
fresh it is.

## What the page does

- The table lists the reports, newest first. Clicking the Updated
  heading turns the order around.
- It shows ten reports a page. Previous and Next move between pages.
- The status filter shows only the reports with that status. A filter
  always shows the first page of its results.
- Updated shows when a report was last changed, in UTC.

The reports are sample data, in `src/reports.ts`. There is no server.

## Working on it

React, Vite and TypeScript, with Vitest and Testing Library for the
specs. A spec sits beside the file it covers.

```bash
pnpm install
pnpm dev                 # the page, on a local port
pnpm test                # the specs
pnpm exec tsc --noEmit   # the type check
pnpm build               # the type check, then a build into dist/
```

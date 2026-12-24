# Report dates in the viewer's time zone: design

Date: 2026-11-09
Status: approved
Size: small change
Linear: to be created
Project: Reports

## Intent

A report page shows when the report was generated, under its title. The
date is shown in UTC, so someone in Sydney who ran a report at nine in
the morning sees yesterday's date and 22:00. It should show in the
viewer's own time zone.

## The change

- `src/pages/report.js` writes the generated date into the page with
  `formatDate(report.generatedAt)`, which formats in UTC on the server.
- The page will instead write the date as an ISO string in a `<time>`
  element, and the page script will format it in the browser with the
  viewer's own zone and locale.
- Without scripts the `<time>` element shows the UTC date with "UTC"
  after it, as it does today.

One task, one obvious way to do it: no approaches to choose between.

## Done when

- A viewer whose zone is `Australia/Sydney` sees a report generated at
  `2026-11-08T22:00:00Z` as 9 November, 09:00.
- A viewer whose zone is UTC sees the same date and time as today.
- With scripts off, the page shows the UTC date followed by `UTC`.

## Not doing

- A setting to pick a time zone. The browser's zone is the viewer's.
- Dates anywhere but the report page.

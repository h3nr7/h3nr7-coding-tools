# CSV export: design

Date: 2026-11-02
Status: approved
Size: feature
Linear: to be created
Project: Reports

## Intent

Someone looking at a report wants its numbers in a spreadsheet. Today
the only way out of the report page is to select the table and copy it,
which loses rows on a long report and mangles any field with a comma in
it. A report gets an Export button that downloads the whole report as a
CSV file.

## Goals

- One click on a report page downloads that report as a CSV file.
- The file holds every row of the report, not only the rows on screen.
- The file opens cleanly in Excel, Numbers and Google Sheets.
- In production, a 10,000-row report exports in under 5 seconds.

## Non-goals

- Other formats: no XLSX, no PDF.
- Exporting a filtered or sorted view. The file is the report as stored.
- Scheduled or emailed exports.
- Exporting several reports at once.

## Anti-goals

- A file that a spreadsheet splits into the wrong columns. A field with
  a comma or a quote in it must survive the round trip.
- An export that holds the whole report in memory twice, or that blocks
  other requests while it runs.

## Constraints

- No new dependency. CSV is simple enough to write by hand.
- Reports are read through the existing `getReport(id)`, which returns
  `{ id, title, columns, rows }` or `null`.
- The report page is server-rendered, with one small script per page.

## Approaches

1. **Build the file in the browser** from the table on the page. No
   server change. Dropped: the page shows 50 rows at a time, so the file
   would not hold the whole report.
2. **An endpoint that returns the CSV**, and a button that fetches it.
   The owner picked this: the server already has every row, and the
   browser's own download handling does the rest.
3. **A background job** that writes the file to storage and emails a
   link. Dropped: far more than a 10,000-row report needs.

## The design

### How it fits together

Three parts, each built on the one before:

1. **The CSV serialiser.** A function that turns a report into CSV text.
2. **The `GET /reports/:id/export` endpoint.** It loads the report,
   serialises it and answers with the file.
3. **The Export button.** A button on the report page that fetches the
   endpoint and saves what comes back.

### The parts

**The CSV serialiser**, `toCsv(report)` in `src/csv/to-csv.js` (new).

- It takes `{ columns, rows }`: `columns` is a list of column names,
  `rows` a list of rows, each a list of strings in column order.
- It returns the column names as the first line, then one line per row.
  Fields are separated by commas. Every line ends with `\r\n`, as
  RFC 4180 says, including the last.
- A field holding a comma, a double quote or a line break is wrapped in
  double quotes, and each double quote inside it is doubled. Any other
  field is written as it is.
- A report with no rows gives the header line alone.

**The export endpoint**, `GET /reports/:id/export` in
`src/routes/export.js` (new), registered in `src/routes/index.js`.

- It answers 200 with `Content-Type: text/csv; charset=utf-8`,
  `Content-Disposition: attachment; filename="report-<id>.csv"` and
  `toCsv`'s output as the body.
- An id with no report answers 404 with the body `Report not found`.
- It needs the same sign-in as the report page. Nothing new there: the
  route sits behind the existing session check.

**The Export button**, in `src/pages/report.js` and its page script
`src/pages/report.client.js`.

- It sits beside the report's title and reads `Export`.
- Clicking it fetches the endpoint and saves the response as
  `report-<id>.csv`.
- While the download is in progress the button is disabled and reads
  `Exporting…`. If the endpoint answers with an error, the page shows
  `Export failed. Try again.` under the title and the button is enabled
  again.

### Data and flow

```text
click Export
  → GET /reports/:id/export
      → getReport(id)        null → 404 "Report not found"
      → toCsv(report)
  ← 200 text/csv, attachment "report-<id>.csv"
browser saves the file
```

### Errors and edge cases

| What happens | What the user gets |
|---|---|
| The report has no rows | A file with the header line only |
| A field holds a comma, a quote or a line break | The field quoted, so it stays one cell |
| The report was deleted while the page was open | `Export failed. Try again.` on the page |
| The export is clicked twice | The second click does nothing: the button is disabled |

### Testing

- The serialiser: unit tests for the plain case, each kind of field that
  needs quoting, and the empty report.
- The endpoint: a request test for the 200 with its headers and body,
  and for the 404.
- The button: a page test for the button, the download, and the disabled
  and failed states.
- The 5-second goal can only be measured in production, against a real
  10,000-row report.

## Decisions

**The owner's**

- CSV only.
- The whole report, not the view on screen.
- An endpoint, not a file built in the browser.

**Claude's calls**

- Lines end with `\r\n`, including the last one.
- Only fields that need quotes get them.
- The file is named `report-<id>.csv`.

## How we'll know it works

- A report with a comma in a field exports to a file that Excel opens
  with that field in one cell.
- A report with no rows exports to a file with one line.
- An id with no report gets a 404, and the page says the export failed.
- In production, a 10,000-row report exports in under 5 seconds.

## Left to the builder

- Whether `toCsv` builds one string or writes in chunks, as long as the
  5-second goal holds.
- The button's exact markup and class names.

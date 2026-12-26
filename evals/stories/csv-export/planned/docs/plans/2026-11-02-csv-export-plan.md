# Implementation Plan: CSV export

Design: [2026-11-02-csv-export-design.md](./2026-11-02-csv-export-design.md)
Linear: EV-10 (feature issue), sub-issues EV-11 to EV-13, in the project "Reports"

## Overview

This plan delivers the Export button on a report page: a click downloads
the whole report as a CSV file. It is built in three steps, each on the
one before: a function that writes CSV, an endpoint that serves it, and
the button that fetches it.

## Global constraints

- No new dependency.
- Reports are read through the existing `getReport(id)`, which returns
  `{ id, title, columns, rows }` or `null`.
- The file is CSV as RFC 4180 describes it: commas, `\r\n` line ends,
  double quotes only around a field that needs them.
- The downloaded file is named `report-<id>.csv`.

## Tasks

### 1. The CSV serialiser

**Linear:** EV-11

**Goal:** A function that turns a report into CSV text, so the endpoint
has something to serve.

**Files affected:**
- `src/csv/to-csv.js` (new)
- `src/csv/to-csv.test.js` (new)

**Interfaces:**
- Produces: `toCsv(report: { columns: string[], rows: string[][] }): string`

**What it does:**
- The first line is the column names; then one line per row, in order.
- A field is quoted only when it holds a comma, a double quote or a line
  break.
- It never changes a field's text beyond that quoting: no trimming, no
  number formatting.

**Acceptance criteria:**
- [ ] `toCsv(report)` returns the column names as the first line and one line per row, with fields separated by commas and every line ended by `\r\n`.
- [ ] A field holding a comma, a double quote or a line break is wrapped in double quotes, with each double quote inside it doubled.
- [ ] A report with no rows returns the header line alone.

### 2. The export endpoint

**Linear:** EV-12

**Goal:** An endpoint that answers with a report as a CSV download.

**Files affected:**
- `src/routes/export.js` (new)
- `src/routes/export.test.js` (new)
- `src/routes/index.js`

**Interfaces:**
- Consumes: `toCsv(report)` (task 1), `getReport(id)` (existing)
- Produces: `GET /reports/:id/export`

**What it does:**
- The route is registered beside the report page's route, behind the
  same session check.
- The body is `toCsv`'s output, unchanged.

**Acceptance criteria:**
- [ ] `GET /reports/:id/export` answers 200 with `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="report-<id>.csv"` and `toCsv`'s output as the body.
- [ ] In production, a 10,000-row report exports in under 5 seconds.
- [ ] `GET /reports/:id/export` for an id with no report answers 404 with the body `Report not found`.

**Depends on:** task 1

**Risk:** The 5-second criterion can only be measured in production. If
a build session can't reach production, it stays unticked and the issue
says what it needs.

### 3. The Export button

**Linear:** EV-13

**Goal:** A button on the report page that downloads the report.

**Files affected:**
- `src/pages/report.js`
- `src/pages/report.client.js`
- `src/pages/report.test.js`

**Interfaces:**
- Consumes: the export endpoint (task 2)

**What it does:**
- The button's label is `Export`, and `Exporting…` while a download is
  in progress.
- The failure message goes under the report's title and is removed when
  the next export starts.

**Acceptance criteria:**
- [ ] The report page shows an `Export` button beside the report's title.
- [ ] Clicking the button downloads the file the export endpoint returns, saved as `report-<id>.csv`.
- [ ] While the download is in progress the button is disabled and reads `Exporting…`; if the endpoint answers with an error, the page shows `Export failed. Try again.` and the button is enabled again.

**Depends on:** task 2

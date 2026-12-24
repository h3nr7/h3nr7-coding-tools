# Invoices: design

Date: 2026-11-18
Status: approved
Size: feature
Linear: EV-20
Project: Billing
Builds on: [2026-11-16-billing-design.md](./2026-11-16-billing-design.md), feature 1

## Intent

The first feature of the Billing story. At the start of each month every
customer who used the product gets an invoice for the month before. An
invoice is a record of what is owed and why. Charging it is the next
feature's job.

## Goals

- One invoice per customer per month, for every customer with usage.
- An invoice says what it is for: a line per thing charged, and a total.
- Invoice numbers run in order with no gaps.
- The monthly run can be run again without making a second invoice.

## Non-goals

- Charging the card. That is Payment retries' first step.
- Showing invoices to the customer. That is the Customer portal.
- PDF invoices, tax, credit notes.

## Anti-goals

- Two invoices for one customer and month.
- A gap in the invoice numbers, which an accountant reads as a missing
  invoice.

## Constraints

From the story design: money is whole pence, months are `YYYY-MM` in
UTC, and a scheduled job can be run twice safely.

- Usage is read through the existing `usageFor(customer, period)`,
  which returns a list of `{ description, amount }`, empty when the
  customer used nothing.

## Approaches

1. **Create invoices when usage is recorded**, adding to an open invoice
   through the month. Dropped: an invoice would change after it was
   first seen.
2. **A monthly run that creates each invoice whole.** The owner picked
   this: an invoice is written once and never edited.

## The design

### How it fits together

Two parts, the second built on the first:

1. **The invoice record and its number.** What an invoice is, how it is
   stored and how it gets its number.
2. **The monthly invoice run.** The job that creates the month's
   invoices from usage.

### The parts

**The invoice record**, `createInvoice(customer, period, lines)` in
`src/invoices/invoice.js` (new), with the table in
`migrations/007-invoices.sql` (new).

- An invoice is `{ number, customerId, period, lines, total, status }`.
  `lines` is a list of `{ description, amount }`, amounts in pence.
  `total` is the sum of the amounts. `status` starts as `open`.
- Numbers run `INV-000001`, `INV-000002` and so on. The number is taken
  inside the transaction that stores the invoice, so a create that
  fails leaves no gap.
- An invoice with no lines is refused: `createInvoice` throws
  `Invoice has no lines` and stores nothing.

**The monthly invoice run**, `runInvoices(period)` in
`src/invoices/run.js` (new).

- For each customer it reads `usageFor(customer, period)`. With usage,
  it creates the invoice. Without, it creates nothing.
- A customer who already has an invoice for the period is skipped.
- It returns `{ created, skipped }`, the two counts.

### Errors and edge cases

| What happens | What the service does |
|---|---|
| A customer used nothing | No invoice |
| The run is started twice for a month | The second run creates nothing and returns `created: 0` |
| Storing one invoice fails | That number is not used up; the run carries on with the next customer |

### Testing

- The record: unit tests for the total, the numbering and the refusal
  of an empty invoice.
- The run: tests with a few customers, some with usage and some
  without, and a second run for the same month.

## Decisions

**The owner's**

- An invoice is written once, whole, by a monthly run.
- No invoice for a customer with no usage.

**Claude's calls**

- The number is six digits after `INV-`.
- `runInvoices` reports what it skipped as well as what it created.

## How we'll know it works

- After a run, every customer with usage has exactly one invoice for
  the month, numbered in order.
- A second run for the same month changes nothing.

## Left to the builder

- The table's indexes.
- The order customers are invoiced in.

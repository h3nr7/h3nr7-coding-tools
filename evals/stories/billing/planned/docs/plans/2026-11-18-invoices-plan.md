# Implementation Plan: Invoices

Design: [2026-11-18-invoices-design.md](./2026-11-18-invoices-design.md)
Linear: EV-20 (feature issue), sub-issues EV-23 and EV-24, in the project "Billing"

## Overview

This plan delivers the first feature of the Billing story: an invoice
for each customer who used the product in a month. It is built in two
steps: what an invoice is and how it is numbered, then the monthly run
that creates them.

## Global constraints

- Money is whole pence, as an integer. Never a decimal.
- A billing month is written `YYYY-MM`, in UTC.
- Anything that runs on a schedule can be run twice without doing its
  work twice.
- Usage is read through the existing `usageFor(customer, period)`.

## Tasks

### 1. The invoice record and its number

**Linear:** EV-23

**Goal:** An invoice can be created and stored: its customer, its
month, its lines, its total and a number with no gaps.

**Files affected:**
- `src/invoices/invoice.js` (new)
- `src/invoices/invoice.test.js` (new)
- `migrations/007-invoices.sql` (new)

**Interfaces:**
- Produces: `createInvoice(customer: Customer, period: string, lines: { description: string, amount: number }[]): Invoice`
- Produces: `Invoice`, which is `{ number, customerId, period, lines, total, status }`

**What it does:**
- The number is taken inside the transaction that stores the invoice,
  so a create that fails leaves no gap.
- `status` starts as `open`.

**Acceptance criteria:**
- [ ] `createInvoice(customer, period, lines)` stores an invoice whose `total` is the sum of its lines' amounts, in pence, and returns it with the status `open`.
- [ ] Invoice numbers run `INV-000001`, `INV-000002` and so on, with no gaps, in the order the invoices are created.
- [ ] `createInvoice` with no lines throws `Invoice has no lines` and stores nothing.

### 2. The monthly invoice run

**Linear:** EV-24

**Goal:** A run that creates the month's invoices: one for each
customer who used the product, and safe to repeat.

**Files affected:**
- `src/invoices/run.js` (new)
- `src/invoices/run.test.js` (new)

**Interfaces:**
- Consumes: `createInvoice(customer, period, lines)` (task 1), `usageFor(customer, period)` (existing)
- Produces: `runInvoices(period: string): { created: number, skipped: number }`

**What it does:**
- A customer who already has an invoice for the period is skipped and
  counted in `skipped`.
- A customer with no usage gets no invoice and is not counted.

**Acceptance criteria:**
- [ ] `runInvoices(period)` creates one invoice for each customer with usage in that period and none for a customer without, and returns `{ created, skipped }`.
- [ ] Running `runInvoices` a second time for the same period creates no invoice and returns `created: 0`.

**Depends on:** task 1

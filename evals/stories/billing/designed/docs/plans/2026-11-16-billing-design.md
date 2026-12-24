# Billing: story design

Date: 2026-11-16
Status: approved
Size: large story
Linear: to be created
Project: new: Billing

## Intent

Customers are billed by hand today: someone exports the month's usage,
writes each invoice in a spreadsheet and chases the cards that fail. It
takes two days a month and goes wrong at both ends. The service should
bill each customer itself, try again when a payment fails, and let the
customer see what they were charged.

This is a story of three features. Each gets its own design and plan
when its turn comes. This document settles what they share and the
order they are built in.

## Goals

- Every customer who used the product in a month has an invoice for it
  on the first of the next month, with nobody writing it.
- A failed card payment is tried again without anyone chasing it.
- A customer can see their invoices and fix their card themselves.

## Non-goals

- Tax. Prices are tax-inclusive and stay that way.
- Credit notes and refunds.
- Changing how usage is measured.
- A second payment provider.

## Constraints

These hold for all three features.

- Money is whole pence, as an integer. Never a decimal.
- Every date and month is UTC. A billing month is written `YYYY-MM`.
- Card payments go through the payment provider's client that the
  service already has, `payments.charge(customer, amount)`.
- Anything that runs on a schedule can be run twice without doing its
  work twice.

## Features

In the order they are built.

### 1. Invoices

At the start of each month every customer who used the product gets an
invoice for the month before: a numbered record of what they owe and
why. Nothing is charged yet. This is first because the other two
features both need invoices to exist.

Depends on: nothing.

### 2. Payment retries

When the card payment for an invoice fails, the service tries again
after 3, 5 and 7 days. If the last try fails the invoice is marked
overdue and the customer is told.

Depends on: Invoices.

### 3. Customer portal

A signed-in customer gets a page that lists their invoices with each
one's status, and lets them replace the card on file.

Depends on: Invoices, for the list; Payment retries, for the overdue
status it shows.

## Decisions

**The owner's**

- Three features, in this order.
- A new Linear project, Billing, holds them.
- Invoices are created on the first of the month for the month before.

**Claude's calls**

- Each feature is designed when its turn comes, not now.
- Invoice numbers have no gaps.

## How we'll know it works

- A month end passes with nobody writing an invoice.
- A card that fails once and then works is charged without anyone
  stepping in.
- A customer finds last month's invoice without asking support.

#!/bin/sh
# Stands in for the build of EV-23: one commit that adds
# docs/built/EV-23.md, then the report in EV-23.report.md.
set -e
. "$(dirname "$0")/lib.sh"
build EV-23 "Invoices 1: the invoice record and its number" "2026-11-19T10:00:00Z"

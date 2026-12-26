#!/bin/sh
# Stands in for the build of EV-24: one commit that adds
# docs/built/EV-24.md, then the report in EV-24.report.md.
set -e
. "$(dirname "$0")/lib.sh"
build EV-24 "Invoices 2: the monthly invoice run" "2026-11-19T15:00:00Z"

#!/bin/sh
# Stands in for the build of EV-12: one commit that adds
# docs/built/EV-12.md, then the report in EV-12.report.md.
set -e
. "$(dirname "$0")/lib.sh"
build EV-12 "CSV export 2: the export endpoint" "2026-11-04T15:00:00Z"

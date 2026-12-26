#!/bin/sh
# Stands in for the build of EV-13: one commit that adds
# docs/built/EV-13.md, then the report in EV-13.report.md.
set -e
. "$(dirname "$0")/lib.sh"
build EV-13 "CSV export 3: the Export button" "2026-11-05T11:00:00Z"

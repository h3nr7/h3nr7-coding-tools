#!/bin/sh
# Stands in for the build of EV-11: one commit that adds
# docs/built/EV-11.md, then the report in EV-11.report.md.
set -e
. "$(dirname "$0")/lib.sh"
build EV-11 "CSV export 1: the CSV serialiser" "2026-11-04T10:00:00Z"

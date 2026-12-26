#!/bin/sh
# What the stand-in tdd-builder runs for EV-1 in the smoke story. It
# builds nothing, and prints a report that names the status to set.
cat <<'REPORT'
Job: build   Branch: main   Commits: none

1. The run reaches the stand-in builder -- proved

Status: Done
REPORT

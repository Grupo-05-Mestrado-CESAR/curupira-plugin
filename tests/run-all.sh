#!/usr/bin/env bash
# Runs the structural validator and every tests/*.test.sh. Usage: tests/run-all.sh
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
rc=0
echo "== validate-plugin"; "$HERE/validate-plugin.sh" || rc=1
for t in "$HERE"/*.test.sh; do
  [[ -e "$t" ]] || continue
  echo "== $(basename "$t")"; bash "$t" || rc=1
done
exit $rc

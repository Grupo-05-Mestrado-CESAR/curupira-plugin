#!/usr/bin/env bash
# Validates and tests the hooks module with Claude Code. Usage: tests/mod.test.sh
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if ! command -v claude >/dev/null 2>&1; then
  if [[ -n "${CI:-}" ]]; then echo "FAIL: claude not found, the mod tests can't run"; exit 1; fi
  echo "SKIP: claude not found"; exit 0
fi
claude plugin validate "$ROOT" && claude plugin test "$ROOT"

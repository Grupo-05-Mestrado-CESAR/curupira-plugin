#!/usr/bin/env bash
# Tests for scripts/check-version-bump.sh. Usage: tests/check-version-bump.test.sh
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SCRIPT="$ROOT/scripts/check-version-bump.sh"
pass=0; fail=0
ok() { local name=$1; shift; if "$@" >/dev/null 2>&1; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $name"; fi; }
expect_fail() { local name=$1; shift; if "$@" >/dev/null 2>&1; then fail=$((fail+1)); echo "FAIL: $name"; else pass=$((pass+1)); fi; }

ok "patch bump"              bash "$SCRIPT" 0.1.0 0.1.1
ok "minor bump"              bash "$SCRIPT" 0.1.9 0.2.0
ok "major bump"              bash "$SCRIPT" 1.9.9 2.0.0
ok "numeric not lexical"     bash "$SCRIPT" 0.9.0 0.10.0
ok "empty base is 0.0.0"     bash "$SCRIPT" "" 0.1.0
expect_fail "equal version"  bash "$SCRIPT" 0.1.0 0.1.0
expect_fail "lower patch"    bash "$SCRIPT" 0.1.1 0.1.0
expect_fail "lower minor"    bash "$SCRIPT" 0.2.0 0.1.9
expect_fail "lower major"    bash "$SCRIPT" 2.0.0 1.99.99
expect_fail "numeric lower"  bash "$SCRIPT" 0.10.0 0.9.0
expect_fail "invalid new"    bash "$SCRIPT" 0.1.0 v0.2.0
expect_fail "prerelease new" bash "$SCRIPT" 0.1.0 0.2.0-rc1
expect_fail "leading zero"   bash "$SCRIPT" 0.1.0 0.02.0
expect_fail "invalid base"   bash "$SCRIPT" abc 0.2.0
expect_fail "missing args"   bash "$SCRIPT" 0.1.0

echo "check-version-bump: $pass passed, $fail failed"
[[ $fail -eq 0 ]]

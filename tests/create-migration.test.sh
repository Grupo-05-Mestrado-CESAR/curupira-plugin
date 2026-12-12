#!/usr/bin/env bash
# Tests for scripts/create-migration.sh. Usage: tests/create-migration.test.sh
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SCRIPT="$ROOT/scripts/create-migration.sh"
pass=0; fail=0
ok() { local name=$1; shift; if "$@"; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $name"; fi; }
expect_fail() { local name=$1; shift; if "$@" >/dev/null 2>&1; then fail=$((fail+1)); echo "FAIL: $name"; else pass=$((pass+1)); fi; }
new_vault() {
  VAULT=$(mktemp -d)
  mkdir -p "$VAULT/billing-app"
  printf 'name: billing-app\n' > "$VAULT/billing-app/system.yml"
}

# Success
new_vault
out=$(CURUPIRA_VAULT="$VAULT" bash "$SCRIPT" billing-app "Modernize Invoice Export" 2>&1)
rc=$?
dir="$VAULT/billing-app/Migrations/$(date +%Y%m) - Modernize Invoice Export"
note="$dir/Modernize Invoice Export.md"
ok "success exits 0" test "$rc" -eq 0
ok "prints created path" grep -qF "Migration created: $dir" <<<"$out"
for f in "Modernize Invoice Export.md" scope.yml research.md review.md; do
  ok "creates $f" test -f "$dir/$f"
done
ok "note has type migration" grep -qx 'type: migration' "$note"
ok "note has system" grep -qx 'system: billing-app' "$note"
ok "note has status scoping" grep -qx 'status: scoping' "$note"
ok "note has created date" grep -qx "created: $(date +%Y-%m-%d)" "$note"
ok "note has system tag" grep -qx '  - system/billing-app' "$note"
for h in "# Modernize Invoice Export" "## Migration Information" "## Brief" "### Dor" "### Ponto B" "### Escopo" \
         "### Critério de sucesso" "### Restrições" "### Mudanças intencionais" "## Status Log" \
         "## Decision Log" "## Follow-up migrations" "## Related"; do
  ok "note has '$h'" grep -qx "$h" "$note"
done
expect_fail "existing folder fails" env CURUPIRA_VAULT="$VAULT" bash "$SCRIPT" billing-app "Modernize Invoice Export"

# Invalid input
new_vault
expect_fail "unset vault fails" env -u CURUPIRA_VAULT bash "$SCRIPT" billing-app "X Y"
expect_fail "missing vault fails" env CURUPIRA_VAULT="/nonexistent/curupira-$$" bash "$SCRIPT" billing-app "X Y"
expect_fail "non-kebab system fails" env CURUPIRA_VAULT="$VAULT" bash "$SCRIPT" "Billing App" "X Y"
expect_fail "unknown system fails" env CURUPIRA_VAULT="$VAULT" bash "$SCRIPT" other-app "X Y"
expect_fail "slash in name fails" env CURUPIRA_VAULT="$VAULT" bash "$SCRIPT" billing-app "A/B"
expect_fail "empty name fails" env CURUPIRA_VAULT="$VAULT" bash "$SCRIPT" billing-app ""
expect_fail "missing arg fails" env CURUPIRA_VAULT="$VAULT" bash "$SCRIPT" billing-app
ok "invalid input creates nothing" test ! -e "$VAULT/billing-app/Migrations"

echo "passed: $pass, failed: $fail"
[[ $fail -eq 0 ]]

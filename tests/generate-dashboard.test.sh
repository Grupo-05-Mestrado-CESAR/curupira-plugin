#!/usr/bin/env bash
# Tests for scripts/generate-dashboard.sh. Usage: tests/generate-dashboard.test.sh
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SCRIPT="$ROOT/scripts/generate-dashboard.sh"
CREATE="$ROOT/scripts/create-migration.sh"
pass=0; fail=0
ok() { local name=$1; shift; if "$@"; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $name"; fi; }
expect_fail() { local name=$1; shift; if "$@" >/dev/null 2>&1; then fail=$((fail+1)); echo "FAIL: $name"; else pass=$((pass+1)); fi; }
new_vault() {
  VAULT=$(mktemp -d)
  mkdir -p "$VAULT/billing-app"
  printf 'name: billing-app\n' > "$VAULT/billing-app/system.yml"
  CURUPIRA_VAULT="$VAULT" bash "$CREATE" billing-app "Fix Export" >/dev/null
  DIR="$VAULT/billing-app/Migrations/$(date +%Y%m) - Fix Export"
  NOTE="$DIR/Fix Export.md"
  sed -i 's/^status: .*/status: planned/; s/^modules: .*/modules: [billing-core]/' "$NOTE"
  cat > "$DIR/plan.yml" <<'EOT'
phases:
  - id: P1
    name: Say "hi"
    depends_on: []
  - id: P2
    name: Second
    depends_on: [P1]
EOT
  printf 'done: [P1]\n' > "$DIR/progress.yml"
  cat > "$VAULT/billing-app/modules.yml" <<'EOT'
modules:
  - id: billing-core
    depends_on: [shared-db]
  - id: shared-db
  - id: end
EOT
}
has() { grep -qF -- "$1" "$DIR/Status.md"; }

new_vault
bash "$SCRIPT" "$DIR" >/dev/null; rc=$?
ok "exits 0" test "$rc" -eq 0
ok "Status.md exists" test -f "$DIR/Status.md"
ok "Questionnaire.md exists" test -f "$DIR/Questionnaire.md"
ok "mermaid block" has '```mermaid'
ok "P1 done" grep -qE 'class [^ ]*P1[^ ]* done' "$DIR/Status.md"
ok "P2 todo" grep -qE 'class [^ ]*P2[^ ]* todo' "$DIR/Status.md"
ok "P1 --> P2 edge" has 'P1 --> P2'
ok "quote escaped" has 'P1: Say #quot;hi#quot;'
ok "plan done" grep -q 'class .*plan.* done' "$DIR/Status.md"
for m in billing_core shared_db end; do ok "node m_$m" has "m_$m[\""; done
ok "arch edge" has 'm_billing_core --> m_shared_db'
ok "inscope only billing-core" has 'class m_billing_core inscope'
for h in "(required)"; do ok "required headings" grep -q "$h" "$DIR/Questionnaire.md"; done
ok "must-not-stop heading" grep -q '^## What must not stop.*(required)' "$DIR/Questionnaire.md"
ok "note untouched" grep -qx 'status: planned' "$NOTE"

echo "my answer" >> "$DIR/Questionnaire.md"
cp "$DIR/Questionnaire.md" "$VAULT/q.bak"
printf 'junk' > "$DIR/Status.md"
bash "$SCRIPT" "$DIR" >/dev/null
ok "questionnaire kept" cmp -s "$DIR/Questionnaire.md" "$VAULT/q.bak"
ok "status refreshed" has 'flowchart LR'

rm "$VAULT/billing-app/modules.yml"
bash "$SCRIPT" "$DIR" >/dev/null; rc=$?
ok "no modules.yml ok" test "$rc" -eq 0
ok "no architecture line" has 'No architecture map yet'

rm "$DIR/plan.yml" "$DIR/progress.yml"
bash "$SCRIPT" "$DIR" >/dev/null; rc=$?
ok "no plan.yml ok" test "$rc" -eq 0
ok "no plan node" has 'No plan yet'

expect_fail "bad folder fails" bash "$SCRIPT" "$VAULT/nope"
expect_fail "missing arg fails" bash "$SCRIPT"
mkdir "$VAULT/empty - X"
expect_fail "no note fails" bash "$SCRIPT" "$VAULT/empty - X"

echo "passed: $pass, failed: $fail"
[[ $fail -eq 0 ]]

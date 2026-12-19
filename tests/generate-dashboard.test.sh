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
ok "dataviewjs block" has '```dataviewjs'
# Extract the embedded JSON (line "const D = {...};") and the JS body
D_JSON="$(sed -n 's/^const D = \(.*\);$/\1/p' "$DIR/Status.md")"
dq() { printf '%s' "$D_JSON" | yq -p=json "$1"; }
ok "data parses" test -n "$(dq .migration)"
ok "done P1" test "$(dq '.done | join(",")')" = "P1"
ok "phase name with quotes" test "$(dq '.phases[0].name')" = 'Say "hi"'
ok "P2 deps P1" test "$(dq '.phases[1].deps | join(",")')" = "P1"
ok "three modules" test "$(dq '.modules | length')" -eq 3
ok "module end" test "$(dq '.modules[2].id')" = "end"
ok "module deps" test "$(dq '.modules[0].deps | join(",")')" = "shared-db"
ok "inscope" test "$(dq '.inScope | join(",")')" = "billing-core"
ok "hasArch true" test "$(dq .hasArch)" = "true"
ok "lib copied" cmp -s "$ROOT/scripts/dashboard/vendor/echarts.min.js" "$VAULT/.curupira/lib/echarts.min.js"
if command -v node >/dev/null; then
  { echo '(async () => {'; sed -n '/^```dataviewjs$/,/^```$/p' "$DIR/Status.md" | sed '1d;$d'; echo '})'; } > "$VAULT/js.js"
  ok "js syntax" node --check "$VAULT/js.js"
fi
for h in "(required)"; do ok "required headings" grep -q "$h" "$DIR/Questionnaire.md"; done
ok "must-not-stop heading" grep -q '^## What must not stop.*(required)' "$DIR/Questionnaire.md"
ok "note untouched" grep -qx 'status: planned' "$NOTE"

echo "my answer" >> "$DIR/Questionnaire.md"
cp "$DIR/Questionnaire.md" "$VAULT/q.bak"
printf 'junk' > "$DIR/Status.md"
bash "$SCRIPT" "$DIR" >/dev/null
ok "questionnaire kept" cmp -s "$DIR/Questionnaire.md" "$VAULT/q.bak"
ok "status refreshed" has '```dataviewjs'

rm "$VAULT/billing-app/modules.yml"
bash "$SCRIPT" "$DIR" >/dev/null; rc=$?
ok "no modules.yml ok" test "$rc" -eq 0
D_JSON="$(sed -n 's/^const D = \(.*\);$/\1/p' "$DIR/Status.md")"
ok "hasArch false" test "$(dq .hasArch)" = "false"

rm "$DIR/plan.yml" "$DIR/progress.yml"
bash "$SCRIPT" "$DIR" >/dev/null; rc=$?
ok "no plan.yml ok" test "$rc" -eq 0
D_JSON="$(sed -n 's/^const D = \(.*\);$/\1/p' "$DIR/Status.md")"
ok "no phases" test "$(dq '.phases | length')" -eq 0

expect_fail "bad folder fails" bash "$SCRIPT" "$VAULT/nope"
expect_fail "missing arg fails" bash "$SCRIPT"
mkdir "$VAULT/empty - X"
expect_fail "no note fails" bash "$SCRIPT" "$VAULT/empty - X"

echo "passed: $pass, failed: $fail"
[[ $fail -eq 0 ]]

#!/usr/bin/env bash
# Tests for tests/score.py. Usage: tests/score.test.sh
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
tmp=$(mktemp -d)
cat > "$tmp/expected.json" <<'EOF'
{"modules": [{"id": "a", "path": "a/"}, {"id": "b", "path": "b/", "unused": true}],
 "external": [{"module": "a", "kind": "http", "name": "svc"}],
 "rules": [{"id": "R1", "module": "a", "file": "a/x.py", "ranges": [[10, 12]], "covered": true},
           {"id": "R2", "module": "a", "file": "a/x.py", "ranges": [[20, 20]], "covered": false},
           {"id": "R3", "module": "b", "file": "b/y.py", "ranges": [[1, 1]], "covered": false}],
 "migration": {"in_scope": ["a"], "baseline": {"passed": 3, "failed": ["test_broken"]}}}
EOF
cat > "$tmp/modules.json" <<'EOF'
{"modules": [{"id": "alpha", "path": "a", "external": [{"kind": "http"}], "criticality": "high"}]}
EOF
cat > "$tmp/scope.json" <<'EOF'
{"in_scope": ["alpha"],
 "rules": [{"id": "R-001", "source": ["repo:a/x.py:11"], "covered": true},
           {"id": "R-002", "source": ["repo:a/x.py:50"], "covered": false}],
 "baseline": {"status": "ran", "passed": 3, "failed": ["tests.test_x.T.test_broken"]}}
EOF
echo 'null' > "$tmp/empty.json"

fail=0
out=$(python3 "$HERE/score.py" "$tmp/expected.json" "$tmp/modules.json" "$tmp/scope.json" 2>&1)
expect() { grep -qxF "$1" <<<"$out" || { echo "FAIL: expected line: $1"; fail=1; }; }
expect "modules: found 1/2 missing: b extra: 0"
expect "unused flagged: b no"
expect "external http in a: yes"
expect "rules: precision 0.50 (1/2) recall 0.50 (1/2) missed: R2"
expect "coverage flags correct: 1/1"
expect "baseline: status=ran passed=3 (expected 3)"
expect "baseline failed includes test_broken: yes"

out=$(python3 "$HERE/score.py" "$tmp/expected.json" "$tmp/empty.json" "$tmp/empty.json" 2>&1)
expect "modules: found 0/2 missing: a, b extra: 0"
expect "rules: precision 0.00 (0/0) recall 0.00 (0/2) missed: R1, R2"
expect "baseline: status=None passed=None (expected 3)"

sed 's/"passed": 3, "failed": \["test_broken"\]/"passed": [4, 3], "failed": ["test_broken"]/' "$tmp/expected.json" > "$tmp/expected-list.json"
out=$(python3 "$HERE/score.py" "$tmp/expected-list.json" "$tmp/modules.json" "$tmp/scope.json" 2>&1)
expect "baseline: status=ran passed=3 (expected 4 or 3)"

cat > "$tmp/plan.json" <<'EOF'
{"tests": [{"id": "T-001", "kind": "equivalence", "rules": ["R-001"]},
           {"id": "T-002", "kind": "new-behavior", "rules": ["R-002"]}],
 "phases": [{"id": "P1", "modules": ["alpha"], "writes_tests": ["T-001", "T-002"], "verify_with": ["T-001"]},
            {"id": "P2", "modules": ["alpha", "zeta"], "verify_with": ["T-001"]}]}
EOF
cat > "$tmp/plan-nb-in-green.json" <<'EOF'
{"tests": [{"id": "T-001", "kind": "equivalence", "rules": ["R-001"]},
           {"id": "T-002", "kind": "new-behavior", "rules": ["R-002"]}],
 "phases": [{"id": "P1", "modules": ["alpha"], "writes_tests": ["T-001", "T-002"], "verify_with": ["T-001", "T-002"]}]}
EOF
cat > "$tmp/plan-bad.json" <<'EOF'
{"tests": [{"id": "T-002", "kind": "new-behavior", "rules": ["R-002"]}],
 "phases": [{"id": "P1", "modules": ["alpha"], "writes_tests": ["T-002"]}]}
EOF

out=$(python3 "$HERE/score.py" "$tmp/expected.json" "$tmp/modules.json" "$tmp/scope.json" 2>&1)
if grep -q '^plan:' <<<"$out"; then echo "FAIL: plan lines printed without a plan"; fail=1; fi

out=$(python3 "$HERE/score.py" "$tmp/expected.json" "$tmp/modules.json" "$tmp/scope.json" "$tmp/plan.json" 2>&1)
expect "plan: p1 equivalence yes"
expect "plan: rule coverage 0.50 (1/2) missing: R2"
expect "plan: out-of-scope modules: zeta"
expect "rules: precision 0.50 (1/2) recall 0.50 (1/2) missed: R2"

out=$(python3 "$HERE/score.py" "$tmp/expected.json" "$tmp/modules.json" "$tmp/scope.json" "$tmp/plan-bad.json" 2>&1)
expect "plan: p1 equivalence no"
expect "plan: rule coverage 0.00 (0/2) missing: R1, R2"
expect "plan: out-of-scope modules: -"

out=$(python3 "$HERE/score.py" "$tmp/expected.json" "$tmp/modules.json" "$tmp/scope.json" "$tmp/empty.json" 2>&1)
expect "plan: p1 equivalence no"
expect "plan: rule coverage 0.00 (0/2) missing: R1, R2"
expect "plan: out-of-scope modules: -"

out=$(python3 "$HERE/score.py" "$tmp/expected.json" "$tmp/modules.json" "$tmp/scope.json" "$tmp/plan-nb-in-green.json" 2>&1)
expect "plan: p1 equivalence no"

cat > "$tmp/plan-existing.json" <<'EOF2'
{"tests": [{"id": "T-001", "kind": "equivalence", "status": "existing", "rules": ["R-001"]}],
 "phases": [{"id": "P1", "modules": ["alpha"], "verify_with": ["T-001"]}]}
EOF2
cat > "$tmp/plan-unwritten.json" <<'EOF2'
{"tests": [{"id": "T-001", "kind": "equivalence", "status": "to-write", "rules": ["R-001"]}],
 "phases": [{"id": "P1", "modules": ["alpha"], "verify_with": ["T-001"]}]}
EOF2

out=$(python3 "$HERE/score.py" "$tmp/expected.json" "$tmp/modules.json" "$tmp/scope.json" "$tmp/plan-existing.json" 2>&1)
expect "plan: p1 equivalence yes"
out=$(python3 "$HERE/score.py" "$tmp/expected.json" "$tmp/modules.json" "$tmp/scope.json" "$tmp/plan-unwritten.json" 2>&1)
expect "plan: p1 equivalence no"

# map-only mode, depends_on and tests
cat > "$tmp/expected-map.json" <<'EOF'
{"modules": [{"id": "a", "path": "a/", "depends_on": [], "tests": ["tests/test_a.py"]},
             {"id": "b", "path": "b/", "depends_on": [], "tests": []}],
 "rules": [], "migration": {"in_scope": [], "baseline": {"passed": 0, "failed": []}}}
EOF
cat > "$tmp/modules-good.json" <<'EOF'
{"modules": [{"id": "alpha", "path": "a", "depends_on": [], "tests": ["repo:tests/test_a.py"]},
             {"id": "beta", "path": "b"}]}
EOF
cat > "$tmp/modules-bad.json" <<'EOF'
{"modules": [{"id": "alpha", "path": "a", "depends_on": ["beta"], "tests": ["repo:tests/test_wrong.py"]},
             {"id": "beta", "path": "b", "tests": ["repo:tests/test_a.py"]}]}
EOF

out=$(python3 "$HERE/score.py" "$tmp/expected-map.json" "$tmp/modules-good.json" 2>&1)
expect "modules: found 2/2 missing: - extra: 0"
expect "depends_on: correct 2/2 extra edges: -"
expect "tests: precision 1.00 (1/1) recall 1.00 (1/1)"
if grep -qE '^(rules|coverage|baseline|plan)' <<<"$out"; then echo "FAIL: non-map lines in map-only mode"; fail=1; fi

out=$(python3 "$HERE/score.py" "$tmp/expected-map.json" "$tmp/modules-bad.json" 2>&1)
expect "depends_on: correct 1/2 extra edges: a->b"
expect "tests: precision 0.00 (0/2) recall 0.00 (0/1)"

out=$(python3 "$HERE/score.py" "$tmp/expected-map.json" "$tmp/empty.json" 2>&1)
expect "depends_on: correct 0/2 extra edges: -"
expect "tests: precision 0.00 (0/0) recall 0.00 (0/1)"

# score.sh with only a system dir (JSON is valid YAML)
mkdir "$tmp/system" && cp "$tmp/modules-good.json" "$tmp/system/modules.yml"
out=$("$HERE/score.sh" "$tmp/system" 2>&1)
grep -q '^depends_on: ' <<<"$out" || { echo "FAIL: score.sh map-only: $out"; fail=1; }

[[ $fail -eq 0 ]] && echo "OK: score.py"
exit $fail

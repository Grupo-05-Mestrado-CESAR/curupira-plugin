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
{"rules": [{"id": "R-001", "source": ["repo:a/x.py:11"], "covered": true},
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

[[ $fail -eq 0 ]] && echo "OK: score.py"
exit $fail

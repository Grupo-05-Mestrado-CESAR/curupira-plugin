#!/usr/bin/env bash
# Checks that the legacy-sample fixture behaves as its ground truth says.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
FIX="$HERE/fixtures/legacy-sample"
EXP="$HERE/fixtures/legacy-sample.expected.yml"
fail=0
err() { echo "FAIL: $*"; fail=1; }

[[ -d "$FIX" && -f "$EXP" ]] || { err "fixture or ground truth missing"; exit 1; }

out=$(cd "$FIX" && python3 -B -m unittest discover -t . -s tests 2>&1)
grep -q "^Ran 8 tests" <<<"$out" || err "fixture should run 8 tests"
grep -q "^FAILED (failures=1)" <<<"$out" || err "fixture should have exactly 1 failure"
grep -q "^FAIL: test_late_fee_first_period" <<<"$out" || err "the failing test should be test_late_fee_first_period"

tmp=$(mktemp)
yq -o=json "$EXP" > "$tmp"
python3 - "$FIX" "$tmp" <<'PY' || fail=1
import json, pathlib, sys
root = pathlib.Path(sys.argv[1])
exp = json.load(open(sys.argv[2]))
bad = 0
for r in exp["rules"]:
    lines = (root / r["file"]).read_text().splitlines()
    first = r["ranges"][0][0]
    if first > len(lines) or r["anchor"] not in lines[first - 1]:
        print(f"FAIL: {r['id']}: anchor {r['anchor']!r} not on {r['file']}:{first}")
        bad = 1
for m in exp["modules"]:
    if not (root / m["path"]).is_dir():
        print(f"FAIL: module path missing: {m['path']}")
        bad = 1
    for t in m["tests"]:
        if not (root / t).is_file():
            print(f"FAIL: test path missing: {t}")
            bad = 1
sys.exit(bad)
PY

[[ $fail -eq 0 ]] && echo "OK: fixture matches ground truth"
exit $fail

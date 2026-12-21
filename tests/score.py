#!/usr/bin/env python3
"""Score a curupira discovery run against the fixture's ground truth.

Usage: score.py <expected.json> <modules.json> [scope.json [plan.json]]
Without scope.json only the map lines are printed (up to tests). With plan.json, three plan checks are printed at the end.
The JSON files come from the YAML ones via `yq -o=json` (see tests/score.sh).
A cited rule source matches a ground-truth rule when its path ends with the
rule's file and its line falls inside one of the rule's ranges.
"""
import json
import sys


def load(path):
    with open(path) as f:
        return json.load(f) or {}


def norm(path):
    return path.strip().strip("/")


def same_path(actual, expected):
    a, e = norm(actual), norm(expected)
    return a == e or a.endswith("/" + e)


def parse_source(src):
    parts = str(src).rsplit(":", 2)
    if len(parts) == 3:
        path, line = parts[1], parts[2]
    elif len(parts) == 2:
        path, line = parts
    else:
        return None
    try:
        return norm(path), int(line.split("-")[0])
    except ValueError:
        return None


def in_ranges(line, ranges):
    return any(lo <= line <= hi for lo, hi in ranges)


def match_rules(expected_rules, actual_rules):
    pairs, used = [], set()
    for act in actual_rules:
        for src in act.get("source") or []:
            parsed = parse_source(src)
            if not parsed:
                continue
            path, line = parsed
            hit = next((e for e in expected_rules
                        if e["id"] not in used and same_path(path, e["file"]) and in_ranges(line, e["ranges"])), None)
            if hit:
                used.add(hit["id"])
                pairs.append((hit, act))
                break
    return pairs


def yes(flag):
    return "yes" if flag else "no"


def print_map_links(exp_modules, actual_modules, find_module):
    """depends_on and tests lines; actual module ids are translated to ground-truth ids by path."""
    def exp_of(act):
        return next((e for e in exp_modules if same_path(act.get("path", ""), e["path"])), None)

    ids = {a.get("id"): (exp_of(a) or a).get("id") for a in actual_modules}
    correct, extra, actual_tests = 0, [], []
    for a in actual_modules:
        exp = exp_of(a) or {}
        src = ids[a.get("id")]
        extra += [f"{src}->{ids.get(d, d)}" for d in a.get("depends_on") or []
                  if ids.get(d, d) not in exp.get("depends_on", [])]
        actual_tests += [(exp.get("id"), str(t).split(":", 1)[-1]) for t in a.get("tests") or []]
    for e in exp_modules:
        act = find_module(e["path"])
        if act and {ids.get(d, d) for d in act.get("depends_on") or []} == set(e.get("depends_on", [])):
            correct += 1
    print(f"depends_on: correct {correct}/{len(exp_modules)} extra edges: {', '.join(extra) or '-'}")

    exp_tests = [(e["id"], t) for e in exp_modules for t in e.get("tests", [])]
    hit = sum(1 for mod, t in exp_tests if any(m == mod and same_path(a, t) for m, a in actual_tests))
    precision = hit / len(actual_tests) if actual_tests else 0.0
    recall = hit / len(exp_tests) if exp_tests else 0.0
    print(f"tests: precision {precision:.2f} ({hit}/{len(actual_tests)}) "
          f"recall {recall:.2f} ({hit}/{len(exp_tests)})")


def print_plan_checks(exp_rules, pairs, scope, plan):
    tests = {t.get("id"): t for t in plan.get("tests") or []}
    phases = plan.get("phases") or []
    p1 = next((p for p in phases if p.get("id") == "P1"), None)
    def kind(test_id):
        return (tests.get(test_id) or {}).get("kind")

    p1_verify = (p1 or {}).get("verify_with") or []
    p1_writes = (p1 or {}).get("writes_tests") or []
    def from_p1(t):
        return t in p1_writes or (tests.get(t) or {}).get("status") == "existing"
    p1_ok = (bool(p1_verify)
             and all(kind(t) == "equivalence" and from_p1(t) for t in p1_verify))
    print(f"plan: p1 equivalence {yes(p1_ok)}")

    tested = {r for t in tests.values() for r in t.get("rules") or []}
    actual_id = {e["id"]: a.get("id") for e, a in pairs}
    covered = [r["id"] for r in exp_rules if actual_id.get(r["id"]) in tested]
    missing = [r["id"] for r in exp_rules if r["id"] not in covered]
    n, total = len(covered), len(exp_rules)
    print(f"plan: rule coverage {(n / total if total else 0.0):.2f} ({n}/{total}) missing: {', '.join(missing) or '-'}")

    in_scope = set(scope.get("in_scope") or [])
    outside = sorted({m for p in phases for m in p.get("modules") or [] if m not in in_scope})
    print(f"plan: out-of-scope modules: {', '.join(outside) or '-'}")


def main(expected_path, modules_path, scope_path=None, plan_path=None):
    expected = load(expected_path)
    actual_modules = load(modules_path).get("modules") or []

    def find_module(exp_path):
        return next((m for m in actual_modules if same_path(m.get("path", ""), exp_path)), None)

    exp_modules = expected["modules"]
    found = [m for m in exp_modules if find_module(m["path"])]
    missing = [m["id"] for m in exp_modules if not find_module(m["path"])]
    extra = [m for m in actual_modules
             if not any(same_path(m.get("path", ""), e["path"]) for e in exp_modules)]
    print(f"modules: found {len(found)}/{len(exp_modules)} missing: {', '.join(missing) or '-'} extra: {len(extra)}")

    for m in exp_modules:
        if m.get("unused"):
            act = find_module(m["path"])
            print(f"unused flagged: {m['id']} {yes(act and act.get('criticality') == 'unused')}")

    for ext in expected.get("external", []):
        mod = next(m for m in exp_modules if m["id"] == ext["module"])
        act = find_module(mod["path"]) or {}
        hit = any(e.get("kind") == ext["kind"] for e in act.get("external") or [])
        print(f"external {ext['kind']} in {ext['module']}: {yes(hit)}")

    print_map_links(exp_modules, actual_modules, find_module)
    if not scope_path:
        return

    scope = load(scope_path)
    scenario = expected["migration"]
    exp_rules = [r for r in expected["rules"] if r["module"] in scenario["in_scope"]]
    act_rules = scope.get("rules") or []
    pairs = match_rules(exp_rules, act_rules)
    m = len(pairs)
    precision = m / len(act_rules) if act_rules else 0.0
    recall = m / len(exp_rules) if exp_rules else 0.0
    matched_ids = {e["id"] for e, _ in pairs}
    missed = [r["id"] for r in exp_rules if r["id"] not in matched_ids]
    print(f"rules: precision {precision:.2f} ({m}/{len(act_rules)}) "
          f"recall {recall:.2f} ({m}/{len(exp_rules)}) missed: {', '.join(missed) or '-'}")

    correct = sum(1 for e, a in pairs if bool(a.get("covered")) == e["covered"])
    print(f"coverage flags correct: {correct}/{m}")

    baseline = scope.get("baseline") or {}
    exp_base = scenario["baseline"]
    exp_passed = exp_base["passed"]
    if isinstance(exp_passed, list):
        exp_passed = " or ".join(str(v) for v in exp_passed)
    print(f"baseline: status={baseline.get('status')} passed={baseline.get('passed')} (expected {exp_passed})")
    failed = [str(f) for f in baseline.get("failed") or []]
    for name in exp_base["failed"]:
        print(f"baseline failed includes {name}: {yes(any(name in f for f in failed))}")

    if plan_path:
        print_plan_checks(exp_rules, pairs, scope, load(plan_path))


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4, 5):
        sys.exit(__doc__)
    main(*sys.argv[1:])

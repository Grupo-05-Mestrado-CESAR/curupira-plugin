#!/usr/bin/env bash
# Score a discovery (and optionally planning) run of the legacy-sample fixture.
# Usage: tests/score.sh "<vault>/<system>" "<vault>/<system>/Migrations/<yyyymm - Name>" [plan.yml]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
[[ $# -eq 2 || $# -eq 3 ]] || { echo "Usage: $0 <system dir> <migration dir> [plan.yml]"; exit 1; }
tmp=$(mktemp -d)
yq -o=json "$HERE/fixtures/legacy-sample.expected.yml" > "$tmp/expected.json"
yq -o=json "$1/modules.yml" > "$tmp/modules.json"
yq -o=json "$2/scope.yml" > "$tmp/scope.json"
args=("$tmp/expected.json" "$tmp/modules.json" "$tmp/scope.json")
if [[ $# -eq 3 ]]; then
  yq -o=json "$3" > "$tmp/plan.json"
  args+=("$tmp/plan.json")
fi
python3 "$HERE/score.py" "${args[@]}"

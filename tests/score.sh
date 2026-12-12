#!/usr/bin/env bash
# Score a discovery run of the legacy-sample fixture.
# Usage: tests/score.sh "<vault>/<system>" "<vault>/<system>/Migrations/<yyyymm - Name>"
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
[[ $# -eq 2 ]] || { echo "Usage: $0 <system dir> <migration dir>"; exit 1; }
tmp=$(mktemp -d)
yq -o=json "$HERE/fixtures/legacy-sample.expected.yml" > "$tmp/expected.json"
yq -o=json "$1/modules.yml" > "$tmp/modules.json"
yq -o=json "$2/scope.yml" > "$tmp/scope.json"
python3 "$HERE/score.py" "$tmp/expected.json" "$tmp/modules.json" "$tmp/scope.json"

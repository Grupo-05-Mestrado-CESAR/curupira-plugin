#!/usr/bin/env bash
# Fails unless NEW is a strictly greater X.Y.Z version than BASE.
# Usage: scripts/check-version-bump.sh <base-version> <new-version>
# An empty BASE (no plugin.json on the target branch yet) counts as 0.0.0.
set -euo pipefail
[[ $# -eq 2 ]] || { echo "usage: $0 <base-version> <new-version>" >&2; exit 2; }
base=${1:-0.0.0}; new=$2
re='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'
[[ $base =~ $re ]] || { echo "invalid base version: '$base' (expected X.Y.Z)" >&2; exit 1; }
[[ $new =~ $re ]] || { echo "invalid new version: '$new' (expected X.Y.Z)" >&2; exit 1; }
IFS=. read -r b1 b2 b3 <<<"$base"
IFS=. read -r n1 n2 n3 <<<"$new"
if (( n1 > b1 || (n1 == b1 && (n2 > b2 || (n2 == b2 && n3 > b3))) )); then
  echo "version bump ok: $base -> $new"
else
  echo "version must increase: $new is not greater than $base — bump .claude-plugin/plugin.json and marketplace.json" >&2
  exit 1
fi

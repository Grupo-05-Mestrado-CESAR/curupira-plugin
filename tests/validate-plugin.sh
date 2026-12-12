#!/usr/bin/env bash
# Structural checks for the curupira plugin. Usage: tests/validate-plugin.sh
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
fail=0
err() { echo "FAIL: $*"; fail=1; }
fm() { yq --front-matter=extract "$1" "$2" 2>/dev/null; }

# Manifests
for f in .claude-plugin/plugin.json .claude-plugin/marketplace.json; do
  [[ -f "$f" ]] || { err "missing $f"; continue; }
  jq empty "$f" 2>/dev/null || err "$f is not valid JSON"
done
if [[ -f .claude-plugin/plugin.json && -f .claude-plugin/marketplace.json ]]; then
  pv=$(jq -r '.version' .claude-plugin/plugin.json)
  mv=$(jq -r '.plugins[0].version' .claude-plugin/marketplace.json)
  [[ "$pv" == "$mv" ]] || err "version mismatch: plugin.json=$pv marketplace.json=$mv"
  [[ "$(jq -r '.name' .claude-plugin/plugin.json)" == "curupira" ]] || err "plugin name must be curupira"
fi

# Required components
while read -r kind name; do
  [[ -z "${kind:-}" || "$kind" == \#* ]] && continue
  case "$kind" in
    agent)   f="agents/$name.md" ;;
    command) f="commands/$name.md" ;;
    skill)   f="skills/$name/SKILL.md" ;;
    script)  f="scripts/$name" ;;
    file)    f="$name" ;;
    *) err "unknown kind '$kind' in expected-components.txt"; continue ;;
  esac
  [[ -e "$f" ]] || err "missing $kind: $f"
done < tests/expected-components.txt

# Agents: name = filename, description, model
for f in agents/*.md; do
  [[ -e "$f" ]] || continue
  n=$(basename "$f" .md)
  [[ "$(fm .name "$f")" == "$n" ]] || err "$f: frontmatter name must be '$n'"
  [[ -n "$(fm '.description // ""' "$f")" ]] || err "$f: missing description"
  [[ "$(fm .model "$f")" =~ ^(sonnet|opus|haiku)$ ]] || err "$f: model must be sonnet|opus|haiku"
done

# Commands: description
for f in commands/*.md; do
  [[ -e "$f" ]] || continue
  [[ -n "$(fm '.description // ""' "$f")" ]] || err "$f: missing description"
done

# Skills: name = dir name, description
for f in skills/*/SKILL.md; do
  [[ -e "$f" ]] || continue
  n=$(basename "$(dirname "$f")")
  [[ "$(fm .name "$f")" == "$n" ]] || err "$f: frontmatter name must be '$n'"
  [[ -n "$(fm '.description // ""' "$f")" ]] || err "$f: missing description"
done

# Scripts: executable
for f in scripts/*.sh; do
  [[ -e "$f" ]] || continue
  [[ -x "$f" ]] || err "$f is not executable"
done

# Cross-references: every curupira:<name> must be an agent, command, or skill
known=" "
for f in agents/*.md commands/*.md; do [[ -e "$f" ]] && known+="$(basename "$f" .md) "; done
for d in skills/*/; do [[ -d "$d" ]] && known+="$(basename "$d") "; done
if [[ -f tests/planned-components.txt ]]; then
  while read -r n; do [[ -z "$n" || "$n" == \#* ]] || known+="$n "; done < tests/planned-components.txt
fi
refs=$(grep -rhoE 'curupira:[a-z][a-z-]*' agents commands skills README.md 2>/dev/null | sort -u)
for r in $refs; do
  [[ "$known" == *" ${r#curupira:} "* ]] || err "unresolved reference $r"
done

[[ $fail -eq 0 ]] && echo "OK: plugin structure valid"
exit $fail

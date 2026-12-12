#!/bin/bash

# Scaffold a curupira migration folder in the Obsidian vault.
# Usage: create-migration.sh <system> "<Migration Name>"
#
# Creates:
#   $CURUPIRA_VAULT/<system>/Migrations/yyyymm - <Migration Name>/
#     ├── <Migration Name>.md   (central migration note, status: scoping)
#     ├── scope.yml
#     ├── research.md
#     └── review.md

set -e

usage() {
  echo "Usage: $0 <system> \"<Migration Name>\""
  echo ""
  echo "Example: $0 billing-app \"Modernize Invoice Export\""
  exit 1
}

[[ $# -eq 2 ]] || usage

SYSTEM="$1"
NAME="$2"

if [[ -z "${CURUPIRA_VAULT:-}" ]]; then
  echo "Error: CURUPIRA_VAULT is not set (point it at the curupira folder inside your Obsidian vault)."
  exit 1
fi
if [[ ! -d "$CURUPIRA_VAULT" ]]; then
  echo "Error: CURUPIRA_VAULT does not exist: $CURUPIRA_VAULT"
  exit 1
fi
if [[ ! "$SYSTEM" =~ ^[a-z0-9][a-z0-9-]*$ ]]; then
  echo "Error: system must be kebab-case (got: $SYSTEM)"
  exit 1
fi
if [[ ! -f "$CURUPIRA_VAULT/$SYSTEM/system.yml" ]]; then
  echo "Error: unknown system (no $CURUPIRA_VAULT/$SYSTEM/system.yml). Run /curupira:new-system first."
  exit 1
fi
if [[ -z "$NAME" || "$NAME" == */* ]]; then
  echo "Error: migration name must be non-empty and must not contain '/' (got: $NAME)"
  exit 1
fi

TODAY=$(date +"%Y-%m-%d")
DIR="$CURUPIRA_VAULT/$SYSTEM/Migrations/$(date +"%Y%m") - ${NAME}"

if [[ -e "$DIR" ]]; then
  echo "Error: migration folder already exists: $DIR"
  exit 1
fi

mkdir -p "$DIR"
touch "$DIR/scope.yml" "$DIR/research.md" "$DIR/review.md"

cat > "$DIR/${NAME}.md" <<EOF
---
type: migration
system: ${SYSTEM}
modules: []
tech: []
status: scoping
created: ${TODAY}
tags:
  - type/migration
  - system/${SYSTEM}
---
# ${NAME}

## Migration Information
- **System**: ${SYSTEM}
- **Status**: scoping
- **Created**: ${TODAY}

## Brief

### Dor

### Ponto B

### Escopo

### Critério de sucesso

### Restrições

### Mudanças intencionais

## Status Log

## Decision Log

## Follow-up migrations

## Related
EOF

echo "Migration created: ${DIR}"
echo "Files:"
echo "  - ${NAME}.md"
echo "  - scope.yml"
echo "  - research.md"
echo "  - review.md"

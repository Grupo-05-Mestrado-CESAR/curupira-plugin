---
name: list-systems
description: Show every curupira system with a summary of each — repos, module count, map age, and migrations by status from Obsidian. Use when the user asks which systems exist, for an overview of systems, or which migrations are in progress. Read-only.
allowed-tools: Bash(ls:*), Bash(grep:*), Bash(git -C:*), Read
---

# List systems

Print an overview of all curupira systems. **Read-only** — change nothing.

## 1. Collect

- **Systems:** `ls "$CURUPIRA_VAULT"/*/system.yml` → read each `system.yml` (`name`, `title`, `summary`, `repos`).
- **Map:** read `modules.yml` → module count and `mapped_at`. For each repo, compare `git -C <path> rev-parse HEAD` with `mapped_at.commits`; any difference means the map is **stale**.
- **Migrations:** for each system, read the frontmatter `status` of `$CURUPIRA_VAULT/<name>/Migrations/*/<folder's migration name>.md`, e.g. `grep -H -m1 '^status:' "$CURUPIRA_VAULT/<name>/Migrations/"*/*.md` (only the central note has `status:`). Count by status: `scoping`, `researching`, `in-review`, `discovered`, `planning`, `planned`.
- **Drift checks:**
  - Folders in `$CURUPIRA_VAULT/` (other than `Shared` and `_Removed`) with no `system.yml` → "vault folder without a system".
  - `system.yml` without `System.md` → "missing System.md".
  - `system.yml` without `modules.yml` → "not mapped yet".

## 2. Show

```
## curupira systems (<n>)

| System | Summary | Repos | Modules | Map | Migrations |
|---|---|---|---|---|---|
| <title> (`<name>`) | <summary> | <repo names> | <n> | <date> (stale) | <n scoping, n researching, n in-review, n discovered, n planning, n planned> |

### Migrations in progress
**<title>**
- <Migration Name> — <status>
```

Then any drift warnings, one per line.

## Edge cases

- No systems → say so and suggest `/curupira:new-system`.
- `CURUPIRA_VAULT` not set or missing → stop and say how to set it.
- A `system.yml` that can't be read, lacks `name`, or whose `name` differs from its folder → list the folder as "invalid system.yml" and continue.

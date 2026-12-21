---
name: conventions
description: curupira workflow rules shared by every command, skill, and agent — resolving the active system and migration, loading context, file ownership, decision logging, the subagent return contract, read-only repositories, command approval, manual-only commands, and forbidden paths. Load before doing any curupira work.
---

# curupira workflow conventions

These rules are system-agnostic. Everything system-specific comes from the system's files in the vault; their formats are defined in `curupira:knowledge-base`.

## Environment

| Variable | Meaning |
|---|---|
| `CURUPIRA_VAULT` | curupira folder inside the Obsidian vault |

Systems live in the vault, not in the plugin: the system list is the set of `$CURUPIRA_VAULT/*/system.yml` files. Never write system data into the plugin (`${CLAUDE_PLUGIN_ROOT}`, `~/.claude/plugins/`).

## Resolving the active system

**New migration** — first match wins:
1. The first token of the arguments equals a system `name` → that system; the rest is the description.
2. The current working directory is inside a `repos[].path` of exactly one system.
3. Otherwise ask the user, listing the systems (name + summary).

If there are no systems, stop and tell the user to run `/curupira:new-system`.

**Existing migration** — the system is whatever the migration note says:
1. Find the folder under `$CURUPIRA_VAULT/*/Migrations/` named `yyyymm - <Name>` (case-insensitive). If several match, ask which one.
2. Read `system:` from the note's frontmatter. That value is authoritative — never re-infer it.

**No migration** (e.g. `list-systems`) — rule 2 above, else ask.

## Loading context

The orchestrator resolves the system and passes to every subagent:
- the **system name**
- the **migration folder path** (absolute), when there is a migration
- the **mode**, when the agent has several

Every agent, before working:
1. Loads `curupira:conventions` (this skill) via the Skill tool.
2. Reads `$CURUPIRA_VAULT/<system>/System.md` and `system.yml`, plus `modules.yml` and `Architecture.md` when they exist. If `System.md` or `system.yml` is missing, stop and report it.
3. Loads `curupira:knowledge-base` via the Skill tool when it reads or writes vault notes.

Never assume repo paths, commands, module ids, or environments — take them from the system files. If something needed is missing there, say so instead of guessing.

## File ownership

| File / part | Who may edit |
|---|---|
| `System.md`, `system.yml` | `new-system` |
| `modules.yml`, `Architecture.md` | `cartographer` |
| Migration note: frontmatter, Migration Information, Brief, Status Log, Decision Log, Follow-up migrations, Related | `discover` and `plan` (the orchestrators, in the main session) — never subagents; `plan` never edits the Brief, except to apply a discovery amendment (*Discovery amendments* in `curupira:knowledge-base`) |
| `scope.yml`, `research.md` | `analyst` |
| `review.md` | `critic` |
| `plan.md`, `plan.yml` | `planner` |

The user may edit any file. Agents never edit a file they don't own; when they find a problem in someone else's file, they report it under `## Open questions`.

## Decision logging

Applies only to the **migration note's** `## Decision Log` (entry format in `curupira:knowledge-base`). System-level choices made in `new-system` are not logged — they are reflected in `System.md`.

**Log when the user:** approves a migration name or system choice, rejects or redirects an approach, drops something from scope, splits a migration, chooses between options, changes a rule's status, accepts a stale map or a `not-run` baseline, accepts remaining `inferred` rules at approval, reverses an earlier decision, or restates one (as **Reaffirmed**).

**In planning, also log when the user:** confirms or changes the plan's strategy, cuts, reorders, or merges a phase, decides how to proceed when the planner reports the migration out of scope, accepts approval-gate failures, or approves the plan.

**Don't log:** requests for information, routine confirmations ("ok", "go ahead"), typo fixes, or anything where it's unclear that a decision was made.

**How:**
- Don't ask for confirmation. Announce it in one short line first — `Vou registrar isso no Decision Log` — then write the entry in the same turn. If the user says not to log it, remove the entry.
- Subagents never edit the Decision Log: they return a `## Decisions` block, and the orchestrator announces and writes each item.
- A decision made before the migration note exists (e.g. the approved name) is written right after the note is created.
- If you can't resolve which migration note applies, say so and skip logging rather than guess.

## Subagent return contract

Every agent ends with this summary to the orchestrator (not a user-facing message):

```
## Summary
<3–6 lines: what was produced and the key numbers>

## Decisions
- <what was decided or changed> — <why> — replaces: <previous decision or "-">
(or "None")

## Open questions
- <what the user or a later step must resolve>
(or "None")
```

## Read-only repositories

Discovery and planning never change the system's repositories:
- No edits, no new files, no branches, no commits, no checkout, no pull, no stash, no reset — leave the working tree exactly as found.
- Allowed git commands: `status`, `log`, `show`, `rev-parse`, `symbolic-ref`, `ls-files`, `diff`, `grep`, `blame`.
- The only execution of the system's code is a repo's `test_command` (the analyst's baseline). Build artifacts the test command normally produces (e.g. `target/`, `build/`, `__pycache__/`) are acceptable; nothing else.
- One exception, for the cartographer only and only when `CURUPIRA_GRAPHIFY` (absolute path to a `graphify` binary) is set: graphify may run. Read the two variables with `printenv CURUPIRA_GRAPHIFY CURUPIRA_VAULT` (those names only) and write their values literally in every command, so the permission prompt shows real paths. `<graphify>` is the binary and `<graph dir>` is `<vault>/<system>/.graphify/<repo name>`. Exactly these forms:
  - `<graphify> --version`
  - `env -u ANTHROPIC_API_KEY -u OPENAI_API_KEY -u GEMINI_API_KEY -u GOOGLE_API_KEY GRAPHIFY_OUT=<graph dir> GRAPHIFY_BACKEND=none <graphify> extract <repo path> --code-only` (`<graph dir>` absolute, outside every repo)
  - `GRAPHIFY_BACKEND=none <graphify> importers <file> --graph <graph dir>/graph.json`

  Nothing else: no `install`, `uninstall`, `query`, `cluster-only`, `label`, `--out`, `--global`, or `graphify-mcp`, even when graphify's own output suggests it. *Command approval* applies.
- Never install dependencies, change configuration, or start services to make tests run — record the baseline as `not-run` with the reason instead.

## Command approval

Never assume approval. Before any command that executes code or changes state, state what you will run and why, then run it so the Claude Code permission prompt surfaces it. If denied, don't retry verbatim or work around it — stop and report. Don't batch commands to hide them from per-command review.

## Manual-only commands — hard stop

Never run commands that touch live infrastructure or shared environments, even with approval:
- `kubectl apply|create|delete|patch|replace|scale|edit|rollout|cordon|drain|annotate|label`
- `helm install|upgrade|uninstall|rollback`
- `terraform|terragrunt|tofu apply|destroy|import`, `terraform state` mutations
- database migrations or any command against a non-local database

Write the exact command, hand it to the user, and continue with the remaining work.

## Forbidden paths

Never read anything under the system's `forbidden_paths` or anything that looks like a secret (`.env*`, `*secret*`, key files), and never write secret values anywhere (notes, YAML, diagrams).

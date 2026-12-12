# curupira

> **⚠ Work in Progress** — only Pipeline 1 (Discovery) exists; behavior and conventions may change.

A [Claude Code](https://claude.ai/code) plugin for **modernizing systems**. Modernization is read broadly, as a migration: taking part of a legacy system from point A (outdated) to point B (updated to what its users need). Every migration will be accepted by **equivalence tests** — the same tests run against the old and the new code must give the same results.

The pipeline has three stages: **Discovery** → Planning → Execution. This version implements **Discovery**: understand the system, scope one migration precisely, and map the business rules, tests, and baseline that the equivalence tests will rely on. Everything is written to **Obsidian**; the plugin holds no system data.

---

## How it fits together

```
commands/
  discover.md            /curupira:discover — scope (strict brief) → analyst → critic → your review

agents/                  curupira:<name> — subagents, each owns its output files
  cartographer.md        → modules.yml, Architecture.md
  analyst.md             → scope.yml, research.md (rules, tests, baseline)
  critic.md              → review.md (independent review)

skills/
  conventions/           shared rules: resolution, ownership, decision logging, read-only repos
  knowledge-base/        vault layout and every data format
  new-system/            /curupira:new-system — interview + repo scan + cartographer (+ templates/)
  list-systems/          /curupira:list-systems — systems, map age, migrations by status

scripts/
  create-migration.sh    scaffolds a migration folder in the vault
```

### Discovery pipeline

```mermaid
graph TB
    subgraph sys ["/curupira:new-system (once per system)"]
        interview[Usage + technical interview] --> files[System.md + system.yml]
        files --> carto[cartographer: modules.yml + Architecture.md]
        carto --> mapok{Map approved?}
        mapok -->|your notes| carto
    end

    mapok -->|yes| scope

    subgraph disc ["/curupira:discover (once per migration)"]
        scope[Strict brief: Dor, Ponto B, Escopo,<br/>Critério, Restrições, Mudanças intencionais] --> analyst[analyst: rules, test map,<br/>baseline → scope.yml + research.md]
        analyst --> critic[critic: review.md]
        critic -->|REQUEST-CHANGES, once| fix[analyst: fix-review] --> critic2[critic: round 2]
        critic -->|otherwise| you
        critic2 --> you{You approve?}
        you -->|your notes| notes[analyst: incorporate-notes] --> you
    end

    you -->|yes| done([discovered])
```

Migration status: `scoping` → `researching` → `in-review` → `discovered`.

### Obsidian layout

```
$CURUPIRA_VAULT/
├── Dashboard.md
├── Shared/
└── <system>/
    ├── System.md  system.yml  modules.yml  Architecture.md
    ├── Migrations/yyyymm - <Name>/
    │   ├── <Name>.md      Brief, Status Log, Decision Log
    │   ├── scope.yml      structured scope: rules, tests, boundaries, baseline
    │   ├── research.md
    │   └── review.md
    ├── Archive/
    └── Notes/
```

### Decision Log

Every migration note has a `## Decision Log`. Whenever you redirect an approach, cut or split scope, choose between options, change a rule's status, or reverse a decision, Claude announces it ("Vou registrar isso no Decision Log") and records a one-line entry. Subagents return their decisions to the orchestrator, which records them. The log is prepend-only: a change of mind adds an entry that references the one it replaces.

---

## Setup

```bash
# ~/.zshrc
export CURUPIRA_VAULT="$HOME/Obsidian/<vault>/Curupira"
```

Create it once: `mkdir -p "$CURUPIRA_VAULT"`. Then, in Claude Code:

```
/plugin marketplace add <path or git URL of this repo>
/plugin install curupira@curupira
/reload-plugins
```

Prerequisites: Obsidian + Dataview (optional — the notes are plain Markdown).

## Usage

| Command | Purpose |
|---|---|
| `/curupira:new-system [name]` | Interview + repo scan → `System.md`, `system.yml`; cartographer maps modules and diagrams |
| `/curupira:list-systems` | Systems, map age, migrations by status |
| `/curupira:discover [system] "<what to modernize>"` | Start a migration: strict brief → analysis → independent review → your review |
| `/curupira:discover <Migration Name>` | Resume a migration where it stopped |

---

## Development

- Add the marketplace from your clone (`/plugin marketplace add <path>`) and run `/plugin marketplace update curupira` + `/reload-plugins` after each change. Never edit `~/.claude/plugins/cache/`.
- Bump `version` in `.claude-plugin/plugin.json` **and** `.claude-plugin/marketplace.json` (keep them equal) for every release.
- `tests/run-all.sh` runs the structural validator and the script, fixture, and scorer tests. Requires `jq`, `yq` v4, and `python3`.
- End-to-end evaluation against a fixture with known ground truth: [tests/e2e/README.md](tests/e2e/README.md).

### Branching (gitflow)

- `main` is the source of truth — what users install. `develop` is the integration branch.
- Work on `feature/*` (or any branch) off `develop` and open a PR into `develop`. CI runs `tests/run-all.sh`.
- To release: bump the version on `develop` (both manifests), then open a PR `develop` → `main`. CI enforces that the source is `develop` and that the version is strictly greater than `main`'s (`scripts/check-version-bump.sh`). Merge with a **merge commit** (no squash/rebase) so the branches don't diverge.
- Each merge into `main` is tagged `v<version>` automatically.
- No hotfix branches: urgent fixes go through `develop` → `main` like any other change.
- Both branches are protected: PR required, required checks must pass, no force-push or deletion. No review approval is required.

# curupira

> **⚠ Work in Progress** — Pipelines 1 (Discovery) and 2 (Planning) exist; behavior and conventions may change.

A [Claude Code](https://claude.ai/code) plugin for **modernizing systems**. Modernization is read broadly, as a migration: taking part of a legacy system from point A (outdated) to point B (updated to what its users need). Every migration will be accepted by **equivalence tests** — the same tests run against the old and the new code must give the same results.

The pipeline has three stages: **Discovery** → **Planning** → Execution. This version implements the first two: understand the system, scope one migration precisely, map the business rules, tests, and baseline, and then plan the migration around equivalence tests. Everything is written to **Obsidian**; the plugin holds no system data.

---

## How it fits together

```
commands/
  discover.md            /curupira:discover — scope (strict brief) → analyst → critic → your review
  plan.md                /curupira:plan — planner → critic (plan mode) → your review

agents/                  curupira:<name> — subagents, each owns its output files
  cartographer.md        → modules.yml, Architecture.md
  analyst.md             → scope.yml, research.md (rules, tests, baseline)
  critic.md              → review.md (discovery mode); findings in chat (plan mode)
  planner.md             → plan.md, plan.yml (phases, tests, traceability)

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

### Planning pipeline

```mermaid
graph TB
    start([discovered]) --> draft

    subgraph plan ["/curupira:plan (once per migration)"]
        draft[planner: strategy, P1 equivalence tests,<br/>phases → plan.md + plan.yml] --> pcritic[critic, plan mode: findings in chat]
        pcritic -->|REQUEST-CHANGES, once| pfix[planner: fix-review] --> pcritic2[critic: round 2]
        pcritic -->|otherwise| pyou
        pcritic2 --> pyou{You approve?}
        pyou -->|your notes| pnotes[planner: incorporate-notes] --> pyou
    end

    pyou -->|yes, gate checks| planned([planned])
```

Every plan starts with **P1 — equivalence tests on the legacy**: every rule to preserve gets an `equivalence` test, every intentional change a `new-behavior` test, and every later phase names the tests that must pass when it ends. `strategy` is `in-place` or `incremental`; rewriting or translating the legacy is out of scope for now.

Migration status: `scoping` → `researching` → `in-review` → `discovered` → `planning` → `planned`.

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
    │   ├── review.md      discovery reviews
    │   ├── plan.md        the plan in prose
    │   └── plan.yml       phases, tests, rule traceability
    ├── Archive/
    └── Notes/
```

### Decision Log

Every migration note has a `## Decision Log`. Whenever you redirect an approach, cut or split scope, choose between options, change a rule's status, change the plan's strategy or phases, or reverse a decision, Claude announces it ("Vou registrar isso no Decision Log") and records a one-line entry. Subagents return their decisions to the orchestrator, which records them. The log is prepend-only: a change of mind adds an entry that references the one it replaces.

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

For development you can also load the plugin from a local folder for one session: `claude --plugin-dir <path to this repo>`.

Prerequisites: Obsidian + Dataview (optional — the notes are plain Markdown).

### Optional: graphify (experimental)

The cartographer can use [graphify](https://pypi.org/project/graphifyy/) to propose dependency and test-file candidates, which it then checks in the code. Install it in its own virtualenv, outside this plugin and the analyzed repos (don't run `graphify install`), and point `CURUPIRA_GRAPHIFY` at the binary:

```bash
python3 -m venv ~/.local/share/curupira/graphify-venv
~/.local/share/curupira/graphify-venv/bin/pip install graphifyy==0.9.132
export CURUPIRA_GRAPHIFY="$HOME/.local/share/curupira/graphify-venv/bin/graphify"
```

Only local AST extraction runs (no LLM backend). The graph is written to `$CURUPIRA_VAULT/<system>/.graphify/<repo>/`. Unset the variable to map with `grep` alone.

## Usage

| Command | Purpose |
|---|---|
| `/curupira:new-system [name]` | Interview + repo scan → `System.md`, `system.yml`; cartographer maps modules and diagrams |
| `/curupira:list-systems` | Systems, map age, migrations by status |
| `/curupira:discover [system] "<what to modernize>"` | Start a migration: strict brief → analysis → independent review → your review |
| `/curupira:discover <Migration Name>` | Resume a discovery where it stopped |
| `/curupira:plan <Migration Name>` | Plan a discovered migration (or resume planning): planner → critic → your review |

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

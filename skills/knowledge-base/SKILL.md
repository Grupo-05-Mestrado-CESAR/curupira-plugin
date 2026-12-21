---
name: knowledge-base
description: curupira Obsidian knowledge-base convention — vault layout under $CURUPIRA_VAULT, the system files (System.md, system.yml, modules.yml, Architecture.md), the migration note, Brief, Decision Log, scope.yml, research.md and review.md formats, controlled tags, and how to discover prior context and write back. Load whenever reading or writing curupira notes.
---

# curupira knowledge base (Obsidian)

All curupira notes live under one folder inside the user's Obsidian vault, exported as `$CURUPIRA_VAULT` (e.g. `<vault>/Curupira`). The workflow reads and writes nothing else in the vault. The system's repositories are read, never written, during discovery.

## Layout

```
$CURUPIRA_VAULT/
├── Dashboard.md                          # optional Dataview overview
├── Shared/                               # knowledge that spans systems
├── _Removed/                             # reserved for removed systems
└── <system>/                             # one folder per system, named after system.yml `name`
    ├── System.md                         # prose context — new-system
    ├── system.yml                        # exact config — new-system
    ├── modules.yml                       # module catalog — cartographer
    ├── Architecture.md                   # diagrams + dependency tables — cartographer
    ├── .graphify/<repo>/                 # optional code graph (machine cache, safe to delete; holds absolute paths and code identifiers) — cartographer
    ├── Migrations/yyyymm - <Name>/       # active migrations
    │   ├── <Name>.md                     # central migration note — source of truth for migration state
    │   ├── scope.yml                     # structured scope — analyst
    │   ├── research.md                   # findings in prose — analyst
    │   ├── review.md                     # discovery reviews, one section per round — critic
    │   ├── plan.md                       # implementation plan in prose — planner
    │   └── plan.yml                      # structured plan: phases, tests, traceability — planner
    ├── Archive/<year>/                   # reserved for finished migrations
    └── Notes/                            # how-tos, runbooks, references for this system
```

Migration folders are created only by `scripts/create-migration.sh` — never create or move them by hand.

## `System.md`

Frontmatter: `type: system`, `system: <name>`, tags `system/<name>` and `type/system`. Sections, in this order:

| Section | Content |
|---|---|
| Overview | what the system is and how it's split, 3–6 lines |
| Users & usage context | who uses it, where, how often |
| Key features | the 3–5 most important features, ranked, one line each |
| Must not stop | what hurts the business if it stops, and how |
| Unused features | what nobody uses anymore |
| Repositories | per repo: purpose, important dirs, how to build/run/test, its context doc |
| Stack & tooling | languages, frameworks, build, CI/CD, deploy, data stores, messaging |
| Environments | each environment and the promotion path |
| Conventions | cross-cutting rules: secrets, configuration, where logic lives |
| Gotchas | non-obvious constraints |
| Pain points mentioned | pains the user mentioned while registering the system, one line each — raw input for future migrations |

A section with nothing to say reads `_Not documented yet._`

## `system.yml`

```yaml
name: <kebab-case>              # the system's vault folder
title: <title>
summary: <one line>             # shown by list-systems
repos:                          # every repo the system's migrations may touch
  - name: <repo>
    path: <local checkout>
    role: app | infra | config | docs
    main_branch: main
    context_doc: CLAUDE.md      # repo's own context doc; empty if none
    test_command: "<command>"   # run from the repo's `path`; empty if none
environments: [dev, prod]
promotion: [dev, prod]
tags:
  tech: [<tech>]                # controlled vocabulary for tech/* tags
forbidden_paths: []             # never read (e.g. local secrets folders)
```

## `modules.yml`

```yaml
mapped_at:
  date: yyyy-mm-dd
  commits: {<repo>: <HEAD sha>}
modules:
  - id: <kebab-case>            # stable id; also the module/<id> tag
    repo: <repo name>
    path: <path inside the repo>
    purpose: "<what it does, in business language>"
    depends_on: [<module id>]
    external:
      - {kind: database | queue | http | file | other, name: "<what>", evidence: "<repo>:<path>:<line>"}
    libraries:
      - {name: "<lib>", version: "<version>", status: current | outdated | abandoned | unknown, evidence: "<why, or empty>"}
    criticality: high | medium | low | unused
    features: ["<feature from System.md Key features>"]
    tests: ["<repo>:<path>"]
```

## `Architecture.md`

Frontmatter: `type: architecture`, `system: <name>`, tags `system/<name>` and `type/architecture`. Sections:

- `## Architecture` — Mermaid `flowchart TB`: one node per module (labelled with its id), a `subgraph` per repo, external dependencies as separate nodes (databases as `[( )]`, everything else as `[[ ]]`), arrows for `depends_on` and external calls. With more than 25 modules, draw one diagram per repo plus a top-level diagram of repos and externals.
- `## Class diagrams` — one `### <module id>` with a Mermaid `classDiagram` per module of object-oriented code (main classes and relations only, at most 15 classes); otherwise `Not applicable — <reason>`.
- `## Libraries` — table: name | version | used by (module ids) | status | evidence.
- `## Gaps` — what couldn't be mapped and why.

## Migration note (`<Name>.md`)

```markdown
---
type: migration
system: <system>
modules: []               # in-scope module ids
tech: []
status: scoping           # scoping → researching → in-review → discovered → planning → planned
created: yyyy-mm-dd
tags:
  - type/migration
  - system/<system>
---
# <Name>

## Migration Information   (System, Status, Created)
## Brief
### Dor
### Ponto B
### Escopo
### Critério de sucesso
### Restrições
### Mudanças intencionais
## Status Log
## Decision Log
## Follow-up migrations    (migrations split off during scoping, one line each)
## Related                 ([[links]] to related notes)
```

Who may edit which part is defined in `curupira:conventions`.

### Brief fields

| Field | Required | Content |
|---|---|---|
| Dor | yes | the concrete problem, a recent example, who suffers it, how often |
| Ponto B | yes | what is true when the migration is done |
| Escopo | yes | `- Dentro: <module ids>` and `- Fora: <module id> — <reason>` lines, ids from `modules.yml` |
| Critério de sucesso | yes | verifiable criteria; always includes: in-scope behavior equivalent to the legacy one, except intentional changes, verified by equivalence tests |
| Restrições | yes | compatibility, what can't stop, deadlines; `Nenhuma` when the user confirms there are none |
| Mudanças intencionais | must be asked | behaviors that must change, excluded from equivalence; `Nenhuma` when the user confirms there are none |

### Discovery amendments

When a later decision (Decision Log) makes the approved discovery wrong, the discovery is corrected at the source:

- Agents signal it under `## Open questions`, one line per item: `Discovery amendment needed: <Brief field | R-xxx | B-xx> — <what is now true> — <Decision Log entry>`.
- The orchestrator rewrites the affected Brief field with what is now true and appends ` — emendado em [mm/dd], ver Decision Log` to the amended item; the analyst updates `scope.yml` and `research.md` through `incorporate-notes`.
- An amendment is applied without asking only when the cited entry is a user decision already in the Decision Log; when it comes from an agent's own choice, the user confirms it first, and a declined amendment is logged as a decision and not applied.
- Rule (R-xxx) and boundary (B-xx) ids are never renumbered; later artifacts reference them.
- The Status Log records `- [mm/dd]: discovery amended`.

### Status Log

`- [mm/dd]: <one line>`, newest on top, date via `date +"%m/%d"`. Prepend only — never reorder or delete entries.

### Decision Log entries

One line per decision, newest on top, date via `date +"%m/%d"`:

```
- [mm/dd] **Decision**: <what was decided> — <reason, if stated>
- [mm/dd] **Reversed**: <new decision> — replaces [mm/dd] "<previous decision>" — <reason>
- [mm/dd] **Reaffirmed**: <decision> — (already decided on [mm/dd])
```

Prepend only: a change of mind adds a new entry that references the old one — never edit or delete earlier entries.

## `scope.yml`

```yaml
migration: <Name>
in_scope: [<module id>]
out_of_scope:
  - {module: <module id>, reason: "<why>"}
touch_points:                     # links between the scope and the rest of the system
  - {from: <module id>, to: <module id>, kind: call | event | data, evidence: "<repo>:<path>:<line>"}
boundaries:                       # observable inputs/outputs — where equivalence tests compare old and new
  - {id: B-01, kind: api | file | table | event, location: "<repo>:<path>:<line> or name", description: "<what crosses it>"}
rules:
  - id: R-001
    description: "<the rule in business language>"
    source: ["<repo>:<path>:<line>"]
    status: inferred | confirmed | obsolete | intentional-change
    tests: ["<repo>:<path>:<line>"]     # tests that assert this rule
    covered: true | false
    boundaries: [B-01]
baseline:
  status: ran | not-run
  reason: ""                      # why, when not-run
  command: "<exact command>"
  commit: <sha>
  ran_at: yyyy-mm-ddThh:mm
  passed: <n>
  failed: ["<test id>"]
  flaky: ["<test id>"]
```

With several repos in scope, `baseline` stays a single object: `command` lists each command as `<repo>: <command>` separated by `; `, `commit` becomes a map `{<repo>: <sha>}`, `passed` is the sum, each `failed`/`flaky` entry is prefixed `<repo>: `, and `status` is `not-run` if any repo didn't run (`reason` names the repo and why).

## `research.md`

```markdown
---
type: research
system: <system>
migration: <Name>
modules: [<in-scope ids>]
tech: [<tech>]
tags:
  - type/research
  - system/<system>
  - module/<id>
  - tech/<x>
---
# Research: <Name>

## Objective
## Key Findings              (per in-scope module; cite code as `repo:path:line`)
## Business Rules            (table: id | rule | source | status | covered | tests — mirrors scope.yml)
## Test Coverage & Baseline  (baseline result; uncovered rules; rules whose tests fail today)
## Boundaries
## Touch Points
## Constraints & Assumptions
## Open Questions
## Related notes
## References
```

## `review.md`

Created by the critic on its first round with frontmatter `type: review`, `system: <system>`, `migration: <Name>`, tags `type/review`, `system/<system>`, and the heading `# Review: <Name>`. Each round is appended:

```markdown
## Round <n> — yyyy-mm-dd

### Critical
1. **<title>** (`<repo>:<path>:<line>`): <what is wrong> — <impact>
### High
### Medium
### Low

### Previous findings
- Round <m> #<k>: resolved | still open — <one line>

### Verdict
APPROVE | APPROVE-WITH-NITS | REQUEST-CHANGES — <one-line rationale>
```

Number findings continuously within a round across severities (Critical 1, High 2, …), so `Round <m> #<k>` is unambiguous. An empty severity reads `No issues found.` `Previous findings` appears from round 2 on.

In the critic's `plan` mode the same round format is returned to the orchestrator in chat and is not written to any file; `review.md` holds discovery reviews only.

## `plan.md`

Created by `/curupira:plan` (empty) and written by the planner.

```markdown
---
type: plan
system: <system>
migration: <Name>
strategy: in-place | incremental
tags:
  - type/plan
  - system/<system>
---
# Plan: <Name>

## Approach               strategy chosen, why, the alternative discarded and why
## Prerequisites          open assumptions/questions from research.md to resolve before or during P1
## Equivalence strategy   harness, seeded data, how to compare (sets when order is undefined), boundaries B-xx used
## Phases                 one `### P<n>: <name>` per phase: goal, concrete steps (real paths, modules, commands), rules touched
## Risks & Rollback       what can break per phase, and how to revert
## Validation             each Critério de sucesso of the Brief → the phase/test that proves it
## Open Questions
```

## `plan.yml`

```yaml
migration: <Name>
strategy: in-place | incremental
strategy_rationale: "<one line>"
test_commands:                           # how to run the equivalence suite once P1 exists
  - repo: <repo name>
    command: "<exact command, run from the repo's path>"
    requires: ["<service or env var the suite needs, e.g. DATABASE_URL to a local *_test database>"]
tests:                                   # equivalence and new-behavior tests
  - id: T-001
    kind: equivalence | new-behavior
    rules: [R-001]                       # rules the test asserts
    boundary: B-03                       # boundary it observes
    location: "<repo>:<path>"            # where the test lives (or will live)
    status: existing | to-write
phases:
  - id: P1
    name: "Equivalence tests on legacy"
    goal: "<one line>"
    modules: [<module id from in_scope>]
    rules: [R-001]                       # rules whose behavior the phase may affect
    writes_tests: [T-001]                # tests created in this phase
    verify_with: [T-001]                 # tests that must pass when the phase ends
    depends_on: []                       # phase ids
    manual: ["<exact command handed to the user>"]
    bundled_because: "<why these changes can't be separated>"   # only when the phase bundles changes (rule 8)
```

`strategy`: `in-place` updates the code itself (language, dependencies, deprecated APIs, configuration) on one branch; `incremental` replaces one part at a time behind a boundary B-xx, with old and new coexisting while each phase swaps a piece. A rewrite or translation of the legacy is out of scope for planning.

### Plan format rules

1. **P1 is always the equivalence phase:** it writes every `equivalence` test (or reuses existing ones) and runs them green **against the legacy code**; its `verify_with` contains only `equivalence` tests. P1 doesn't change production code. P1 **may** also write `new-behavior` tests, as long as they stay out of its `verify_with`; when it does, it should show they fail on the legacy for the expected reason. An existing test that fails on the legacy (`baseline.failed`) and covers an in-scope rule is not an oracle: P1 fixes or replaces it so it asserts the legacy's real behavior — unless the user marked that rule `intentional-change`, in which case it becomes or seeds that rule's `new-behavior` test.
2. Every `inferred` or `confirmed` rule in `scope.yml` has at least one test with `kind: equivalence`.
3. Every `intentional-change` rule has at least one test with `kind: new-behavior`, written before the phase that changes the behavior; it runs only on the new code.
4. `obsolete` rules appear in neither `tests` nor `phases`.
5. Every phase after P1 that changes code has `verify_with` containing the `equivalence` tests of all `rules` of that phase (except `intentional-change` rules, verified by their `new-behavior` tests).
6. `phases[].modules` contains only ids from `scope.yml` `in_scope`.
7. `depends_on` respects the module dependencies in `modules.yml`: a module isn't changed before one it depends on when that would break the tests.
8. Each phase after P1 introduces **one change** that can be verified and reverted on its own. Changes that can be made and tested separately go in separate phases. Changes that can't be separated stay together, and the phase states why in `bundled_because`. P1's tests count as one change.

## Inline notes

Users leave notes for agents as `> NOTE: <text>` lines in Markdown files and `# NOTE: <text>` comments in YAML files. The agent that owns the file incorporates them and removes the ones it addressed.

## Controlled tags

Never invent ad-hoc tags.

| Tag | Meaning |
|---|---|
| `system/<name>` | owning system — on every note |
| `type/system`, `type/architecture`, `type/migration`, `type/research`, `type/review`, `type/plan` | workflow notes |
| `type/howto`, `type/reference`, `type/explanation`, `type/tutorial` | content notes under `Notes/` and `Shared/` |
| `module/<id>` | module touched — ids from `modules.yml` |
| `tech/<x>` | technology — vocabulary from `system.yml` `tags.tech` |

Frontmatter mirrors the tags (`modules`, `tech` lists) so Dataview queries stay accurate.

## Discovery — reading prior context (bounded)

Search **only** `$CURUPIRA_VAULT/<system>/` and `$CURUPIRA_VAULT/Shared/`:

1. Map the subject to `module/*` and `tech/*` tags.
2. `grep -rl` those tags in the two folders (including `Archive/`).
3. Prefer earlier migrations of the same system: read their `scope.yml` and `research.md` and reuse rules and findings on shared modules — re-verify every reused source line against the current code, and say what you reused.
4. Read the 1–2 most relevant notes in `Notes/` or `Shared/`.
5. Follow backlinks: `grep -rlF "[[<Note Name>]]"`.

## Writeback — growing the graph

- Set `type`, `system`, `modules`, `tech` frontmatter and the matching tags.
- Add `[[links]]` under `## Related` (migration note) or `## Related notes` (research) to directly related notes.
- Link existing notes opportunistically; never bulk-edit or migrate other notes.

---
description: Plan a discovered curupira migration — the planner drafts plan.md and plan.yml around equivalence tests, the critic reviews it, and you refine it until approved.
argument-hint: "<Migration Name>"
allowed-tools: Bash(ls:*), Bash(date:*), Bash(git -C:*)
model: sonnet
---

# Plan

Orchestrate the planning of a migration. Migration: **$ARGUMENTS**

You are the orchestrator. Run the phases in order — they are **sequential**. You own the migration note (frontmatter, Migration Information, Status Log, Decision Log); you never edit the Brief (except under *Discovery amendments* below), `plan.md`, `plan.yml`, `scope.yml`, `research.md`, `review.md`, or the system's repos.

**First, load the `curupira:conventions` and `curupira:knowledge-base` skills.** Log decisions per *Decision logging* in `curupira:conventions` throughout.

Whenever this command says "set status `<s>`": update the frontmatter `status:` and **Status** under Migration Information, and prepend `- [mm/dd]: <event>` to `## Status Log` (date via `date +"%m/%d"`).

Whenever an agent's `## Open questions` contains `Discovery amendment needed: …` lines, apply them as described in *Discovery amendments* below before continuing.

## Resume

Resolve the migration with the *Existing migration* rule in `curupira:conventions` (its `system:` is authoritative); if `$ARGUMENTS` is empty, ask which migration. Read its `status`, say where you're starting, and jump:
- `discovered` → Phase 0
- `planning` → Phase 3 if `## Status Log` contains `plan reviewed`; otherwise Phase 2 if `plan.yml` has `phases`; otherwise Phase 1
- `planned` → show the final summary (Phase 3, last step) and stop
- anything else → stop: the discovery isn't finished — run `/curupira:discover <Name>` first.

On any resume past Phase 0, still run Phase 0 steps 1 and 3 (read the files; stale-map check) before jumping.

## Phase 0 — Preparation

1. Read `System.md`, `system.yml`, `modules.yml`, the migration note, `scope.yml`, and `research.md`.
2. If `scope.yml` has no `rules`, stop: without rules there is nothing to prove.
3. **Stale map:** for each repo, compare `git -C <path> rev-parse HEAD` with `modules.yml` `mapped_at.commits`. If any differs, show `git -C <path> diff --stat <mapped sha> HEAD` and offer to remap now (spawn **`curupira:cartographer`**, mode `map`, then the correction loop of `/curupira:new-system` step 7) or continue with the current map (log the decision).
4. If `plan.md` or `plan.yml` is missing in the migration folder, create it empty.

## Phase 1 — Draft

1. Spawn **`curupira:planner`** with the **system name**, the **migration folder path**, and mode **`draft`**. Wait for its summary.
2. **Out of scope:** if its `## Open questions` contains `Out of scope: <reason>`, show the reason and ask how to proceed — for example, start a new, narrower migration with `/curupira:discover <system> "<what to modernize>"`, or plan anyway with a narrower goal (spawn **`curupira:planner`** again in mode `draft`, passing that goal as **user notes from chat**). Log the decision. If the user decides not to plan, the status stays `discovered`; stop.
3. Otherwise relay the summary (strategy, phases, tests, rules covered, prerequisites), set status `planning` (event: `plan drafted`), and announce and write its `## Decisions` to the Decision Log — including the chosen strategy.

## Phase 2 — Independent review

1. Spawn **`curupira:critic`** with the **system name**, the **migration folder path**, and mode **`plan`**. Relay the verdict and the findings by severity in the chat.
2. If the verdict is `REQUEST-CHANGES`: spawn **`curupira:planner`** with mode **`fix-review`** and the critic's findings, stating they are from **round 1**; relay its per-finding outcomes; write its `## Decisions` to the Decision Log. Then spawn **`curupira:critic`** in mode `plan` once more, passing the first round's findings as **previous plan findings**. Continue whatever the second verdict is — no more automatic rounds.
3. Prepend `- [mm/dd]: plan reviewed` to `## Status Log` (an event only, not a status change), then go to Phase 3.

## Phase 3 — Your review

1. Present: the strategy and its rationale, the phases (id, name, rules), coverage (rules with and without a test, by kind), the prerequisites, and the critic's unresolved findings.
2. Invite the user to open `plan.md` and `plan.yml`: edit directly, or leave `> NOTE:` / `# NOTE:` notes. They can also answer in chat.
3. Spawn **`curupira:planner`** with mode **`incorporate-notes`**, passing anything the user said in chat as **user notes from chat**. Relay its summary and write its `## Decisions` to the Decision Log (strategy changed, phase cut, reordered, merged).
4. Repeat 1–3 until the user **explicitly** approves the plan.
5. **Approval gate:** if `> NOTE:` or `# NOTE:` notes remain in `plan.md` or `plan.yml`, run step 3 first. Then apply any pending discovery amendments (see *Discovery amendments*). Then check `plan.yml` against *Plan format rules* 1, 2, 3, and 6 in `curupira:knowledge-base`, and its `test_commands`: `P1`'s `verify_with` is non-empty and contains only `equivalence` tests, each either written by P1 (`writes_tests`) or with `status: existing`; every `inferred`/`confirmed` rule in `scope.yml` has an `equivalence` test; every `intentional-change` rule has a `new-behavior` test; no phase lists a module outside `in_scope`; `test_commands` has a command for every repo with in-scope modules. List any failure and ask whether to accept the plan as it is; accepting is logged as a decision. If applying amendments at this gate changed `plan.md` or `plan.yml`, show the changes and ask for approval again before continuing. Then set status `planned` (event: `plan approved`), log the approval, and show the final summary: strategy, phases, tests by kind, prerequisites, and the files in the migration folder. Execution (Pipeline 3) isn't available yet — say so.

## Discovery amendments

When a decision makes the approved discovery wrong, correct it at the source (*Discovery amendments* in `curupira:knowledge-base`). For each `Discovery amendment needed: <item> — <what is now true> — <Decision Log entry>` line returned by an agent:

1. Announce it in one line. Write the returning agent's `## Decisions` to the Decision Log **before** applying its amendments, so the cited entry exists. If the cited entry is a **user decision already in the Decision Log**, apply it without asking. If it comes from an agent's own choice (the current round's `## Decisions`), show the amendment and ask the user to confirm before touching the Brief; a declined amendment is logged as a decision and not applied.
2. **Brief item:** rewrite that Brief field with what is now true and append ` — emendado em [mm/dd], ver Decision Log` to the amended item. This is the only edit this command makes to the Brief.
3. **Items touching Escopo, Mudanças intencionais, an R-xxx, or a B-xx:** collect them and spawn **`curupira:analyst`** once with mode **`incorporate-notes`**, passing the amendments as **user notes from chat** and telling it to keep every R-xxx and B-xx id. Relay its summary and write its `## Decisions` to the Decision Log (rule status changes included).
4. Prepend one `- [mm/dd]: discovery amended` (date via `date +"%m/%d"`) to `## Status Log` per batch of applied amendments, not per item.
5. If an applied amendment could affect the plan — any Brief field, or any R-xxx or B-xx it references — spawn **`curupira:planner`** with mode **`incorporate-notes`**, passing the amendments as user notes, so `plan.md` and `plan.yml` match. Relay its summary and write its `## Decisions` to the Decision Log. Amendment lines returned by this planner run are not applied again in this pass; list them to the user instead.

Apply each item at most once per session: skip an item whose Brief text already carries ` — emendado em` for the same Decision Log entry, and skip duplicates reported by both planner and critic.

## Rules

- Sequential: preparation → draft → critic → your review.
- Only the migration note's frontmatter, Migration Information, Status Log, and Decision Log are yours to edit, plus Brief items under *Discovery amendments*.
- The repos are read-only (*Read-only repositories* in `curupira:conventions`).
- Announce each phase transition clearly.

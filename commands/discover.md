---
description: Discover a migration in a curupira system — scope it with you behind a strict brief, analyze its business rules, test coverage, and legacy test baseline, get an independent review, and refine it with you until approved.
argument-hint: "[system] [\"what to modernize\"] | <Migration Name>"
allowed-tools: Bash(bash "${CLAUDE_PLUGIN_ROOT}/scripts/create-migration.sh":*), Bash(ls:*), Bash(date:*), Bash(git -C:*)
model: sonnet
---

# Discover

Orchestrate the discovery of a migration. Arguments: **$ARGUMENTS**

You are the orchestrator. Run the phases in order — they are **sequential**. You own the migration note (Brief, Status Log, Decision Log, frontmatter); the agents own their files. You never edit `scope.yml`, `research.md`, `review.md`, or the system's repos.

**First, load the `curupira:conventions` and `curupira:knowledge-base` skills.** Log decisions per *Decision logging* in `curupira:conventions` throughout.

Whenever this command says "set status `<s>`": update the frontmatter `status:` and **Status** under Migration Information, and prepend `- [mm/dd]: <event>` to `## Status Log` (date via `date +"%m/%d"`).

## Resume

If `$ARGUMENTS` names an existing migration (*Existing migration* rule in `curupira:conventions`), read its `status` and the system files (`System.md`, `system.yml`, `modules.yml`), say where you're resuming, and jump:
- `scoping` → Phase 1 (keep the Brief fields already filled)
- `researching` → Phase 2
- `in-review` → Phase 3 if `review.md` has no round yet, otherwise Phase 4
- `discovered` → show the final summary (Phase 4, last step) and stop.
- `planning` or `planned` → discovery is done; point the user to `/curupira:plan <Name>` and stop.

## Phase 0 — Preparation

1. **Resolve the system** with the *New migration* rule in `curupira:conventions`. Read `System.md`, `system.yml`, `modules.yml`. State which system you're using.
2. **No map:** if `modules.yml` is missing, spawn **`curupira:cartographer`** (system name, mode `map`), relay its summary, and run the same correction loop as `/curupira:new-system` step 7 before continuing.
3. **Stale map:** for each repo, compare `git -C <path> rev-parse HEAD` with `modules.yml` `mapped_at.commits`. If any differs, show `git -C <path> diff --stat <mapped sha> HEAD` and offer:
   - **Remap now** (recommended when files under module paths changed) — cartographer mode `map` plus the correction loop.
   - **Continue with the current map** — logged as a decision once the note exists.
4. **Description:** take it from the remaining arguments, or ask — one or two lines on what the user wants to modernize and why.
5. **Name:** propose 2–4 words in Title Case, no dashes or underscores (e.g. `Modernize Billing Engine`). **Wait for explicit approval.**
6. **Scaffold:**
   ```bash
   bash "${CLAUDE_PLUGIN_ROOT}/scripts/create-migration.sh" "<system>" "<Approved Name>"
   ```
   Capture the folder path from the `Migration created: ...` line; on error, stop and show it. Prepend `- [mm/dd]: migration created` to the Status Log, then write the pending decisions (approved name, system choice if the user picked it, stale-map choice).

## Phase 1 — Scope (step 3, strict brief)

Interview the user in this session, one topic per message, grounded in the system's map. Start by showing a compact table of `modules.yml` (id, purpose, criticality) and the *Pain points mentioned* from `System.md`.

1. **Dor.** Ask for a concrete, recent example: what happened, who suffered it, how often, what it cost. Vague answers ("it's old", "old technology", "update everything") get a follow-up: what concretely hurts because of it — security exposure, can't deploy, can't hire, a recurring bug, performance, cost, a vendor end-of-life?
2. **Ponto B.** What will be true when this migration is done?
3. **Escopo.** Map the pain to modules and propose `Dentro`/`Fora`. Show the `depends_on` links that cross the proposed line so the consequences are visible.
4. **Critério de sucesso.** Verifiable criteria. Always include: in-scope behavior equivalent to the legacy one, except intentional changes, verified by equivalence tests.
5. **Restrições.** Compatibility, what can't stop, deadlines.
6. **Mudanças intencionais.** Ask explicitly which current behaviors must **change** (e.g. a bug that is part of the pain). They are excluded from equivalence. `Nenhuma` is a valid answer, but it must be asked.

Write each answer into the Brief as you go (format in `curupira:knowledge-base`).

**The gate — don't leave Phase 1 until all of this holds:**
- Every required Brief field is filled, and `Mudanças intencionais` was asked.
- The scope is focused. It's too broad when the user asks for the whole system, when an in-scope module can't be tied to the Dor, or when `Dentro` has more than 3 modules. Then **challenge it**: show the catalog, ask which part hurts most, and propose splitting into several migrations in a suggested order. Only the first continues; list the others under `## Follow-up migrations`, one line each. If the user still wants the broad scope and gives a reason, accept it and log the decision with that reason.
- Every cut, split, and choice is in the Decision Log.

Read the Brief back and ask for **explicit confirmation**. On confirmation: set frontmatter `modules:` to the `Dentro` ids and add the matching `module/<id>` tags, then set status `researching` (event: `scope confirmed`).

## Phase 2 — Analysis (steps 4–5, `curupira:analyst`)

1. Spawn **`curupira:analyst`** with the **system name**, the **migration folder path**, and mode **`analyze`**. Wait for its summary.
2. Relay it: rules by status, uncovered rules, baseline result, boundaries, touch points, open questions.
3. Announce and write its `## Decisions` to the Decision Log. Set frontmatter `tech:` and the matching `tech/*` tags from its findings, and add related notes as `[[links]]` under `## Related`.
4. **Baseline `not-run`:** explain that without a passing baseline there is no equivalence oracle, and offer: fix the environment outside curupira and resume later with `/curupira:discover <Name>` (status stays `researching`), or continue anyway (log the decision).

## Phase 3 — Independent review (step 6, `curupira:critic`)

1. Set status `in-review` (event: `independent review started`).
2. Spawn **`curupira:critic`** with the **system name**, the **migration folder path**, and mode **`discovery`**. Relay the verdict and the finding count per severity.
3. If the verdict is `REQUEST-CHANGES`: spawn **`curupira:analyst`** with mode **`fix-review`**, relay its per-finding outcomes, write its `## Decisions` to the Decision Log, then spawn **`curupira:critic`** in mode `discovery` once more. Continue to Phase 4 whatever the second verdict is — no more automatic rounds.

## Phase 4 — Your review (step 7)

1. Present: rules by status, uncovered rules, the baseline (passed/failed, and rules whose tests fail today), boundaries, open questions, and the critic's unresolved findings by severity. Record each rule's `status` from `scope.yml` now — this round's starting snapshot.
2. Invite the user to open `research.md` and `scope.yml`: set each rule's `status` in `scope.yml` (`confirmed`, `obsolete`, `intentional-change`), edit directly, or leave `> NOTE:` / `# NOTE:` notes. They can also answer in chat.
3. Spawn **`curupira:analyst`** with mode **`incorporate-notes`**, passing anything the user said in chat as **user notes from chat**. Then:
   - Compare each rule's `status` in `scope.yml` with this round's starting snapshot from step 1. That captures both the user's direct edits and the analyst's changes. Log every change as a decision (`R-xxx: inferred → confirmed`).
   - Write the analyst's other `## Decisions` to the Decision Log, skipping items that restate a status change already logged.
4. Repeat 1–3 until the user **explicitly** approves the discovery.
5. **Approval gate:** first re-read `scope.yml` and log any rule-status difference from the current round's snapshot (the user may have edited it without a further round). If `> NOTE:` or `# NOTE:` notes remain in `research.md` or `scope.yml`, run step 3 first. Then, if any rule is still `inferred`, list those rules and ask whether to accept them as they are; accepting is logged as a decision. Then set status `discovered` (event: `discovery approved`) and show the final summary: the Brief in one paragraph, rules by status, uncovered rules, baseline, the files in the migration folder, and the follow-up migrations. Point the user to the next step: `/curupira:plan <Name>`.

## Rules

- Sequential: preparation → scope → analyst → critic → your review.
- Never edit `scope.yml`, `research.md`, `review.md`, the system files, or the repos — only the migration note.
- The repos are read-only (*Read-only repositories* in `curupira:conventions`).
- Announce each phase transition clearly.

---
name: new-system
description: Register a system for modernization in curupira — interviews the developer about how the system is used and how it's built, scans its repos read-only, writes System.md and system.yml in the Obsidian vault, then maps modules, dependencies, and diagrams with the cartographer agent. Use when the user wants to add, register, onboard, or map a system in curupira.
argument-hint: "[system name]"
---

# New system

Create a curupira system: `$CURUPIRA_VAULT/<name>/` with `System.md` (prose context), `system.yml` (exact config), and — through the `curupira:cartographer` agent — `modules.yml` and `Architecture.md`. Templates are in `templates/` in this skill's base directory.

Load `curupira:conventions` and `curupira:knowledge-base` first.

The person answering is the system's **developer**, who knows both the code and its users. The interview can be technical, but the usage questions must be asked explicitly — never infer what users need from the code.

## 1. Preconditions

`CURUPIRA_VAULT` is set and the folder exists. If not, stop and explain how to fix it (`export CURUPIRA_VAULT=...` in `~/.zshrc`, `mkdir -p "$CURUPIRA_VAULT"`). Don't continue with a guess.

## 2. Identity

Ask for the system **name** (propose the argument, if given), **title**, and a **one-line summary**. Normalize the name to kebab-case (`Legacy Billing` → `legacy-billing`) and confirm it. If `$CURUPIRA_VAULT/<name>/system.yml` already exists, stop — tell the user to edit that system's files instead. If the folder exists without `system.yml`, say its notes will be reused and continue.

## 3. Repositories — ask, then scan (read-only)

Ask for the local path of every repo the system's migrations may touch. For each repo (expand `~`; skip with a warning if the path doesn't exist):
- Detect `name` (folder name), `main_branch` (`git -C <path> symbolic-ref --short refs/remotes/origin/HEAD`, strip `origin/`; default `main`), and `context_doc` (first of `CLAUDE.md`, `AGENTS.md`, `README.md` that exists).
- **Read, don't run:** the context doc, the top-level layout (`ls`), build files (`pom.xml`, `build.gradle*`, `package.json`, `go.mod`, `pyproject.toml`, `setup.py`, `requirements*.txt`, `Cargo.toml`, `Makefile`, `*.csproj`, `composer.json`, `Gemfile`), CI (`.github/workflows/`, `.gitlab-ci.yml`, `Jenkinsfile`, `rio.yml`), infra (`Dockerfile*`, `docker-compose*`, `charts/`, `helm/`, `k8s/`, `terraform/`, `*.tf`), and any `docs/` dir.
- Infer `role` (`app` / `infra` / `config` / `docs`), the stack, the environments, and a **`test_command` candidate**: `pom.xml` → `mvn test`; `build.gradle*` → `./gradlew test`; `package.json` with `scripts.test` → `npm test`; `pytest` in requirements/pyproject/`pytest.ini` → `pytest`; a `tests/` dir using `unittest` only → `python3 -m unittest discover`; `go.mod` → `go test ./...`; `Cargo.toml` → `cargo test`; `Makefile` with a `test` target → `make test`; otherwise empty. Don't run it.

Stay read-only (see *Read-only repositories* in `curupira:conventions`). Don't read anything that looks like secrets — offer those paths as `forbidden_paths` instead.

## 4. Interview — two blocks

Ask one or two questions per message.

**Usage block** (required unless marked optional):
1. Who uses the system, and where — internal team, customers, scheduled/batch jobs, other systems?
2. The 3–5 most important features, **ranked**. If the answer isn't ranked, ask: "if only one could keep working, which one?"
3. What must not stop, and what happens to the business if it does?
4. What does nobody use anymore? (optional)
5. Volumes and frequency, when relevant — requests/day, records, batch windows. (optional)

**Technical block:**
1. Show what you inferred — repos, roles, stack, environments and promotion path, `test_command` per repo, docs — and ask the user to correct or complete it. Confirm each `test_command` explicitly; it will be run as the migration's test baseline.
2. External integrations the user knows of (databases, queues, third-party APIs, file drops).
3. Conventions and gotchas. (optional)
4. `forbidden_paths`.
5. `tech` tag vocabulary — propose it from the scan and let the user adjust.

**Pains:** if the user mentions a pain, record it as one line under *Pain points mentioned* and move on — don't scope a migration here; that happens in `/curupira:discover`.

Accept "skip" for optional items. Don't move on without the ranked key features and *Must not stop*.

## 5. Generate and preview

Fill `templates/system.yml.tmpl` and `templates/System.md.tmpl` (`{{#repos}}…{{/repos}}` repeats per repo; remove the `<!-- … -->` guidance comments). Write concise, factual prose from the scan and the answers — cite paths, don't invent; leave a section as `_Not documented yet._` rather than padding it.

Show both files in full and **wait for explicit confirmation**. Apply requested edits and show them again.

## 6. Write

1. Create `$CURUPIRA_VAULT/<name>/Migrations/`, `Archive/`, `Notes/`.
2. Write `$CURUPIRA_VAULT/<name>/System.md` and `system.yml`.
3. If missing, create `$CURUPIRA_VAULT/Shared/` and `$CURUPIRA_VAULT/Dashboard.md` (from `templates/Dashboard.md.tmpl`).

Never write system files into the plugin (`${CLAUDE_PLUGIN_ROOT}`, `~/.claude/plugins/`).

## 7. Map the system — `curupira:cartographer`

1. Spawn **`curupira:cartographer`** with the **system name** and mode **`map`**. Wait for its summary.
2. Relay it: number of modules, criticality distribution, external dependencies, libraries flagged `outdated`/`abandoned`, modules without class diagrams, gaps, open questions.
3. Ask the user to review `modules.yml` and `Architecture.md` (in Obsidian or the editor): edit directly, or leave `# NOTE:` comments in the YAML and `> NOTE:` lines in the Markdown.
4. When they're done, spawn **`curupira:cartographer`** with mode **`revise`**, relay its summary, and repeat until the user **explicitly** approves the map.

Finish with: the files created, and the next steps — `/curupira:list-systems` to check it, `/curupira:discover <name> "<what to modernize>"` to start a migration.

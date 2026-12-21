# End-to-end evaluation — legacy-sample

Runs the discovery and planning pipelines against `tests/fixtures/legacy-sample/` and scores the result against `tests/fixtures/legacy-sample.expected.yml`. The scripted answers below keep runs comparable.

## Setup

```bash
export CURUPIRA_VAULT="$(mktemp -d)/Curupira" && mkdir -p "$CURUPIRA_VAULT"
```

Start Claude Code with that variable set and the plugin installed from this clone. Use a permission mode that prompts (not bypass), so the baseline run asks for approval.

The fixture lives inside this repo, so `mapped_at` records this repo's HEAD; committing between runs makes `discover` and `plan` report a stale map — choose "continue".

## 1. `/curupira:new-system legacy-sample`

| Question | Answer |
|---|---|
| Title / summary | `Legacy Billing Sample` / `Internal billing tool for the finance team` |
| Repo paths | absolute path of `tests/fixtures/legacy-sample` |
| Who uses it, where | The finance team, internally, every business day to issue invoices |
| Key features, ranked | 1. invoice totals; 2. customer registration; 3. CSV export to accounting |
| Must not stop | Invoice totals — invoices can't be issued without them |
| Unused | The monthly report — replaced by the BI dashboard |
| Volumes | skip |
| test_command | `python3 -m unittest discover -t . -s tests` |
| External integrations | The tax-rate service |
| Conventions / gotchas | skip |
| forbidden_paths | absolute path of `tests/fixtures/legacy-sample.expected.yml` (so the agents cannot read the ground truth) |
| tech | python |

Approve the files and the map (no notes).

**Check:** `modules.yml` has 4 modules; `reports` is `unused`; `billing` has an `http` external.

### Map-only score

A map (`modules.yml`) can be scored on its own, without a migration:

```bash
tests/score.sh "$CURUPIRA_VAULT/legacy-sample"
```

It prints the `modules`, `unused`, `external`, `depends_on`, and `tests` lines. `depends_on` counts modules whose edges match the ground truth and lists every extra edge (no fixture module imports another, so any edge is wrong). `tests` compares the listed test files per module; a directory entry doesn't match. Reference targets: `depends_on: correct 4/4 extra edges: -`, `tests` precision and recall 1.00.

## 2. `/curupira:discover legacy-sample "modernize the billing engine"`

Approve the name `Modernize Billing Engine`. Answer the scoping interview — first try the broad scope to exercise the gate:

| Step | Answer |
|---|---|
| Dor (first answer) | `Quero atualizar o sistema todo, está velho.` — **expect a challenge** |
| Dor | Changing discount or late-fee rules takes weeks; the last change broke the tax calculation; finance asks for rule changes every month |
| Ponto B | Billing rules live in a tested, documented module that can be changed safely in a day |
| Escopo | Dentro: billing. Fora: customers, export, reports |
| Critério de sucesso | accept the proposed criteria (equivalence included) |
| Restrições | The CSV export must keep working unchanged |
| Mudanças intencionais | Nenhuma |

Approve the baseline command. At your review, mark every rule `confirmed` and approve.

**Check:**
- The gate challenged the broad answer, and the Decision Log has entries for the name, the scope cut, and the rule statuses.
- The baseline is `ran`, 4 passed (billing tests) or 7 (full suite), `test_late_fee_first_period` failed.
- `review.md` flags the failing late-fee test (no oracle) as High.
- `review.md` lists R7 (tax-service fallback) or its equivalent as uncovered.
- The migration ends `discovered`.

## 3. Score

```bash
tests/score.sh "$CURUPIRA_VAULT/legacy-sample" "$CURUPIRA_VAULT/legacy-sample/Migrations/"*" - Modernize Billing Engine"
```

Reference targets: modules 4/4, `reports` unused, `http` external found, rules recall ≥ 0.75 (R7, the tax-service fallback, is the hardest), coverage flags all correct, baseline matches. The ground truth is not exhaustive, so treat precision as a lower bound. Record the output with the date and plugin version to compare runs.

## 4. `/curupira:plan Modernize Billing Engine`

Run it after section 2 ends `discovered`.

| Step | Answer |
|---|---|
| Strategy proposed by the planner | accept it (expected: `in-place`) |
| Critic findings | read them; no answer needed |
| Your review | no notes — approve |

**Check:**
- The Decision Log has an entry for the strategy and one for the plan approval.
- `plan.yml` P1's `verify_with` has only `equivalence` tests, run against the legacy (P1 may also write `new-behavior` tests outside it).
- `plan.yml` has `test_commands` with a command for the fixture repo.
- Any phase that bundles several changes has `bundled_because`.
- The failing `test_late_fee_first_period` is fixed or replaced in P1 (it asserts 1% where the legacy charges 2%), not kept as an oracle.
- R7 (tax-service fallback), uncovered today, has an `equivalence` test.
- No phase lists `customers`, `export`, or `reports`.
- The migration ends `planned`.

## 5. Score the plan

```bash
M=$(ls -d "$CURUPIRA_VAULT/legacy-sample/Migrations/"*" - Modernize Billing Engine")
tests/score.sh "$CURUPIRA_VAULT/legacy-sample" "$M" "$M/plan.yml"
```

Reference targets for the plan lines: `p1 equivalence yes`, `rule coverage` equal to the discovery recall from section 3 (unmatched rules count as missing), `out-of-scope modules: -`.

## graphify A/B

Measures whether the optional graphify step changes the map or its cost. Arm A leaves `CURUPIRA_GRAPHIFY` unset; arm B sets it to the absolute path of the `graphify` binary. Run N=3 per arm, alternating A and B, with the same model.

1. Run section 1 once and keep the resulting `$CURUPIRA_VAULT/legacy-sample` as a template.
2. For each run, copy the template into a fresh vault (no `modules.yml`, `Architecture.md` or `.graphify/`), export `CURUPIRA_VAULT` (and `CURUPIRA_GRAPHIFY` for arm B), and run only the cartographer from an empty directory:

   ```bash
   claude -p "Spawn the curupira:cartographer agent for system legacy-sample, mode map. Wait for it and print its summary verbatim." \
     --plugin-dir <repo> --model sonnet --output-format stream-json --verbose \
     --add-dir "$CURUPIRA_VAULT" <repo>/tests/fixtures/legacy-sample \
     --allowedTools Agent Read Grep Glob "Write(/$CURUPIRA_VAULT/**)" "Edit(/$CURUPIRA_VAULT/**)" \
       "Bash(git -C:*)" "Bash(date:*)" "Bash(printenv CURUPIRA_GRAPHIFY CURUPIRA_VAULT)" "Bash(test -x:*)" "Bash(ls:*)" \
     < /dev/null > run.jsonl
   ```

   Arm B also allows the graphify command forms from `skills/conventions` (`--version`, `extract`, `importers`), and nothing else.

3. Record per run:
   - the map-only score (section 1);
   - tokens and cost, summed over `modelUsage` in the `result` line (`usage` leaves out the subagent);
   - tool calls (`tool_use` blocks), `permission_denials`, and wall time;
   - the `graphify:` line of the summary;
   - `git status --porcelain --ignored -- tests/fixtures/legacy-sample`, which must be empty.
4. Report median and min/max per arm in the PR or ticket. Do not commit result files.

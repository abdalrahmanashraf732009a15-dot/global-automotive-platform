# Acceptance gate and remaining schema items — 2026-12-31

Branch `feat/vision-approved-design-parts`, first written at `fb38710`
and refreshed at `19e343e` after migrations `0063`–`0065` landed. No merge, no publish, no push, no money, no secret. This
file is the record the reviewer accepts against; it does not claim a green
CI run, a production state, or a model count the repository cannot prove.

Explicitly out of scope here, by the task that produced this file: no
184-model batch, name matching stays with the reviewer («المطابقة عند
المراجع»), and the 595-model export stays a documented blocker (below).

## The acceptance gate (`scripts/ci/gate.mjs`)

Before this change the gate mapped 12 CI jobs and silently omitted three
workflows, and three local commands understated their CI job (`quality`
ran 3 of ~35 steps, `dataset` 1 of 13, `database` 2 of 16). Now:

- **15 push/pull-request jobs are mapped**: the 8 `ci.yml` jobs,
  `a11y.yml`, the 3 `3d-ci.yml` jobs, plus `data-ci.yml` (`validate`),
  `governance.yml` (prohibited-actions matrix) and
  `visual-car-title.yml` (car page screenshots), which were missing.
- **2 manual workflows are excluded by decision, in writing**
  (`MANUAL_WORKFLOWS`): `preview-migrate.yml` and
  `production-migrate.yml` are `workflow_dispatch`-only and mutate a
  shared database; they are never acceptance gates. `--list` and the
  `--certify` certificate both name the exclusion.
- **Drift is tested, not remembered**: `gate.test.mjs` parses every
  `.github/workflows/*.yml` and requires each job to be exactly one of a
  gate entry or a manual exclusion. A new workflow job fails the test
  until someone decides which it is.
- **Local commands now match their CI job step for step** for `quality`,
  `dataset` and `database` (install steps excluded; the advisory,
  network-only `pnpm audit --prod` is named as the one omission, and it is
  `continue-on-error` in CI). `web-build` also builds Storybook now, with
  a note that CI's seeded-catalogue/API/bundle steps are not reproduced.
- **Still without a local command (7)**, each with its reason in the gate:
  `compose` (docker), `a11y-pages` (every-page sweep needs a server),
  `data-ci` (throwaway postgres + live NHTSA/Wikimedia ingestion),
  `visual` (seeded servers + browser, guarded PR/manual only) and the
  three `3d-*` optimizer jobs. While any of these is unmapped the
  certificate refuses to claim equivalence with CI — that refusal is the
  acceptance rule, not a defect to paper over.
- Verified locally in this worktree (node only, no `node_modules`):
  `node --test scripts/ci/gate.test.mjs` 13/13,
  `node scripts/ci/gate.mjs --only=governance` PASS,
  `node scripts/ci/gate.mjs --only=wave-zero` PASS (36/36, including the
  schema inventory tests below). The full gate was **not** run: it needs
  installed dependencies, a local postgres 16, docker and browsers, none
  of which this worktree has. CI on the branch remains the proof for
  those jobs.

## Schema inventory

- The register (`docs/migrations-numbering.md`) now covers every file:
  baseline rows `0001`–`0012` were added (they predated the register),
  and `0022`, `0023`, `0026`, `0055` no longer read "approved" while
  their files are in the chain — they read "in use" with the filename,
  keeping their approval/production notes.
- `scripts/ci/schema-inventory.test.mjs` (wired into the `wave-zero`
  gate step and `pnpm test:wave-zero`) checks, from files only: every
  migration file has a register row; no number is reused (the `0009`
  duplicate is the one documented exception, exactly two files); a row
  naming a file names an existing one, unless it says the number is held
  elsewhere (`0043`); a file in the chain means the row says "in use";
  every missing number `0001`–`0067` (the test walks to the highest file present) is a documented
  reservation/held/dropped/released row; every migration has exactly one
  `-- Up Migration` before exactly one `-- Down Migration`. 4/4 pass.
- The whole chain applies: all 50 files (`0001`–`0065`) applied in
  filename order to PGlite (WASM Postgres with `pg_trgm`/`unaccent`, no
  seed) on 2026-12-31, giving **92 tables, 3 views, 190 foreign keys,
  1109 columns, 269 indexes, 47 non-internal triggers, 14 enum types**
  in `public`. This is a file-chain measurement only — not a real
  PostgreSQL 16 `test:db` pass and not a production reading.
- `docs/architecture/data-dictionary.md` (detail read after `0014`) and
  `docs/architecture/schema-diagram.md` (generated after `0012`) now
  carry a stale banner with the measured `0065` counts above, instead of
  presenting the old counts as the schema. Regenerating both from a real
  PostgreSQL 16 is still open (below).

## Remaining schema items, and what each one waits on

| Item                                                             | State                                                                                                                                                                                                                                                                                                                                                                                                                          | Waits on                                                                                                                                                                     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0017`, `0020`, `0021`                                           | reserved, no file, no approved work package                                                                                                                                                                                                                                                                                                                                                                                    | owner approval (D12/D18)                                                                                                                                                     |
| `0029` (WP59), `0030` (WP61), `0031` (WP46), `0039`              | held by #246 / #243 / #235 / #250                                                                                                                                                                                                                                                                                                                                                                                              | those branches; renumber on arrival if the chain has passed them                                                                                                             |
| `0032`                                                           | dropped on rebase                                                                                                                                                                                                                                                                                                                                                                                                              | nothing — number stays spent (rule 5)                                                                                                                                        |
| `0033`–`0037`                                                    | reserved: garage, favourites, notifications, preferences, variants                                                                                                                                                                                                                                                                                                                                                             | their work packages (WP66–WP69, WP82) being ordered                                                                                                                          |
| `0038`                                                           | released, unused                                                                                                                                                                                                                                                                                                                                                                                                               | nothing — number stays spent                                                                                                                                                 |
| `0043`                                                           | held elsewhere (`d9ab8a43`, not on main)                                                                                                                                                                                                                                                                                                                                                                                       | that work landing or being withdrawn                                                                                                                                         |
| `0049`                                                           | reserved, separate work, not on main                                                                                                                                                                                                                                                                                                                                                                                           | that work                                                                                                                                                                    |
| Production applied level of `0055`–`0067`                        | not proven from the repository; `production-migrate.yml` covers `0053`/`0054` only                                                                                                                                                                                                                                                                                                                                             | whoever holds production access reporting the applied level; no expanded `0064`/`0065` field and no `0067` official-check record may be imported into production before that |
| `0061` marking of 9,521 transferred fitment claims in production | mechanism proven locally, production row state not proven                                                                                                                                                                                                                                                                                                                                                                      | owner dry-run counts, per `docs/review/vision-reviewer-batch-2026-12-31.md`                                                                                                  |
| Data dictionary + schema diagram regeneration                    | stale banners added with measured counts                                                                                                                                                                                                                                                                                                                                                                                       | a real PostgreSQL 16 with the full chain applied                                                                                                                             |
| Real-PostgreSQL `test:db` / rollback / seed                      | CI `database` job only; no local server in this environment                                                                                                                                                                                                                                                                                                                                                                    | the branch CI run                                                                                                                                                            |
| 595-model export                                                 | **documented blocker**: 595 models / 3063 configurations appear in no repository file (repo files hold 139 distinct models in `cars-pass.json`, 159 in the union — `docs/data/models-filters-glb-db-2026-12-31.md`), so there is nothing in the repo to export 595 from; the deterministic-export gates (`test_export_deterministic.py`, `check_export_drift.py`, now both in the local gate) guard the committed dataset only | a count/export from the live database itself, by whoever holds it                                                                                                            |
| Model-name matching                                              | with the reviewer, by instruction                                                                                                                                                                                                                                                                                                                                                                                              | reviewer decision; nothing here matches or imports names                                                                                                                     |
| 184-model batch                                                  | excluded from this task, by instruction                                                                                                                                                                                                                                                                                                                                                                                        | a separate order                                                                                                                                                             |

## Acceptance rule

A change is accepted against this gate when: the drift and schema
inventory tests pass, every mapped local step that can run in the
environment passes, and every step that cannot run is named with its
reason — never silently skipped, and never upgraded to a claim about CI,
production, or model counts that the evidence does not carry.

## Update — schema documents regenerated, and guarded

The data-dictionary / schema-diagram row above is closed as a file-chain
item. `scripts/schema-docs.mjs` applies all 51 migration files
(`0001`–`0066`, up sections, no seed) to PGlite and regenerates both
documents from the catalogue: **93 tables (92 in `public`), 191 foreign
keys, 1097 table columns**, per-table columns/constraints/foreign
keys/indexes/triggers, enum types with their users, and erDiagram
components with cardinality read from the constraints. The stale banners
are gone; each document now names its generator and states it is a
file-chain measurement, not a production reading. `ci.yml`'s quality job
and the local gate both run `node scripts/schema-docs.mjs --check`, so a
migration landing without regeneration fails instead of going stale
again. What this does not close: the production applied level of
`0055`–`0067`, the `0061` production marking, and real-PostgreSQL-16
`test:db` — those still wait on production access and on reading the
branch CI run. The 595-model export stays a documented blocker,
model-name matching stays with the reviewer, and no 184-model batch was
attempted.

## Update — production-migrate 0055–0067 prepared, not run

The files-only half of extending `production-migrate.yml` past
`0053`/`0054` is done; nothing was dispatched and no database was
contacted. `scripts/ci/production-migrate-plan.mjs` (wired into the
`wave-zero` gate step and `pnpm test:wave-zero`, 5/5 tests) proves from
files alone that `0055`–`0067` is contiguous with exactly one file per
number, each register row says "in use" and names its file, every down
section is non-empty, and no file uses `CONCURRENTLY` or in-file
transaction control (both would break the workflow's
`--single-transaction` runner mid-run). It prints each file's sha256 —
the fingerprints a future workflow extension must pin, exactly as
`0053`/`0054` are pinned — and refuses to run while `DATABASE_URL` is
set, so it cannot sit beside a credential. Run it with
`node scripts/ci/production-migrate-plan.mjs` (`--json` for machine
reading).

Flagged production risks the operator checklist must carry, per
migration: `0061`/`0064`/`0065`/`0066` update existing rows (`0061` is
the 9,521-claim marking — its dry-run counts are still owed before any
apply); `0057`/`0058`/`0060`/`0062`/`0064` create unique indexes, which
fail on live duplicates and lock writes while building inside the
transaction; `0057`/`0061`–`0066` add check constraints, which scan the
table for validation (`0067`'s two are `NOT VALID` — see below); `0055`/`0056`/`0063` replace `search_catalog`, so
each needs the same real-search verify stage `0054` has. No migration in
the range drops a table, deletes rows, or truncates on the way up
(test-asserted); rollbacks of `0057`/`0058`/`0060`/`0062`/`0064` do drop
the tables/columns they created, so a rollback after real data lands in
them is data loss, not a free undo. The planner also flags `drops-view`
(`0064`/`0065`/`0067` rollbacks, `0065` apply) and `not-valid-constraint`
(`0067` only).

Still blocked on the same fact as before: the production applied level
of `0055`–`0067` is not proven from the repository. The sequence, once
the owner reports it, is one migration per dispatch with a verify stage
between each — never `up` with no count — and if production sits behind
`0055`, this plan does not start until that gap is closed. The workflow
file itself is unchanged: extending it is the reviewer's/owner's call,
with these fingerprints and risks as its input.

## Update — dimensions criterion for the 2000 (owner decision via reviewer)

Owner decision relayed by the reviewer on 2026-12-31: a documented
`not_published_by_source` resolution after a specific official check
completes spec filling for that field; no new model batches are created
for full-dimensions strictness; the candidate pool (1682 against a need
of 1405) is ordered officially-complete first and impossible last with a
documented resolution; nothing is invented. This side owns the site and
the schema only: `field_provenance` (0064) already requires, for
`not_published_by_source` exactly as for `value_verified`, a source, a
non-empty source URL, a retrieval date and evidence text
(`ck_field_provenance_sourced`), so an unpublished resolution cannot be
recorded without its official-check evidence, and completeness views
count it resolved while `not_recorded`/`conflict_open` block. The
internal 595 export remains required, and spec filling itself stays with
the reviewer — it is not duplicated here.

## Update — 0067 in the plan, the register, and the generated documents

Migration `0067_dimensions_resolution_official_check.sql` landed at
`a0ce952b` after the sections above were written; this update brings the
plan and this record to the same head. The production-migrate planner now
covers `0055`–`0067` (13 migrations): `0067` is contiguous in the chain,
its register row (`docs/migrations-numbering.md`) says "in use" and names
the file, its down section is non-empty, and it uses no `CONCURRENTLY` or
in-file transaction control. Its pinned fingerprint is
`sha256: ff04211deeefa318b9f069dcf09787d58a0d757ead7694924c09cfad973f8fab`
(asserted in `production-migrate-plan.test.mjs`, so an edited `0067`
cannot ride this plan unnoticed).

What `0067` does, and its production risks for the operator checklist:
it adds `official_check_kind`/`official_check_scope` to `field_provenance`,
two `NOT VALID` check constraints (a `not_published_by_source` record must
carry kind + scope; no value may ride on an unpublished resolution), and
the `car_spec_dimensions_resolution` view (documented unpublished resolves
a dimension field; `officially_complete` stays separate; undocumented
legacy rows count unresolved; legacy `width_mm` never counts). Apply
risks flagged: `check-constraint`, `not-valid-constraint` — and, unlike
`0057`/`0061`–`0066`, the `NOT VALID` form means **no validation scan**
and no row rewrite on apply; new/updated rows are enforced immediately,
while pre-`0067` rows stay unvalidated until a later `VALIDATE` (debt to
schedule, not a silent repair: legacy scope is never invented). It
updates no rows, creates no unique index, drops nothing on the way up,
and imports no model, value, or batch. Rollback risks flagged:
`drops-column`, `drops-constraint`, `drops-view` — and the down section
**refuses** while any record carries official-check evidence, so after
real records land the rollback is blocked rather than silently deleting
the only copy of what was checked; on an evidence-free database it
restores the `0066` shape exactly.

Verified from files in this worktree (no database contacted, nothing
dispatched): `node scripts/ci/production-migrate-plan.mjs` prints the
`0055`–`0067` plan with the fingerprint above;
`node --test scripts/ci/production-migrate-plan.test.mjs
scripts/ci/schema-inventory.test.mjs` 9/9 (register numbering verified
through `0067`: every file registered "in use", no number reused beyond
the documented `0009` duplicate, every gap a documented reservation);
`node scripts/schema-docs.mjs --check` passes — 52 migrations to `0067`,
93 tables, 191 foreign keys, 1099 columns, 4 views including
`car_spec_dimensions_resolution`, so the data dictionary and schema
diagram already carry `0067` (superseding the 51-file/`0066` counts in
the schema-documents update above). `packages/db/src/generated/db-types.ts`
already carries `official_check_kind`/`official_check_scope` and the
`CarSpecDimensionsResolution` view type, matching the catalogue the
schema-docs check reads; regenerating it (`pnpm db:types`) needs a real
PostgreSQL server, which this environment does not have, so byte-identical
regeneration remains proven only by the CI `database` job's drift check,
not locally. Still open, unchanged: the production applied level of
`0055`–`0067` is not proven from the repository and
`production-migrate.yml` still covers `0053`/`0054` only — extending it
with these fingerprints stays the reviewer's/owner's call, one migration
per dispatch with a verify stage between each. The 595-model export stays
a documented blocker, model-name matching and spec filling stay with the
reviewer, and no 184-model batch was attempted.

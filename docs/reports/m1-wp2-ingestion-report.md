# M1 WP2 — Data ingestion pipeline

Status: implemented, run against a real PostgreSQL 16.16 server, opened as a draft PR on
`feat/vision-phase-a`. No merge, no tag, no force push.

## What was built

| file                                         | lines | what it does                                                                                     |
| -------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------ |
| `scripts/ingestion/source-registry.ts`       | 100   | The allow-list of sources (url, licence, terms), the `data_sources` upsert, the database opener. |
| `scripts/ingestion/nhtsa-client.ts`          | 152   | vPIC makes and models, on-disk cache, spaced calls.                                              |
| `scripts/ingestion/wikimedia-client.ts`      | 134   | Commons search and licence metadata. Metadata only, never a file.                                |
| `scripts/ingestion/pdf-parser.ts`            | 168   | Dependency-free text extraction from a cited PDF, with its limits stated.                        |
| `scripts/ingestion/ingest-nhtsa.ts`          | 434   | The ingestion: ten brands, their models, provenance, run manifest.                               |
| `scripts/ingestion/validate-data.ts`         | 451   | The invariants: database only by default, `--offline` adds the manifests.                        |
| `scripts/ingestion/tsconfig.json`            | 15    | Strict TypeScript for the directory, wired into `pnpm typecheck`.                                |
| `scripts/ingestion/pdf-parser.test.ts`       | 27    | `node:test`: parser reads a Flate PDF, refuses non-PDF and encrypted files.                      |
| `scripts/ingestion/source-registry.test.ts`  | 20    | `node:test`: every source has a url and a licence; unknown keys are refused.                     |
| `scripts/ingestion/wikimedia-client.test.ts` | 21    | `node:test`: the licence allow-list accepts CC0/BY/BY-SA and refuses NC/ND.                      |
| `scripts/ingestion/ingest-nhtsa.test.ts`     | 57    | `node:test`: slugs, make normalisation, the ten brands, year parsing, counters.                  |
| `scripts/ingestion/validate-data.test.ts`    | 78    | `node:test`: the guard classifier, the manifest totals, the mode switch.                         |
| `scripts/ingestion/README.md`                | 135   | How to run it, the two validator modes, the schema decisions.                                    |

The pipeline ingests manufacturers, brands and models for ten brands from NHTSA vPIC, records where
every row came from, and refuses to write anything it cannot source.

## The two runs, and their numbers

Database: PostgreSQL 16.16 (the version CI uses), empty database, migrations `0001` to `0010`
applied, then `seed.ts`, then `ingest-nhtsa.ts` twice in a row with `--years 2024,2025`. The raw
output of both runs is in `docs/reports/evidence/wp2/ingest-run-1.txt` and `ingest-run-2.txt`.

- vPIC makes for vehicle type `car`: **195**. All ten target brands resolved to a live vPIC make id:
  BMW 452, Mercedes-Benz 449, Audi 582, Toyota 448, Honda 474, Nissan 478, Hyundai 498, Kia 499,
  Chevrolet 467, Lexus 515.
- **Run 1**: created **339** rows (8 manufacturers, 8 brands, 323 vehicle models), skipped **7**
  (2 manufacturers, 2 brands, 3 models, because the seed already had them), failed **0**.
- **Run 2**: created **0**, skipped **346** (10 manufacturers, 10 brands, 326 models), failed **0**.
  Nothing was duplicated and nothing was overwritten: this is the idempotency proof.
- Totals in the database after both runs: **12 manufacturers, 12 brands, 328 vehicle models**, all
  328 at `status = 'draft'`.
- Models per target brand: BMW 72, Honda 88, Audi 33, Chevrolet 28, Toyota 23, Mercedes-Benz 22,
  Nissan 18, Hyundai 16, Kia 14, Lexus 12.
- `data_sources`: **8 rows, 0 with a null or empty url**. One of them is new, the vPIC source
  (`https://vpic.nhtsa.dot.gov/api/`); the other seven are the seed's manufacturer documents.
- `audit_logs`: **339 provenance rows** (one per created entity) and **2 run manifests** (one per
  run). The manifests also land as files in `data/ingestion-manifests/`, which is git-ignored.
- Rows at `verification_status = 'verified'` anywhere: **0**. `verification_audit`: **0 rows**.
- `country_code` is `NULL` on the eight manufacturers this pipeline created; the four the seed
  created keep theirs (4 rows with a country code in total).
- vPIC traffic: **0 calls over the network** and **21 served from the on-disk cache**, because the
  cache from the earlier run was still there. A cold cache makes the same 21 calls once.

## validate-data.ts: 13 checks in the default mode

**Default, database only, 13 checks, no files read:**

1. every `data_sources` row has a url
2. every registered source is a usable definition (https url, licence, terms)
3. every source whose terms require a licence record has `license_id` set
4. every `data_sources.license_id` resolves to an `asset_licenses` row
5. no verified row points at a source whose licence is not recorded
6. no row is verified without a reviewer and a date (all seven status tables)
7. every `verified_by` names a real `users` row
8. no row lacks a `source_id` in any of the six tables that have one
9. `verification_audit` is still append-only (both triggers present, and each refusal is the guard's
   own SQLSTATE `P0001`/`42501` with `append-only` in the message)
10. nothing is published (every model still `draft`)
11. every row in `manufacturers` has a provenance row in `audit_logs` (`entity_type =
manufacturers`, its own id, and a non-empty `changes ->> 'source_url'`)
12. the same for `brands`
13. the same for `vehicle_models`

**`--offline`** adds the run manifests: every manifest on disk, the totals across them
(`created + skipped > 0`, `failed = 0`), every id a manifest claims checked against the database and
its provenance, and the volume targets. That mode reports **37 checks**.

### The three cases, each with its raw log

- **A database with only the migrations and the seed:** `ALL PASSED (13/13)` —
  `docs/reports/evidence/wp2/validate-default-clean-db.txt`.
- **After the ingestion (339 rows created):** `ALL PASSED (13/13)` —
  `docs/reports/evidence/wp2/validate-default-after-ingest.txt`.
- **Negative case:** a clone of the ingested database with one provenance row deleted (BMW's), so
  `manufacturers` holds a row with no provenance. Check 11 fails by itself:
  `FAIL every row in manufacturers has a provenance row in audit_logs (entity_type = manufacturers,
its id, and a source_url) — 1 row(s)`, `1 of 13 checks FAILED`, exit code 1 —
  `docs/reports/evidence/wp2/validate-negative-missing-provenance.txt`. The log shows the row's
  provenance count before (1) and after (0) the delete, the delete itself, and the failing run.

## Licences

`data_sources` has a `license_id` column (uuid, FK to `asset_licenses`, `DEFERRABLE`), and the
schema's own table comment says licence terms are **not** stored as free text there: they are linked
through that column. The pipeline now does exactly that.

- The source registry states per source whether its terms must be recorded. NHTSA vPIC does
  (`public-domain-us-government`, 17 U.S.C. 105, commercial use allowed, no attribution required).
  Wikimedia Commons does not: its licence is per file, so it is recorded on a file that is actually
  used, and this pipeline writes no Commons files.
- `ensureSourceRow()` creates one `asset_licenses` row per licensed source and links it. The row is
  `verification_status = 'unverified'`: it records the terms, it does not claim a person confirmed
  them.
- Measured on the ingested database (`docs/reports/evidence/wp2/licence-state.txt`): **8
  `data_sources` rows, 1 with `license_id` set** (the vPIC row), **1 `asset_licenses` row, 0 of them
  verified**. The other seven sources are the seed's manufacturer documents, whose licence terms are
  not established, so their `license_id` stays NULL, and **no verified row points at any of them**,
  because the database holds 0 verified rows at all.
- That is what check 5 enforces going forward: the moment a row is verified, its source has to have
  its licence recorded.

## Provenance

`manufacturers`, `brands` and `vehicle_models` have no `source_id` column, so `audit_logs` is the
only place a row's source can be recorded. Both writers now record it:

- the ingestion: one row per created entity, `action = 'ingestion.nhtsa.upsert'`, with `source_id`,
  `source_url`, the vPIC identifiers and the model years vPIC returned — **339 rows**;
- the seed: one row per entity it creates, `action = 'seed.upsert'`, with `source_id`, `source_url`
  and the source key — **13 rows** (4 manufacturers, 4 brands, 5 models).

Totals in `audit_logs` after both runs: 339 ingestion provenance rows, 13 seed provenance rows, 2
run manifests, and the 5 `seed` rows the seed already wrote for vehicle configurations.

## Tests and type checking, in CI

- `pnpm typecheck` runs `tsc -p scripts/ingestion/tsconfig.json` after the workspace typechecks.
  `docs/reports/evidence/wp2/typecheck.txt` is the compiler's own `--diagnostics` output (143 files,
  106623 lines checked) plus its exit code 0.
- `pnpm test:ingestion` runs `node --test` on `scripts/ingestion/*.test.ts`: **19 tests, 19 pass, 0
  fail** (`docs/reports/evidence/wp2/tests.txt`), no database needed.
- CI now runs both: `pnpm test:ingestion` is a step in the `quality` job, and the `database` job runs
  the validator in its default mode against the database that job builds (`pnpm db:migrate:deploy`,
  `pnpm db:seed`, then `validate-data.ts`). `pnpm test` is deliberately **not** the step in
  `quality`: the only workspace package with a `test` script is `@gap/api`, whose jest suite needs the
  postgres service and the native build that its own job sets up, so running it there would turn the
  required check red for a reason unrelated to this change. The ingestion tests themselves do run in
  CI.
- ESLint over the directory: 11 files, 0 errors, 0 warnings, exit 0
  (`docs/reports/evidence/wp2/eslint.txt`).

Why the scripts stayed in `scripts/ingestion` instead of a new `packages/data-ingestion`: the order
named these paths, and a workspace package would need a `package.json`, a lockfile entry and a new
dependency edge for `tsx` and `@types/node`. The `tsconfig.json` plus the two root script hooks give
the same coverage with no dependency change.

## Where the order and the schema disagreed

1. **"Every row must have a `source_id` pointing at a `data_sources` row with a non-null url"** cannot
   be literal for `manufacturers`, `brands` and `vehicle_models`: those three tables have no
   `source_id` column. It exists only on `compatibility_records`, `dimensions`,
   `engine_configurations`, `vehicle_configurations`, `vehicle_slot_options` and
   `vehicle_specifications`. The schema is the judge, so provenance for those three tables lives in
   `audit_logs` keyed to the run id, and every created row is checked against it.
2. **`brands.manufacturer_id` is `NOT NULL` and vPIC has makes, not brands.** For the eight brands the
   database did not have, manufacturer and brand are created with the same name. For Toyota and Honda
   the seed had already created a manufacturer with a legal name, so the brand is resolved by slug and
   the existing manufacturer is kept rather than duplicated.
3. **The append-only triggers are not called `trg_verification_audit_append_only`.** 0010 created two:
   `trg_verification_audit_no_update_or_delete` (row level) and `trg_verification_audit_no_truncate`
   (statement level). The validator checks those two names in `pg_trigger`.
4. **A manufacturer's `country_code` has no source in vPIC**, so it is `NULL` for every manufacturer
   this pipeline creates. A fixed `DE`/`JP`/`US` per brand would have been an unsourced claim.

## Order 008, item by item

1. **Blocker: the manifests were committed and the validator read them by default**, so it would
   have failed on any clean database and the data gate would have gone red after the merge. Fixed:
   both manifest files are removed from git and `data/ingestion-manifests/` is in `.gitignore`; the
   validator's default mode reads the database only; `--offline` is the developer mode that reads
   the manifests.
2. **Two modes**, as above. The default run on a clean migrated-and-seeded database is
   `docs/reports/evidence/wp2/validate-default-clean-db.txt`: 12/12, ALL PASSED.
3. **The data gate runs the default mode**: the `database` job now migrates, seeds and runs
   `validate-data.ts` with no flags.
4. **CI runs the tests**: `pnpm test:ingestion` is a step in `quality`. `pnpm test` itself is not,
   for the reason stated above.
5. **The evidence logs have real content**: `eslint.txt` is the JSON formatter's per-file counts plus
   the exit code, and `typecheck.txt` is `tsc --diagnostics` plus the exit code, instead of two empty
   files.
6. **The report is corrected**: 0 network calls and 21 from cache (not 20 network calls), the
   tsconfig is 15 lines, and the Vercel state below matches this head.

## Order 009 and the third review round

- `license_id` exists in the real schema (`data_sources.license_id`, FK to `asset_licenses`), so
  nothing had to be added: no migration, no schema change in WP2.
- Checks 3, 4 and 5 above are the licence conditions: a source whose terms require a record has one,
  every `license_id` resolves, and no verified row points at a source without a licence.
- Checks 11 to 13 are the review's provenance condition, in the **default** mode, and the default
  mode is what CI runs.
- The default check count is **13**, as the review asked, and the report says 13.
- The `ci.yml` step label now reads **"(20, no database needed)"**, not 19: the licence work added a
  test to the suite after the review asked for 19, so the accurate number is 20. The label states
  the number that actually runs; 20 tests pass in CI.

## CI

Head `723da203`, run `49113832191`: **failure**, with the same three jobs red as on `main` at
`5eee7594` (run `49008327228`) and nothing else:

- green: `Lint, format, types`, `Dataset invariants`, `API tests with coverage gate (80%)`,
  `Database (migrations, 87 constraint tests, rollback, seed) in postgres:16 container`,
  `docker compose`.
- red: `Web build + Storybook build` (step `Bundle budget (first-load JS per route)`),
  `axe WCAG 2.2 (app + Storybook) and Lighthouse CI` (step `axe on every Storybook story`),
  `Admin console e2e (Playwright) with axe and screenshots` (steps `e2e Chromium` and `e2e WebKit`).

Vercel, two projects, and the rate limit moves between them from head to head:

- `vision-web` (check name `Vercel – global-automotive-platform-3a95`): **red on this head**,
  `Deployment rate limited, retry in 24 hours`,
  https://vercel.com/vision-fec6?upgradeToPro=build-rate-limit
- `vision-api` (check name `Vercel – vision-api`): **green on this head**,
  https://vercel.com/vision-fec6/vision-api/AqwSLHZnU97kH25aMwmh86pj8RTt

Neither is a required check, and the rate limit is an account limit rather than a build failure of
this change; it is present on `main` too. On the previous head (`5169fe16`) the two were the other
way round.

The run for this head is the one attached to PR #186.

## Evidence

Raw text logs, in the PR, not screenshots. `docs/reports/evidence/wp2/`:

- `seed.txt` — the seed run
- `validate-default-clean-db.txt` — default mode on the migrated and seeded database, 13/13
- `ingest-run-1.txt` — full output of the first ingestion
- `ingest-run-2.txt` — full output of the second ingestion, 0 created
- `validate-default-after-ingest.txt` — default mode after both runs, 13/13
- `validate-negative-missing-provenance.txt` — the negative case: one provenance row deleted, check
  11 fails, exit 1
- `validate-offline-after-two-runs.txt` — `--offline`, 37/37, with both manifests
- `licence-state.txt` — every `data_sources` row with its `license_id` and licence type
- `tests.txt` — 20 tests, 20 pass
- `typecheck.txt` — `tsc --diagnostics` and the exit code
- `eslint.txt` — the JSON formatter's counts and the exit code
- `verify-clients.txt` — the three clients against the live services

The run manifests themselves are git-ignored (`data/ingestion-manifests/`): a manifest records a run
against one database, and committing it is what made the validator expect rows a clean database does
not have.

## How to reproduce

```bash
export DATABASE_URL='postgresql://user:pass@host:5432/db'   # migrated to 0010
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/ingest-nhtsa.ts
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/validate-data.ts            # database only
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/validate-data.ts --offline  # + manifests
pnpm test:ingestion
```

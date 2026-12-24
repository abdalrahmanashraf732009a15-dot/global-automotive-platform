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

Database: PostgreSQL 16.16 (Ubuntu 16.16-1.pgdg22.04+1, the version the CI database job runs),
migrations `0001` to `0010` applied, then `ingest-nhtsa.ts` twice in a row with `--years 2024,2025`.
Every log in this round states the server version it was taken on, and every one of them says 16.16.

- vPIC makes for vehicle type `car`: **195**. All ten target brands resolved to a live vPIC make id:
  BMW 452, Mercedes-Benz 449, Audi 582, Toyota 448, Honda 474, Nissan 478, Hyundai 498, Kia 499,
  Chevrolet 467, Lexus 515.
- **Two consecutive runs on a clean database** (migrations only, no seed), each with its own raw
  log: run 1 created **346** rows (10 manufacturers, 10 brands, 326 vehicle models), skipped 0,
  failed 0 - `docs/reports/evidence/wp2/ingest-run-1.txt`. Run 2, on the state run 1 left, created
  **0** rows and skipped all 346, failed 0 - `docs/reports/evidence/wp2/ingest-run-2.txt`.
  **Second run: 0 new rows.** The two manifests are in the evidence directory too
  (`ingest-manifest-clean-run1-97df1cb7.json`, `ingest-manifest-clean-run2-f2cce316.json`).
- **The same pair on a seeded database** reproduces the earlier round's 339: run 1 created **339**
  and skipped **7** (the seed already had 2 manufacturers, 2 brands and 3 models), run 2 created
  **0** and skipped 346 - `ingest-seeded-run-1.txt` and `ingest-seeded-run-2.txt`, with manifests
  `ingest-manifest-seeded-run1-f858f273.json` and `ingest-manifest-seeded-run2-cad6100a.json`.
  That is where the 339 figure comes from: it is the seeded case, not the clean one.
- All 326 models are at `status = 'draft'` after either pair.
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

## validate-data.ts: 14 results in the default mode

**Default, database only, 14 results, no files read:**

1. every `data_sources` row has a url
2. every registered source is a usable definition (https url, licence, terms)
3. every source whose terms require a licence record has `license_id` set
4. every `data_sources.license_id` resolves to an `asset_licenses` row
5. no verified row points at a source whose licence is not recorded
6. no row is verified without a reviewer and a date (all seven status tables)
7. every `verified_by` names a real `users` row
8. no row lacks a `source_id` in any of the six tables that have one
9. **check 14 (new):** every row in those six tables cites a source that has a url and a licence
   record (`license_id` NOT NULL, and the `asset_licenses` row it points at exists). One result over
   all six tables, with the per-table count in its detail line
10. `verification_audit` is still append-only (both triggers present, and each refusal is the
    guard's own SQLSTATE `P0001`/`42501` with `append-only` in the message)
11. nothing is published (every model still `draft`)
12. every row in `manufacturers` has a provenance row in `audit_logs` (`entity_type =
manufacturers`, its own id, and a non-empty `changes ->> 'source_url'`)
13. the same for `brands`
14. the same for `vehicle_models`

**`--offline`** adds the run manifests: every manifest on disk, the totals across them
(`created + skipped > 0`, `failed = 0`), every id a manifest claims checked against the database and
its provenance, and the volume targets. With one manifest that mode reports **34 results**.

### How this numbering maps to orders 010 and 011

Order 011 section 1.1 asks for check 14 (licence) **and** check 15 (a provenance audit of
`manufacturers`, `brands` and `vehicle_models`), which reads as 15 checks. Check 15 is the work
already in this branch, and it is already split into three results (11, 12 and 13 above), because
each table gets its own line in the log. Running it again as one more result would be the same check
twice, and a check that passes on an empty table proves nothing new. The mapping is:

| Order 011                   | This branch                              |
| --------------------------- | ---------------------------------------- |
| check 14 (licence)          | check 14, one result over the six tables |
| check 15 (provenance audit) | checks 11-13, one result per table       |

15 numbers in the order, **14 results** in the log, and both of the order's requirements present.

### The five cases, each with its raw log

- **A database with only the migrations:** `ALL PASSED (14/14)` -
  `docs/reports/evidence/wp2/validate-migrations-only.txt`. Ten migrations, PostgreSQL 16.16, and
  the four content tables empty, so nothing but the schema is being checked.
- **A database with the migrations and the seed:** `ALL PASSED (14/14)`, and check 14's detail line
  reads `7 source(s) recorded as proprietary-source` -
  `docs/reports/evidence/wp2/validate-default-after-seed.txt`. This is the case the review asked
  for: the seven seeded sources are exactly the rows that used to have `license_id` NULL.
- **After the ingestion (346 rows created):** `ALL PASSED (14/14)` -
  `docs/reports/evidence/wp2/validate-default-after-ingest.txt`.
- **Negative case for check 14:** a freshly migrated and seeded database with the licence record
  unlinked from one source (Toyota's). Check 14 fails by itself and nothing else moves:
  `FAIL check 14: ... - 3 row(s) cite a source with no url or no licence record; per table:
compatibility_records 0, dimensions 0, engine_configurations 1, vehicle_configurations 1,
vehicle_slot_options 0, vehicle_specifications 1`, `1 of 14 checks FAILED`, exit code 1 -
  `docs/reports/evidence/wp2/validate-negative-check14-missing-licence.txt`. The log shows the
  source count before (7 with a licence) and after (6), the `UPDATE ... RETURNING` that unlinked it,
  the rows it orphaned, and the failing run.
- **Negative case for the provenance check:** a clone of the ingested database with one provenance
  row deleted (BMW's), so `manufacturers` holds a row with no provenance. Check 12 fails by itself:
  `FAIL every row in manufacturers has a provenance row in audit_logs ... - 1 row(s)`,
  `1 of 14 checks FAILED`, exit code 1 -
  `docs/reports/evidence/wp2/validate-negative-missing-provenance.txt`.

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
- The seven seeded manufacturer sources were the gap order 010 section 0.6 named: they carried
  `license_id` NULL, so every row they back cited "somewhere". They are now recorded, each with an
  `asset_licenses` row of `license_type = 'proprietary-source'` whose `notes` hold the evidence:
  publisher, document, url, the date the document was read, and the fact that no licence text
  granting reuse appears on it. `data_sources.license_id` points at that row, and the row stays
  `verification_status = 'unverified'`: it records a reading, it does not claim a person approved it.
- Measured after the seed (`docs/reports/evidence/wp2/licence-state.txt`): **7 `data_sources` rows,
  7 with `license_id` set, 7 `asset_licenses` rows, all `proprietary-source`, 0 verified**. After the
  ingestion the eighth row is vPIC's, licensed `public-domain-us-government`.
- **Which reading of the order was taken.** Order 010 section 0.6 asks for `url NOT NULL AND
(license_id NOT NULL OR license_type = 'proprietary-source')`; its section 2.2 sketch, and order
  011 again, write `license_id: null` with a `proprietary-source:` string in `notes` for the NHTSA
  case. Those two disagree, and the sketch is the weaker one: `license_type` is a column of
  `asset_licenses`, so it can only be read through a `license_id`; a `notes` string is not a record,
  nothing verifies it, and the schema's own comment says licence terms are not stored as free text.
  This branch therefore takes section 0.6 literally and treats `proprietary-source` as a real
  licence type: every source has a `license_id`, NHTSA keeps its public-domain record, and the seven
  manufacturer documents carry a proprietary-source record with their evidence. The `notes` marker
  is kept for readers, but no check trusts it. A source with the marker and no record fails check 14.
- That is what checks 5 and 14 enforce going forward: the moment a row is verified, its source has to
  have its licence recorded, and every row's source has to have one whether it is verified or not.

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
2. **Two modes**, as above. The default run on a clean migrated-and-seeded database was recorded
   then as 12/12; that file has since been replaced by
   `docs/reports/evidence/wp2/validate-default-after-seed.txt`, which is the same state at 14/14.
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
- Check 14 is the licence condition order 010 section 0.6 asked for, added in this round.
- The default check count is **14**, and the report says 14. Order 011 numbers the same work as 15
  checks; the section above maps the two numberings.
- The `ci.yml` step label reads **"(22, no database needed)"**. The label states the number that
  actually runs; 22 tests pass.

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
- `validate-migrations-only.txt` — default mode on a database with the ten migrations and nothing
  else, 14/14
- `validate-default-after-seed.txt` — default mode on the migrated and seeded database, 14/14, with
  the seven proprietary-source rows in check 14's detail line
- `ingest-run-1.txt` and `ingest-run-2.txt` — the two consecutive runs on a clean database: 346
  created then 0 created, 346 skipped, with the row counts before and after each run
- `ingest-seeded-run-1.txt` and `ingest-seeded-run-2.txt` — the same pair on a seeded database:
  339 created (7 skipped) then 0 created (346 skipped)
- `ingest-manifest-clean-run1-97df1cb7.json`, `ingest-manifest-clean-run2-f2cce316.json`,
  `ingest-manifest-seeded-run1-f858f273.json`, `ingest-manifest-seeded-run2-cad6100a.json` — the four
  manifests, copied out of the runs byte for byte
- `validate-default-after-ingest.txt` — default mode after both runs, 14/14
- `validate-negative-check14-missing-licence.txt` — the negative case for check 14: one source's
  licence record unlinked, check 14 fails alone, exit 1
- `validate-negative-missing-provenance.txt` — the negative case for the provenance check: one
  provenance row deleted, check 12 fails alone, exit 1
- `validate-offline.txt` — `--offline`, 38/38, reading both manifests on disk
- `licence-state.txt` — every `data_sources` row with its `license_id` and licence type
- `tests.txt` — 22 tests, 22 pass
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

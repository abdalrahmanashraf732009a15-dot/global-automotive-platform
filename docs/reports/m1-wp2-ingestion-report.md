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

## validate-data.ts, and its two modes

- **Default: database only.** Structural invariants, no files read: every `data_sources` row has a
  url; every row in the six tables with a `source_id` has one; no row is `verified` without a
  reviewer and a date in any of the seven status tables; every `verified_by` names a real `users`
  row; nothing is published; `verification_audit` is still append-only. **12/12 checks pass** on a
  database that has only the migrations and the seed
  (`docs/reports/evidence/wp2/validate-default-clean-db.txt`), and on the same database after the
  two ingestions (`validate-default-after-ingest.txt`).
- **`--offline`**, for a developer who just ran an ingestion: it also reads every manifest in
  `data/ingestion-manifests/`, sums `total_created + total_skipped + total_failed`, requires
  `created + skipped > 0`, checks every id a manifest claims against the database and its
  provenance, and applies the volume targets. **36/36 checks pass** after the two runs
  (`validate-offline-after-two-runs.txt`), with the manifest totals line reading
  `created 339, skipped 346, failed 0, over 2 run(s)`.

The append-only probe looks the two triggers up in `pg_trigger` first
(`trg_verification_audit_no_update_or_delete`, `trg_verification_audit_no_truncate`; a missing
trigger is an explicit failure), then counts a refusal only when the SQLSTATE is `P0001` or `42501`
**and** the message says `append-only`. Any other error is reported as a failure, not as success.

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
- `validate-default-clean-db.txt` — default mode on the migrated and seeded database, 12/12
- `ingest-run-1.txt` — full output of the first ingestion
- `ingest-run-2.txt` — full output of the second ingestion, 0 created
- `validate-default-after-ingest.txt` — default mode after both runs, 12/12
- `validate-offline-after-two-runs.txt` — `--offline`, 36/36, with both manifests
- `tests.txt` — 19 tests, 19 pass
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

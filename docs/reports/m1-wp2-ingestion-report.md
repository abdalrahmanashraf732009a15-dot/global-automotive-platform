# M1 WP2 — Data ingestion pipeline

Status: implemented, run twice against a real PostgreSQL 16.16 server, opened as a draft PR on
`feat/vision-phase-a`. No merge, no tag, no force push.

## What was built

| file                                         | lines | what it does                                                                                     |
| -------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------ |
| `scripts/ingestion/source-registry.ts`       | 100   | The allow-list of sources (url, licence, terms), the `data_sources` upsert, the database opener. |
| `scripts/ingestion/nhtsa-client.ts`          | 152   | vPIC makes and models, on-disk cache, spaced calls.                                              |
| `scripts/ingestion/wikimedia-client.ts`      | 134   | Commons search and licence metadata. Metadata only, never a file.                                |
| `scripts/ingestion/pdf-parser.ts`            | 168   | Dependency-free text extraction from a cited PDF, with its limits stated.                        |
| `scripts/ingestion/ingest-nhtsa.ts`          | 434   | The ingestion: ten brands, their models, provenance, run manifest.                               |
| `scripts/ingestion/validate-data.ts`         | 422   | The invariants, checked against the database and every run manifest.                             |
| `scripts/ingestion/tsconfig.json`            | 25    | Strict TypeScript for the directory, wired into `pnpm typecheck`.                                |
| `scripts/ingestion/pdf-parser.test.ts`       | 27    | `node:test`: parser reads a Flate PDF, refuses non-PDF and encrypted files.                      |
| `scripts/ingestion/source-registry.test.ts`  | 20    | `node:test`: every source has a url and a licence; unknown keys are refused.                     |
| `scripts/ingestion/wikimedia-client.test.ts` | 21    | `node:test`: the licence allow-list accepts CC0/BY/BY-SA and refuses NC/ND.                      |
| `scripts/ingestion/ingest-nhtsa.test.ts`     | 57    | `node:test`: slugs, make normalisation, the ten brands, year parsing, counters.                  |
| `scripts/ingestion/validate-data.test.ts`    | 61    | `node:test`: the guard classifier and the multi-run manifest totals.                             |
| `scripts/ingestion/README.md`                | 120   | How to run it, the rules it holds, the schema decisions it had to make.                          |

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
  run), plus the same two manifests as files in `data/ingestion-manifests/`.
- Rows at `verification_status = 'verified'` anywhere: **0**. `verification_audit`: **0 rows**.
- `country_code` is `NULL` on the eight manufacturers this pipeline created; the four the seed
  created keep theirs (4 rows with a country code in total).
- vPIC traffic: **20 calls over the network** on the first run, **21 served from cache** on the
  second.

## validate-data.ts

Run 1: `ALL PASSED (32/32 checks)`. Run 2, with both manifests on disk: `ALL PASSED (36/36 checks)`.
Raw output: `docs/reports/evidence/wp2/validate-run-1.txt` and `validate-run-2.txt`. What it proves:

- **Every manifest on disk is read**, not just the newest, and the totals across all of them are
  added up: created + skipped must be greater than zero, so a second run that creates nothing is a
  pass rather than an empty set. Run 2's own line reads
  `created 339, skipped 346, failed 0, over 2 run(s)`.
- **No run recorded a failed row** — 0 across both runs.
- **Every id a manifest says it created exists in its table, has a provenance row for that run, and
  points at a `data_sources` row with a non-null url** — 8 / 8 / 323 checked in run 1, all 0 missing.
- **`verification_audit` is still append-only**: the two triggers
  `trg_verification_audit_no_update_or_delete` and `trg_verification_audit_no_truncate` are looked up
  in `pg_trigger` first, and a missing trigger is an explicit failure. Then UPDATE, DELETE and
  TRUNCATE are attempted, and each one only counts as refused when the error is the guard's own:
  SQLSTATE `P0001` (or `42501`) **and** a message containing `append-only`. Any other error is
  reported as a failure, not as success.
- **No row is verified without a reviewer and a date** in any of the seven status tables, and every
  `verified_by` names a real `users` row.
- **No row lacks a `source_id`** in the six tables that have one: `compatibility_records`,
  `dimensions`, `engine_configurations`, `vehicle_configurations`, **`vehicle_slot_options`**,
  `vehicle_specifications`.
- Counts: at least 10 manufacturers (12), at least 10 brands (12), at least 100 models (328), each
  of the ten brands with at least one model (12 to 88), and no model published (all draft).

## Tests and type checking

The scripts are outside the pnpm workspace, so they carry their own `tsconfig.json` and their own
tests, and both are wired into the repo's gates rather than run by hand:

- `pnpm typecheck` now runs `tsc -p scripts/ingestion/tsconfig.json` after the workspace typechecks.
  It is strict, `noEmit`, with `@types/node` resolved from the `@gap/db` package.
- `pnpm test:ingestion` runs `node --test` on `scripts/ingestion/*.test.ts`, and `pnpm test` runs it
  after the workspace tests. **18 tests, 18 pass, 0 fail**, no database needed:
  `docs/reports/evidence/wp2/tests.txt`.
- Typecheck output (clean) and ESLint output (clean) are in
  `docs/reports/evidence/wp2/typecheck.txt` and `eslint.txt`.

Why the tests stayed in `scripts/ingestion` instead of a new `packages/data-ingestion`: the reviewer
asked for these paths, and a workspace package would have needed a `package.json`, a lockfile entry
and a new dependency edge for `tsx` and `@types/node` that the ingestion does not otherwise need.
The `tsconfig.json` plus the two root script hooks give the same coverage, typecheck and tests in CI,
with no dependency change at all.

## Where the order and the schema disagreed

1. **"Every row must have a `source_id` pointing at a `data_sources` row with a non-null url"** cannot
   be literal for `manufacturers`, `brands` and `vehicle_models`: those three tables have no
   `source_id` column. It exists only on `compatibility_records`, `dimensions`,
   `engine_configurations`, `vehicle_configurations`, `vehicle_slot_options` and
   `vehicle_specifications`. The schema is the judge, so provenance for those three tables lives in
   `audit_logs` keyed to the run id, and every created row is checked against it. No column was added
   and no migration was written in this WP.
2. **`brands.manufacturer_id` is `NOT NULL` and vPIC has makes, not brands.** For the eight brands the
   database did not have, manufacturer and brand are created with the same name. For Toyota and Honda
   the seed had already created a manufacturer with a legal name, so the brand is resolved by slug and
   the existing manufacturer is kept rather than duplicated.
3. **The append-only triggers are not called `trg_verification_audit_append_only`.** 0010 created two:
   `trg_verification_audit_no_update_or_delete` (row level) and `trg_verification_audit_no_truncate`
   (statement level). The validator checks for those two names in `pg_trigger`, because a name that
   does not exist would have made the check fail for the wrong reason.
4. **A manufacturer's `country_code` has no source in vPIC**, so it is `NULL` for every manufacturer
   this pipeline creates. A fixed `DE`/`JP`/`US` per brand would have been an unsourced claim.

## Fix-required, item by item

1. **Validator and the second run.** It now reads every manifest in `data/ingestion-manifests/`,
   sums `total_created + total_skipped + total_failed`, and requires `created + skipped > 0`. Two
   consecutive runs are in the evidence, and the second one created nothing and still passed.
2. **Append-only check.** It looks the two triggers up in `pg_trigger` and fails when either is
   missing, then classifies each refusal by SQLSTATE (`P0001`/`42501`) **and** the `append-only`
   text. Anything else is a failure with the original message.
3. **Provenance.** The manifest and the provenance rows now record the `Make_Name` vPIC returned for
   that model row, and `model_years_returned` (the years vPIC actually returned the model for), with
   `years_requested` kept separately. `country_code` was removed from the inserts, as above.
4. **`vehicle_slot_options`** is now in the `source_id` check list, and in the seven-table
   attribution checks.
5. **Typecheck and tests** are wired into `pnpm typecheck` and `pnpm test`, with 18 passing tests.
6. **The report.** Vercel is described as two projects, `vision-api` is documented as red, and the
   preview links are below.

## CI

The head before this fix-required round (`5169fe16`, run `49103514597`) finished **failure** with the
same three jobs red as on `main` at `5eee7594` (run `49008327228`) and nothing else:

- green: `Lint, format, types`, `Dataset invariants`, `API tests with coverage gate (80%)`,
  `Database (migrations, 87 constraint tests, rollback, seed) in postgres:16 container`,
  `docker compose`.
- red: `Web build + Storybook build` (step `Bundle budget (first-load JS per route)`),
  `axe WCAG 2.2 (app + Storybook) and Lighthouse CI` (step `axe on every Storybook story`),
  `Admin console e2e (Playwright) with axe and screenshots` (steps `e2e Chromium` and `e2e WebKit`).

Vercel, two projects:

- `vision-web` (check name `Vercel – global-automotive-platform-3a95`): **green**,
  https://vercel.com/vision-fec6/global-automotive-platform-3a95/HGFG1nLms794ZHBxfo4MtQ6yZoci
- `vision-api` (check name `Vercel – vision-api`): **red**, `Deployment rate limited, retry in 24
hours`, https://vercel.com/vision-fec6?upgradeToPro=build-rate-limit — a Vercel account rate
  limit, not a build failure of this change, and the same on `main`.

The run for this head is the one attached to PR #186.

## Evidence

Raw text logs, in the PR, not screenshots:

- `docs/reports/evidence/wp2/seed.txt` — the seed run
- `docs/reports/evidence/wp2/ingest-run-1.txt` — full output of the first ingestion
- `docs/reports/evidence/wp2/validate-run-1.txt` — 32/32, ALL PASSED
- `docs/reports/evidence/wp2/ingest-run-2.txt` — full output of the second ingestion, 0 created
- `docs/reports/evidence/wp2/validate-run-2.txt` — 36/36, ALL PASSED with both manifests
- `docs/reports/evidence/wp2/tests.txt` — 18 tests, 18 pass
- `docs/reports/evidence/wp2/typecheck.txt` — clean
- `docs/reports/evidence/wp2/eslint.txt` — clean
- `docs/reports/evidence/wp2/verify-clients.txt` — the three clients against the live services
- `data/ingestion-manifests/<run_id>.json` — the two run manifests themselves

## How to reproduce

```bash
export DATABASE_URL='postgresql://user:pass@host:5432/db'   # migrated to 0010
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/ingest-nhtsa.ts
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/validate-data.ts
pnpm test:ingestion
```

# M1 WP2 — Data ingestion pipeline

Status: implemented, run against a real PostgreSQL 16.16 server, opened as a draft PR on
`feat/vision-phase-a`. No merge, no tag, no force push.

## What was built

| file                                    | lines |
| --------------------------------------- | ----- |
| `scripts/ingestion/source-registry.ts`  | 100   |
| `scripts/ingestion/nhtsa-client.ts`     | 152   |
| `scripts/ingestion/wikimedia-client.ts` | 134   |
| `scripts/ingestion/pdf-parser.ts`       | 168   |
| `scripts/ingestion/ingest-nhtsa.ts`     | 349   |
| `scripts/ingestion/validate-data.ts`    | 269   |
| `scripts/ingestion/README.md`           | 100   |

The pipeline ingests manufacturers, brands and models for ten brands from NHTSA vPIC, records where
every row came from, and refuses to write anything it cannot source.

## The run, and its numbers

Database: PostgreSQL 16.16 (the version CI uses), empty database, migrations `0001` to `0010`
applied, then `seed.ts`, then `ingest-nhtsa.ts` with `--years 2024,2025`.

- vPIC makes for vehicle type `car`: **195**. All ten target brands resolved to a live vPIC make id:
  BMW 452, Mercedes-Benz 449, Audi 582, Toyota 448, Honda 474, Nissan 478, Hyundai 498, Kia 499,
  Chevrolet 467, Lexus 515.
- Rows created by this run: **8 manufacturers, 8 brands, 323 vehicle models**.
- Rows adopted because the seed already had them: **2 manufacturers** (`Toyota Motor Corporation`,
  `Honda Motor Co., Ltd.`), **2 brands** (`toyota`, `honda`), **3 models** (`toyota-gr86`,
  `honda-civic-type-r`, `honda-cr-v`). Adopted rows are not modified and get no new provenance.
- Totals in the database after the run: **12 manufacturers, 12 brands, 328 vehicle models**, all 328
  at `status = 'draft'`.
- Models per target brand: BMW 72, Honda 88, Audi 33, Chevrolet 28, Toyota 23, Mercedes-Benz 22,
  Nissan 18, Hyundai 16, Kia 14, Lexus 12.
- `data_sources`: **8 rows, 0 with a null or empty url**. One of them is new, the vPIC source
  (`https://vpic.nhtsa.dot.gov/api/`); the other seven are the seed's manufacturer documents.
- `audit_logs`: **339 provenance rows** (one per created entity) and **1 run manifest**.
- Rows at `verification_status = 'verified'` anywhere: **0**. `verification_audit`: **0 rows**.
- vPIC traffic: **20 calls over the network** on the first run, **21 served from cache** on the
  second, so a re-run adds nothing and costs the API nothing. A second run created 0 rows.

## validate-data.ts

`ALL PASSED (27/27 checks)`. The checks, verbatim from the run:

- no `data_sources` row has a NULL or empty url — 0 rows
- every registered source is a usable definition (url, licence and terms present) — 2 registered
- every ingested manufacturer / brand / vehicle model the last run created exists, has provenance,
  and its source has a url — 8 / 8 / 323 checked, 0 missing, 0 without a usable source, 0 without
  provenance
- no row is verified without a reviewer and a date (all seven tables) — 0 rows
- every `verified_by` names a real `users` row — 0 rows
- no row in `compatibility_records`, `dimensions`, `engine_configurations`,
  `vehicle_configurations`, `vehicle_specifications` lacks a `source_id` — 0 rows each
- `verification_audit` is still append-only (UPDATE, DELETE and TRUNCATE refused) — all three refused
- at least 10 manufacturers — 12; at least 10 brands — 12; at least 100 vehicle models — 328
- each of the ten target brands has at least one model — 12 to 88 each
- no ingested model was published on its own (every model is still draft) — 0 rows

## Where the order and the schema disagreed

1. **"Every row must have a `source_id` pointing at a `data_sources` row with a non-null url"** cannot
   be literal for `manufacturers`, `brands` and `vehicle_models`: those three tables have no
   `source_id` column. `source_id` exists only on `engine_configurations`,
   `vehicle_configurations`, `dimensions`, `vehicle_specifications` and `compatibility_records`.
   The schema is the judge, so the pipeline records provenance for those three tables in
   `audit_logs`, keyed to a run manifest, and the validator proves every created row has a
   provenance row whose source has a non-null url. No column was added and no migration was written
   in this WP. If the reviewer wants a real `source_id` on those tables, that is a schema change for
   WP1 or a follow-up migration.
2. **`brands.manufacturer_id` is `NOT NULL` and vPIC has makes, not brands.** The documented
   decision stands: for the eight brands the database did not have, manufacturer and brand are
   created with the same name. For Toyota and Honda the seed had already created a manufacturer
   with a legal name, so the brand is resolved by slug and the existing manufacturer is kept rather
   than duplicating it.
3. **`verified` needs `verified_by` and `verified_at`** is held by the schema itself, not by the
   pipeline: 0010 put those columns on all seven status tables, so the validator can check the rule
   directly. The pipeline never writes `verification_status` at all.

## Not done here, on purpose

- No dimensions, prices, trims, engines or specifications: vPIC does not carry them for these
  endpoints, and a `NULL` beats an invention.
- No images. `wikimedia-client.ts` reads licence metadata only; an image needs a verified
  `asset_licenses` row, which is not ingestion work.
- No verification. Everything this pipeline writes is `unverified`, and nothing is published.
- No new dependency, and no change to `package.json`, the lockfile, `axe.mjs` or
  `bundle-budget.json`.

## How to reproduce

```bash
export DATABASE_URL='postgresql://user:pass@host:5432/db'   # migrated to 0010
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/ingest-nhtsa.ts
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/validate-data.ts
```

The client checks alone (no database) are `--verify-clients`, which reported: 195 vPIC makes, 3
Commons hits with their licences (`CC BY-SA 4.0`, `CC0`, `CC BY-SA 4.0`, all reusable), and the PDF
parser reading the 26-character probe document it built.

## CI

PR #186, head `0e649377`, run `49100348678`: **completed, failure**, with the same three jobs red as
on `main` at `5eee7594` (run `49008327228`) and nothing else:

- green: `Lint, format, types`, `Dataset invariants`, `API tests with coverage gate (80%)`,
  `Database (migrations, 87 constraint tests, rollback, seed) in postgres:16 container`,
  `docker compose`, and the three Vercel deployments.
- red: `Web build + Storybook build` (step `Bundle budget (first-load JS per route)`),
  `axe WCAG 2.2 (app + Storybook) and Lighthouse CI` (step `axe on every Storybook story`),
  `Admin console e2e (Playwright) with axe and screenshots` (steps `e2e Chromium` and `e2e WebKit`).

The five required checks are green. No new dependency was added, so the lockfile job and
`check:licenses` had nothing new to look at.

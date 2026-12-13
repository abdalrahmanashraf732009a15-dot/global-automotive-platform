# Data ingestion (M1, WP2)

Takes vehicle facts from sources that can be cited, and writes them as `unverified` rows that a
person still has to check. Nothing here marks anything as verified, and nothing here invents a
value: when a source does not carry a fact, the column stays `NULL`.

## The rules this pipeline holds

- **No source, no row.** Every row resolves to a `data_sources` row with a non-null `url`, through
  `source-registry.ts`. 0010 makes `data_sources.url` `NOT NULL` and `UNIQUE`, and the registry is
  the only place a source can be named.
- **`verification_status` starts `unverified`, always.** The pipeline never writes
  `verification_status` at all, and `validate-data.ts` fails if any row is `verified` without a
  `verified_by` and a `verified_at`.
- **`verified_by` is a `users` id, never a name.** Checked against the `users` table on every run of
  the validator.
- **A `NULL` beats a guess.** vPIC carries makes, models and model years. It does not carry body
  styles, segments, dimensions, prices or trims for these endpoints, so those stay `NULL` and no
  row is created in `trims`, `dimensions` or `engine_configurations` from this source.
- **No scraping, and no licence-free media.** NHTSA vPIC is a public-domain U.S. Government API and
  is the only source this pipeline ingests from. Wikimedia Commons is read for licence metadata
  only: no image is copied into the database, because an image needs an `asset_licenses` row that a
  person verified. Google Images, Pinterest and anything without a licence are out of scope.
- **Nothing is published.** Every ingested model keeps the `draft` default of `vehicle_models.status`.
- **No Algolia, Meilisearch or Elastic.** The database is the index.

## How to run

```bash
export DATABASE_URL='postgresql://user:pass@host:5432/db'   # a database migrated to 0010

pnpm --filter @gap/db exec tsx ../../scripts/ingestion/ingest-nhtsa.ts --verify-clients
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/ingest-nhtsa.ts
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/validate-data.ts
```

Flags for `ingest-nhtsa.ts`:

| flag                | meaning                                                         |
| ------------------- | --------------------------------------------------------------- |
| `--years 2023,2024` | model years to ask vPIC for (default `2024,2025`)               |
| `--dry-run`         | fetch and report, write nothing                                 |
| `--verify-clients`  | exercise the NHTSA, Commons and PDF clients; no database access |

`validate-data.ts` has two modes:

- **Default, database only.** The structural invariants: every `data_sources` row has a url, every
  row in the six tables with a `source_id` has one, no row is `verified` without a reviewer and a
  date, every `verified_by` names a real `users` row, nothing is published, and `verification_audit`
  is still append-only. This is the mode CI runs, because it holds on any migrated database and
  needs no files from anyone's machine.
- **`--offline`**, for a developer who just ran an ingestion: it also reads **every** manifest in
  `data/ingestion-manifests/` (not just the newest), sums `total_created + total_skipped +
total_failed`, requires `created + skipped > 0` so a second no-op run still passes, checks every id
  a manifest claims against the database and its provenance, and applies the volume targets (10
  manufacturers, 10 brands, 100+ models, each brand with at least one model).

It exits non-zero on any failed check and prints `ALL PASSED` only when all of them hold. It writes
nothing: the append-only probe runs inside a transaction that is rolled back.

`data/ingestion-manifests/` is **git-ignored**: a manifest is a record of a run against one
database, not something the repository should carry, and a committed manifest would make the
validator expect rows a fresh database does not have.

Type checking and tests are part of the repo's own gates, not a side script:

```bash
pnpm typecheck        # includes: tsc -p scripts/ingestion/tsconfig.json
pnpm test:ingestion   # node --test on scripts/ingestion/*.test.ts, no database needed
```

## Files

| file                  | what it does                                                                   |
| --------------------- | ------------------------------------------------------------------------------ |
| `source-registry.ts`  | The allow-list of sources, the `data_sources` upsert, and the database opener. |
| `nhtsa-client.ts`     | vPIC makes and models, with an on-disk cache and spaced calls.                 |
| `wikimedia-client.ts` | Commons search and licence metadata. Metadata only, never a file.              |
| `pdf-parser.ts`       | Dependency-free text extraction from a cited PDF, with its limits stated.      |
| `ingest-nhtsa.ts`     | The ingestion itself: ten brands, their models, provenance, run manifest.      |
| `validate-data.ts`    | The invariants, checked against the live database.                             |

## Schema decisions this pipeline had to make

**A vPIC "make" becomes a manufacturer and a brand with the same name.** vPIC has makes, not
brands, and `brands.manufacturer_id` is `NOT NULL`. For the eight brands the database did not have
yet, the pipeline creates a manufacturer and a brand with the same name and slug (BMW, Mercedes-Benz,
Audi, Nissan, Hyundai, Kia, Chevrolet, Lexus), and records the vPIC make id in the provenance row.
For Toyota and Honda the seed had already created a manufacturer (`Toyota Motor Corporation`,
`Honda Motor Co., Ltd.`) and the brand, so the brand is resolved by slug and its existing
manufacturer is kept: no second Toyota is created.

**Provenance for `manufacturers`, `brands` and `vehicle_models` lives in `audit_logs`, because the
schema has no `source_id` on those three tables.** 0010 added `verified_by` and `verified_at` to
four tables, and `source_id` exists only on `engine_configurations`, `vehicle_configurations`,
`dimensions`, `vehicle_specifications` and `compatibility_records`. Rather than add a column in an
ingestion PR, every row this pipeline creates gets an `audit_logs` row
(`action = 'ingestion.nhtsa.upsert'`, `entity_type`, `entity_id`, `changes` holding `run_id`,
`source_id` and the vPIC identifiers), and each run writes one manifest row
(`action = 'ingestion.nhtsa.run'`) listing exactly what it created and what it adopted.
`validate-data.ts` then proves, from the manifest, that every created row exists, has provenance,
and points at a source with a non-null url.

**Model names are stored exactly as vPIC spells them, in upper case.** Prettifying `X5 SDRIVE40I`
into `X5 sDrive40i` would be a cosmetic edit to a sourced value, so the pipeline does not do it. A
presentation layer can title-case for display later.

**Rows the pipeline did not create are adopted, not overwritten.** When a slug already exists (the
seed's `Toyota`, `Honda`, `GR86`, `Civic Type R`, `CR-V`), the run counts it as adopted, writes no
provenance for it, and changes nothing about it: the seed's own cited sources stay its sources.

**A manufacturer's `country_code` is left `NULL`.** vPIC does not publish a manufacturer country, and
a hard-coded `DE`/`JP`/`US` per brand would be an unsourced claim in a table that has no column to
cite it. The four manufacturers the seed created keep the country codes their own cited sources
gave them.

**Each run writes a manifest to `data/ingestion-manifests/<run_id>.json`** (git-ignored), and the same document
goes into `audit_logs` as the `ingestion.nhtsa.run` row. The manifest is the run's own record of
what it created, what it skipped and what it failed, with the vPIC identifiers and the model years
vPIC actually returned (not the years that were requested). `validate-data.ts` reads all of them,
which is how a second, no-op run is proved idempotent instead of looking empty.

## Re-runs

`ingest-nhtsa.ts` is idempotent: rows are resolved by slug, so a second run adds no manufacturer,
no brand and no model, and writes a manifest that says so. vPIC responses are cached under
`$TMPDIR/gap-nhtsa-cache`, and the client spaces its calls out, so a re-run costs the API nothing.

## Limits worth knowing

- `pdf-parser.ts` handles uncompressed and `FlateDecode` content streams with simple string
  encodings. It refuses encrypted PDFs, counts the streams it could not decode, and is not a
  substitute for a PDF library: no fact is taken from it without a person reading the page.
- `wikimedia-client.ts` reports licences, it does not clear them. `isReusableLicense()` refuses
  anything marked NC or ND, but a human still decides whether a file may be used.

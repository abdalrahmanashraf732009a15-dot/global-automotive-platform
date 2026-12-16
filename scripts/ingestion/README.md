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

### Every make vPIC publishes (WP19)

`ingest-all-makes.ts` writes every make `GetAllMakes` returns — around 12,500 rows, all vehicle
types — as an `unverified` manufacturer, and `validate-all.ts` proves the rules held:

```bash
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/ingest-all-makes.ts             # ~12,500 makes
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/ingest-all-makes.ts --dry-run   # fetch, write nothing
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/ingest-all-makes.ts --limit 50  # a smoke run

pnpm --filter @gap/db exec tsx ../../scripts/ingestion/validate-all.ts            # the database
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/validate-all.ts --offline  # + every run manifest
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/validate-all.ts --live     # + a fresh GetAllMakes call
```

| flag        | meaning                                                               |
| ----------- | --------------------------------------------------------------------- |
| `--dry-run` | fetch and report how many makes would be written; no database access  |
| `--limit N` | write only the first `N` makes, lowest make id first, for a smoke run |
| `--offline` | `validate-all.ts` only: also read the all-makes run manifests on disk |
| `--live`    | `validate-all.ts` only: re-ask vPIC and prove no make was invented    |

`manufacturers` carries `source_id` and `verification_status` since 0024, so the row states its own
source and level; the `audit_logs` provenance row records what a column cannot — the `endpoint`, the
`fetched_at`, `vpic_make_id` and `vpic_make_name` — and states `verification_status: 'unverified'`
too. `validate-all.ts` fails on a row with no `source_id`, a source with no url or no licence
record, any row claiming a status other than `unverified`, a row whose column and provenance row
disagree, a row whose name stopped matching the name vPIC publishes for its id, and a table with
fewer than 1000 vPIC-sourced manufacturers.

`GetAllMakes` is every vehicle type vPIC knows (cars, trucks, trailers, motorcycles, buses,
incomplete vehicles), not the passenger-car list, and the response has no type field: the row's type
stays `NULL` rather than being guessed. Twenty makes share a slug with another make (`BUILT RITE`
and `BUILT-RITE`); the lower make id is written and the other is recorded in the manifest as a
`slug collision`.

`validate-data.ts` has two modes:

- **Default, database only: 13 checks, no files read.** Every `data_sources` row has a url; every
  registered source is a usable definition; every source whose terms require a licence record has
  `license_id` set; every `license_id` resolves to an `asset_licenses` row; no verified row points
  at a source whose licence is not recorded; no row is `verified` without a reviewer and a date in
  any of the seven status tables; every `verified_by` names a real `users` row; no row lacks a
  `source_id` in the six tables that have one; `verification_audit` is still append-only; nothing is
  published; and every row in `manufacturers`, `brands` and `vehicle_models` has a provenance row in
  `audit_logs` (`entity_type` = the table name, its id, and a non-empty `source_url`). This is the
  mode CI runs, because it holds on any migrated database and needs no files from anyone's machine.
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

## The scale wave (order 056, WP41)

`scale-fetch.ts`, `scale-brands.ts`, `scale-configs.ts`, `scale-models.ts`, `validate-scale.ts` and
`run-scale.ts` take the catalogue from 35 models to 510 models and 2,361 configurations using two
public-domain U.S. Government datasets, and nothing else:

| file                | what it does                                                                        |
| ------------------- | ----------------------------------------------------------------------------------- |
| `scale-fetch.ts`    | downloads both sources into `data/scale/raw/` (vPIC makes and models, EPA rows)     |
| `scale-brands.ts`   | picks every make both sources carry; writes `data/scale/brands.json`                |
| `scale-configs.ts`  | one configuration per EPA row, with a source url and an evidence line per value     |
| `scale-models.ts`   | writes `data/vehicles/<brand>/<model>.json`; never overwrites a hand-collected file |
| `validate-scale.ts` | the order's rules over the result: source_id, `unverified`, no invented field       |
| `run-scale.ts`      | the whole wave in order; `--check` is what CI runs (`pnpm validate:scale`)          |

```bash
node --import tsx scripts/ingestion/scale-fetch.ts   # once; the raw extract is committed
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/run-scale.ts
pnpm validate:scale                                  # regenerate, compare, check the rules
```

The rule the wave holds: a field the source does not publish is left out and named in that row's
`unavailable`, never estimated. There is no `power_hp`, no torque, no price and no converted mpg,
because neither source publishes one.

## Files

| file                  | what it does                                                                    |
| --------------------- | ------------------------------------------------------------------------------- |
| `source-registry.ts`  | The allow-list of sources, the `data_sources` upsert, and the database opener.  |
| `nhtsa-client.ts`     | vPIC makes and models, with an on-disk cache and spaced calls.                  |
| `wikimedia-client.ts` | Commons search and licence metadata. Metadata only, never a file.               |
| `pdf-parser.ts`       | Dependency-free text extraction from a cited PDF, with its limits stated.       |
| `ingest-nhtsa.ts`     | The ingestion itself: ten brands, their models, provenance, run manifest.       |
| `ingest-all-makes.ts` | WP19: every make `GetAllMakes` returns, one unverified manufacturer per make.   |
| `validate-data.ts`    | The invariants, checked against the live database.                              |
| `validate-all.ts`     | Complete provenance (0024's columns) and no verified claim, every manufacturer. |

## Licences, and where they are recorded

`data_sources` carries no licence text: the schema's own comment says licence terms are linked
through `license_id` to `asset_licenses`. The registry therefore states, per source, whether its
terms must be recorded (`licence.record`). For a source that says yes, `ensureSourceRow()` creates
one `asset_licenses` row (type, source url and name, commercial use, modification, attribution,
redistribution, and a note saying where the reading comes from) and links it. The row stays
`verification_status = 'unverified'`: it records the terms, it does not claim a person confirmed
them. A source whose licence is not established keeps `license_id` NULL, and the validator refuses
any _verified_ row that points at such a source.

## Schema decisions this pipeline had to make

**A vPIC "make" becomes a manufacturer and a brand with the same name.** vPIC has makes, not
brands, and `brands.manufacturer_id` is `NOT NULL`. For the eight brands the database did not have
yet, the pipeline creates a manufacturer and a brand with the same name and slug (BMW, Mercedes-Benz,
Audi, Nissan, Hyundai, Kia, Chevrolet, Lexus), and records the vPIC make id in the provenance row.
For Toyota and Honda the seed had already created a manufacturer (`Toyota Motor Corporation`,
`Honda Motor Co., Ltd.`) and the brand, so the brand is resolved by slug and its existing
manufacturer is kept: no second Toyota is created.

**`manufacturers` carries its source on the row since 0024; `brands` and `vehicle_models` still
record it in `audit_logs`.** The migration adds `source_id`, `verification_status`, `verified_by`
and `verified_at` to `manufacturers` and copies `source_id` out of the provenance rows WP19 wrote,
so a new row states its own source. Every row this pipeline creates also gets an `audit_logs` row
(`action = 'ingestion.nhtsa.upsert'`, `entity_type`, `entity_id`, `changes` holding `run_id`,
`source_id` and the vPIC identifiers), which is where the make id and the vPIC spelling live, and
each run writes one manifest row (`action = 'ingestion.nhtsa.run'`) listing exactly what it created
and what it adopted. `validate-data.ts` then proves, from the manifest, that every created row
exists, has provenance, and points at a source with a non-null url.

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

**Provenance is required, not optional.** A `manufacturers` row states its source in `source_id`;
`brands` and `vehicle_models` still have no such column, so for those two the only place a row's
source can live is `audit_logs`. Both writers record both: the ingestion writes the column and one
provenance row per created entity (`action = 'ingestion.nhtsa.upsert'`), and `seed.ts` writes the
column and one provenance row per entity it creates (`action = 'seed.upsert'`), each with
`source_id`, `source_url` and the source key. The validators fail on a manufacturer with no
`source_id`, and on any row in the other two tables with no provenance row.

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

# Phase 5 — database and seed audit (static)

Baseline: `main` = `8525b8b4c18edcd13fd02e0564873cd7418bb0f2`.
Scope: `packages/db/src/seed.ts`, `packages/db/seed/vehicles.json`, `packages/db/migrations/0001..0005`.
Method: read the code and the seed data; **nothing here was executed against PostgreSQL**. There is no server in
this environment, so every claim below is either PASS-by-reading with the line quoted, or NOT RUN.

## What the seed actually does

1. Reads `packages/db/seed/vehicles.json`: 5 vehicles (GR86, Civic Type R, MX-5 Miata, Mustang, CR-V), one shared
   `retrievedAt`, a `sources` map.
2. Opens its own `pg.Client`, `BEGIN`, then:
   - **skip guard**: `SELECT count(*)::int FROM vehicle_configurations`; if `> 0` it `ROLLBACK`s and returns
     `{ vehicles: existing.rows[0].n }`.
   - inserts `data_sources` (one row per source, all stamped with the same `retrieved_at`),
   - inserts the two `specification_definitions` (`compression_ratio`, `redline_rpm`),
   - per vehicle: manufacturer, brand, model (`status='draft'`), generation, market, production year, trim
     (`status='draft'`), engine, engine configuration (`verification_status='verified'`), transmission,
     drivetrain, vehicle configuration (`content_level=1`, `is_default=true`, `verification_status='verified'`),
     optional dimensions, specifications, then an `audit_logs` row carrying the source URLs and conversions.
3. `COMMIT`, or `ROLLBACK` on any throw.

## Findings

### S1 — the skip guard makes a partial dataset permanently partial (severity: high, by design)

The guard is "any row in `vehicle_configurations` → do nothing". That is the entire idempotency story. Consequences:

- Adding a sixth vehicle to `vehicles.json` and re-running seeds **nothing**. There is no log line saying the file
  and the database disagree, no count comparison, and no way to tell a 5-row database from a 5-of-6 one.
- Deleting one vehicle by hand (cascade or not) and re-running re-seeds **nothing**, because the count is still
  `> 0`. The database is now missing a vehicle and the seed cannot repair it.
- The only recovery is a manual `TRUNCATE` of a wide set of tables, in the right order, which the repo does not
  document anywhere. That is the real operational gap: not "is the seed idempotent", but "there is no documented
  way to re-seed".

What is safe: a failure _inside_ the transaction cannot leave a half-seeded database, because every insert is in
the one transaction. A crash mid-run rolls back. PASS by reading (`BEGIN` … `catch → ROLLBACK`).

### S2 — the skip path prints a number that is not what happened (severity: low, misleading)

`seed()` returns `{ vehicles: existing.rows[0].n }` on the skip path, and the CLI prints `seeded vehicles: N`. On a
database that already had rows, that reads as "N vehicles were seeded". They were not. A CI job or an operator
reading the log cannot tell a real seed from a skip. Fix shape: return a discriminated result
(`{ skipped: true, existing: n }`) and print `seed skipped: N rows already present`.

### S3 — direct-invocation detection fails silently on any path that is not a plain absolute POSIX path (severity: high; #55 fixes it)

`if (import.meta.url === \`file://${process.argv[1]}\`)`. `process.argv[1]` is a filesystem path, not a URL: on
Windows (`C:\…`, backslashes), behind a symlink, or invoked as a relative path, the string comparison is false, the
module body runs, **no seed runs, and the process exits 0**. A CI step or a `docker compose` entrypoint written that
way would silently seed nothing and pass. PR #55 is exactly this fix ("detect direct invocation by path, not by a
hand-built file:// string") and is classified ready in the baseline. It should land early, because every other seed
claim depends on the seed having run at all.

### S4 — a `draft` model and trim carry a `verified` configuration (severity: medium, semantic)

`vehicle_models.status='draft'`, `trims.status='draft'`, but the `vehicle_configurations` row is inserted with
`verification_status='verified'`, `content_level=1`, and an immediately following
`UPDATE vehicle_configurations SET verification_status='verified'` that changes nothing (the row was already
inserted verified). So the double-write is dead code, and the data claims a verified configuration under an
unpublished model. Either the model/trim status is wrong or the configuration's verification is. This is the same
class of disagreement the data-model audit found between the curated dataset and the schema: status means different
things in different tables.

### S5 — every seeded configuration is `is_default = true` (severity: low, correct today, a trap tomorrow)

Each of the 5 vehicles has exactly one trim and one configuration, so `is_default=true` is unambiguous now. There is
no uniqueness guard visible in the migrations for "one default configuration per trim" (the unique index found is
`uq_vehicle_config` on the four FK columns), so a second configuration for the same trim would silently produce two
defaults. NOT RUN against the database; the constraint may exist in a migration not grepped here.

### S6 — the conversion layer drops metric inputs for cargo volume and fuel tank (severity: medium, data loss)

Dimensions are read metric-first with an imperial fallback: `mm('lengthMm','lengthIn')`, and `curbLb → kg`. But cargo
volume and fuel tank are read **only** from imperial keys (`cargoCuFt`, `fuelTankGal`). A source that prints litres
(EU brochures do, and the curated dataset is Egypt/Gulf-facing) has no path into those two columns: the value is
dropped, not converted. The dataset audit found the same asymmetry in the canonical fields.

### S7 — `UNSPECIFIED` transmission is written as a real row (severity: low, but it is invented data in a table that claims provenance)

When `transmission` is `null` the seed inserts a shared `code='UNSPECIFIED'`, `type='unspecified'`,
`name='Not stated in the cited source'` transmission and links it to a `verified` configuration with a real
`source_id`. The name is honest, but the row is a sentinel living in the same table as sourced transmissions, so any
consumer that counts transmissions or joins on type sees a fake one. The `not_recorded` vocabulary that #53
introduces for the dataset has no counterpart in the schema.

### S8 — one `retrieved_at` for every source (severity: low)

All `data_sources` rows get `data.retrievedAt` from the file header. Per-source fetch dates are a stated data rule
("every value has a source, fetch date and quote"); the seed cannot represent a per-source date even though the
JSON could carry one.

### S9 — `void conv;` (severity: none, hygiene)

`conv` is used in the `audit_logs` payload two blocks later; the `void conv;` line exists only to silence a linter
that is no longer complaining. Harmless, dead.

## The 5-car catalogue and the 29-model dataset (carried from phase 2)

`seed/vehicles.json` is the whole Postgres catalogue: 5 vehicles, all US/EU markets. The curated dataset under
`data/vehicles/` is 29 models, Gulf/Egypt markets, 1223 sourced values. Nothing loads the dataset into Postgres. So
the seed is not "the catalogue, partially filled": it is a second, unrelated universe. Until an owner decides which
one is the product, every seed improvement is an improvement to the demo, not to the platform.

## Test plan CI can run (NOT RUN here — no PostgreSQL in this environment)

Ordered by value; each is a real assertion, none weakens an existing gate.

1. **Seed runs at all** (covers S3): in the `database` job, after migrations, run the seed through the _packaged_
   entry point (`node dist/seed.js` and `pnpm --filter @gap/db seed`), then `SELECT count(*) FROM
vehicle_configurations` must equal the number of vehicles in `seed/vehicles.json`. A silent no-op fails here.
2. **Second run is a skip, and says so** (covers S1/S2): run the seed twice; the second run must exit 0, must print
   a skip marker, and must leave every table's row count unchanged (compare a full per-table count snapshot).
3. **Seed repairs a gap or refuses loudly** (covers S1): delete one vehicle's `vehicle_configurations` row, re-run the
   seed, and assert one of two documented outcomes: either the row is restored, or the seed exits non-zero with a
   message naming the mismatch. Silence is the failure mode to test for.
4. **Source provenance is complete** (covers S8): every `engine_configurations.source_id`,
   `dimensions.source_id` and `vehicle_configurations.source_id` is non-null and resolves to a `data_sources` row
   whose `url` is in `vehicles.json`.
5. **Status coherence** (covers S4): no `vehicle_configurations` with `verification_status='verified'` may hang off a
   `vehicle_models.status='draft'` — either fix the seed or assert the intended rule; the test forces the decision.
6. **One default per trim** (covers S5): `SELECT trim_id, count(*) FROM vehicle_configurations WHERE is_default
GROUP BY 1 HAVING count(*) > 1` returns no rows.
7. **No sentinel rows counted as data** (covers S7): a query listing transmissions with `type='unspecified'` must be
   either empty or explicitly excluded from every catalogue query; today it is neither.

Items 1, 2, 4 and 6 are cheap and can go into the existing `database` job as four SQL assertions. Items 3 and 5 need
a product decision first.

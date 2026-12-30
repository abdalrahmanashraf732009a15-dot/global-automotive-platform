# Phase 8 — migration verification (0006, 0007, 0008)

Branch `chore/migrations-verify`, cut from `origin/feat/vision-phase-a` = `e5693392`.
Every number below comes from a run in this session, not from reading the files.

| Item             | Value                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node             | v22.23.5                                                                                                                                              |
| Migration runner | `node-pg-migrate` 9.0.1 (`-m packages/db/migrations --migration-file-language sql --check-order false`, the same flags as `packages/db` `migrate:up`) |
| Database used    | PGlite 0.6.3 (PostgreSQL compiled to WASM, in-process, throwaway data dir under `/tmp`), served over the ordinary Postgres protocol on `127.0.0.1`    |
| Client           | `psql` 14.24 (client only; no PostgreSQL server is installed in this environment)                                                                     |
| Re-run           | `scripts/verify-migrations.sh` (new in this branch)                                                                                                   |

**What "verified" means here.** The chain was applied, rolled back and queried on a real PostgreSQL engine, but that
engine is PGlite, not a server: no PostgreSQL 16 server and no docker exist in this environment. Every statement below
is therefore "verified on PGlite (Postgres WASM), not on a server". No shared, staging or production database was
touched; the script refuses a `DATABASE_URL` whose host is not local.

## 1. Migration files, by candidate path

| Path                      | Files            |
| ------------------------- | ---------------- |
| `packages/db/migrations`  | 8                |
| `apps/api/migrations`     | directory absent |
| `apps/api/src/migrations` | directory absent |

| #    | File                                      |
| ---- | ----------------------------------------- |
| 0001 | `0001_baseline_v1.3.1.sql`                |
| 0002 | `0002_auth_sessions_and_roles.sql`        |
| 0003 | `0003_spec_block_uniqueness.sql`          |
| 0004 | `0004_s04_enforcement.sql`                |
| 0005 | `0005_s04_fitment_consistency.sql`        |
| 0006 | `0006_vehicle_price_and_acceleration.sql` |
| 0007 | `0007_model_year_nullable.sql`            |
| 0008 | `0008_car_row_uniqueness.sql`             |

Numbers are unique and continuous 0001→0008. The three migrations this phase is about are:

- **0006** adds four nullable columns to `vehicle_configurations` (`price_amount`, `price_currency`, `price_type`,
  `acceleration_0_100_s`) and three check constraints on them. Nothing is backfilled.
- **0007** relaxes `production_years.model_year`, `generations.start_year` and `trims.name` to NULL, and rebuilds
  `uq_production_year` over `coalesce(model_year, 0)` so a generation keeps at most one year-unknown row per market.
- **0008** replaces 0003's spec-block rule: it drops the two spec-block triggers and installs
  `uq_vehicle_config_per_trim` (unique on `vehicle_configurations.trim_id`), so two trims may share a spec block and
  the same car row twice is still refused.

## 2. Dry run

`node-pg-migrate up --dry-run` prints the SQL and applies none of it.

```
> Migrating files:
> - 0001_baseline_v1.3.1
> - 0002_auth_sessions_and_roles
> - 0003_spec_block_uniqueness
> - 0004_s04_enforcement
> - 0005_s04_fitment_consistency
> - 0006_vehicle_price_and_acceleration
> - 0007_model_year_nullable
> - 0008_car_row_uniqueness
### MIGRATION 0001_baseline_v1.3.1 (UP) ###
...
```

8 of 8 planned. After the dry run the database held `pgmigrations` and **no other table**: the SQL was printed, not
executed.

## 3. Apply

`node-pg-migrate up` on the isolated database:

```
### MIGRATION 0001_baseline_v1.3.1 (UP) ###
### MIGRATION 0002_auth_sessions_and_roles (UP) ###
### MIGRATION 0003_spec_block_uniqueness (UP) ###
### MIGRATION 0004_s04_enforcement (UP) ###
### MIGRATION 0005_s04_fitment_consistency (UP) ###
### MIGRATION 0006_vehicle_price_and_acceleration (UP) ###
### MIGRATION 0007_model_year_nullable (UP) ###
### MIGRATION 0008_car_row_uniqueness (UP) ###
```

`select count(*), min(name), max(name) from pgmigrations` → `8 | 0001_baseline_v1.3.1 | 0008_car_row_uniqueness`.
65 public tables after the chain (66 with `pgmigrations`). No error, no warning.

## 4. Rollback of the whole chain

`node-pg-migrate down`, repeated until nothing is left:

| Step | Migration                           | `pgmigrations` rows left |
| ---- | ----------------------------------- | ------------------------ |
| 1    | 0008_car_row_uniqueness             | 7                        |
| 2    | 0007_model_year_nullable            | 6                        |
| 3    | 0006_vehicle_price_and_acceleration | 5                        |
| 4    | 0005_s04_fitment_consistency        | 4                        |
| 5    | 0004_s04_enforcement                | 3                        |
| 6    | 0003_spec_block_uniqueness          | 2                        |
| 7    | 0002_auth_sessions_and_roles        | 1                        |
| 8    | 0001_baseline_v1.3.1                | 0                        |

Every down migration applied, in reverse order, on an empty migrated database. One caveat that belongs to 0008 and is
written in the file itself: on a database that already holds two trims sharing a spec block, 0008's down migration
refuses, because restoring 0003's rule would make that data illegal. The rollback above was measured on an empty
database, which is the only case this environment can produce.

## 5. Per-migration checks

`scripts/verify-migration-000N.mjs` applies the chain up to and including N on its own PGlite instance, compares the
schema before and after, exercises the rule N adds, then runs N's own Down section and compares again.

| Harness                     | Asserts                                                                                                                                                                                                                           | Result |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `verify-migration-0006.mjs` | 4 columns added, 3 constraints added, nothing removed; down restores the byte-for-byte pre-0006 schema; the catalogue projection returns a stored price and sprint time and `null` (not `0`) for the ones a record does not carry | PASS   |
| `verify-migration-0007.mjs` | `model_year`/`start_year`/`trims.name` accept NULL; `coalesce` unique key refuses a second year-unknown row; year 3200 refused; down restores the pre-0007 shape                                                                  | PASS   |
| `verify-migration-0008.mjs` | two trims may share a spec block; the same car row twice is refused; down restores the pre-0008 shape                                                                                                                             | PASS   |

0006 detail from the passing run:

```
columns 0006 added: vehicle_configurations.acceleration_0_100_s numeric null=YES, vehicle_configurations.price_amount numeric null=YES, vehicle_configurations.price_currency character null=YES, vehicle_configurations.price_type text null=YES
columns 0006 removed: 0
constraints 0006 added: vehicle_configurations vehicle_configurations_acceleration_check, vehicle_configurations vehicle_configurations_price_complete_check, vehicle_configurations vehicle_configurations_price_type_check
constraints 0006 removed: 0
after Down Migration, schema identical to before 0006: true
ROLLBACK OK
PROJECTION OK: the figures the record carries come back, the ones it does not are null
```

## 6. Database constraint suite

`packages/db/tests/constraint_tests.sql` run against the migrated database: **84 rows recorded, 84 passed, 0 failed.**

That is 3 short of what the file declares and 3 short of what its wrapper demands, and the shortfall is a finding, not
a pass. See failure 2 below.

## 7. Web e2e

Not run. `apps/web/e2e` is a Playwright suite (Chromium + WebKit) that needs the web app, the API, PostgreSQL and
Redis running; this environment has no repository `node_modules`, no Playwright browsers and no application stack, so
there is no honest result to report. The command CI uses:

```
pnpm --filter @gap/web exec playwright install --with-deps chromium webkit
pnpm --filter @gap/web exec playwright test --project=chromium
```

`scripts/verify-migrations.sh` runs it when `E2E=1` and Playwright is installed, and prints `SKIP` with the reason
otherwise. **Web e2e: unverified.**

## 8. Failures

### Failure 1 — `verify-migration-0006.mjs` failed. Fixed here.

First run, verbatim:

```
FAIL: expected 3 new constraints, got 5
FAIL: 0006 up removed something it should not have
FAIL: schema differs after rollback: +[] -[]
ROLLBACK MISMATCH
```

Cause: the harness applied **every** file in `packages/db/migrations`, and took its "before" snapshot after the last
file older than 0006, so the diff compared the 0005 schema with the 0008 schema. The two extra constraints
(`generations_start_year_check`, `production_years_model_year_check`) are 0007's, and the rollback mismatch is the same
mistake: it ran 0006's down against a database that still had 0007 and 0008 applied. The migration was never wrong;
the harness was written when 0006 was the newest file and was never updated when 0007 and 0008 landed.

Resolved in this branch: the loop now stops at 0006 (`files.filter((name) => name <= NEW)`), which is what the 0007 and
0008 harnesses already did. Re-run output is the passing block in section 5. No assertion was weakened; the harness now
compares the two schemas it meant to compare.

### Failure 2 — the constraint suite is 3 rows short. Open, not fixed.

The suite records 84 rows where the file declares 86 calls and its own header expects 87 (86 calls plus the one row the
partial-index test inserts directly). The three calls that record no row:

```
a different engine_configuration id with the same engine content is rejected (0003)
a second configuration with no dimensions row is rejected (0003)
second config with the same spec block is rejected (0003)
```

Cause: those three assert the rule migration **0003** installed and migration **0008** deliberately removed. 0008's
header says so: "0003 refused two configurations that carried the same spec block … That rule is wrong for how cars are
actually sold." After 0008 the statements are accepted, and `expect_reject_msg` records nothing when a statement is
accepted (its own comment says a removed guard shows up as a shortfall, not a named failure).

Consequence: `packages/db/src/test-constraints.ts` still declares `EXPECTED = 87`, so
`pnpm --filter @gap/db test:constraints`, which the database job in `.github/workflows/ci.yml` runs as `pnpm test:db`,
fails its row-count check on this branch even though every recorded test passes.

Not fixed here, because both fixes change what the suite asserts about the data model and that is not this phase's call:

1. update the three tests to the rule 0008 installs (same spec block across two trims accepted, same car row refused)
   and set `EXPECTED = 84`; or
2. keep the 0003 assertions and make the suite version-aware (skip them when 0008 is applied).

Either way the number in the file's header comment (86 calls, 87 rows) has to change with it.

### Migrations that failed to apply

None. 0006, 0007 and 0008 each applied cleanly, in order, and each rolled back cleanly. No error message to report.

## 9. Not verified

- **A PostgreSQL 16 server.** PGlite is the same engine compiled to WASM, not the server CI uses. Behaviour that
  depends on the server (extensions, `CREATE DATABASE`, parallel DDL, `pg_dump`/`pg_restore`) is outside this run.
- **`pnpm --filter @gap/db test:rollback`, `test:seed`, `test:mutations`, `test:backup-restore`.** All four need a real
  server on `DATABASE_URL` (`createScratchDb` issues `CREATE DATABASE`) and `pg_dump` 16, neither of which exists here.
- **Web e2e** (section 7).
- **Data-level import.** The importer was not run against these migrations; only the schema rules were exercised.
- **Rollback of 0008 on populated data** that contains two trims sharing a spec block (section 4).

## 10. Reproduce

```bash
# isolated database: PGlite from any node_modules that holds @electric-sql/pglite
PGLITE_MODULES_DIR=/path/to/node_modules ./scripts/verify-migrations.sh

# or a local server you own (host must be localhost)
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/gap_verify ./scripts/verify-migrations.sh

# the three per-migration harnesses on their own
node scripts/verify-migration-0006.mjs
node scripts/verify-migration-0007.mjs
node scripts/verify-migration-0008.mjs
```

# ADR-S03: generated database types (PROPOSED)

> **خلاصة عربية:** قرار مقترح بتوليد أنواع قاعدة البيانات بـkysely-codegen: أدلة التشغيل، وحدود الخريطة، وفحص عدد الجداول، وإمكانية التراجع في commit واحد.

Status: PROPOSED - the owner never approved a generator. This choice is
removable in one commit (delete the generated file, the wrapper, the script,
the devDependencies and revert the three service files; no runtime behaviour
depends on it). Date: 2026-12-03.

## Decision

Generate `packages/db/src/generated/db-types.ts` from the real migrated schema
with **kysely-codegen 0.20.0** (MIT). The API keeps typed raw queries with
`pg`; no ORM or query builder enters runtime code. `kysely` (MIT) is a
devDependency used ONLY for its types (`ColumnType`, `Generated`,
`Selectable`) - the generated file imports types from it.

## Evidence from actually running the candidates

- **kysely-codegen 0.20.0** (the tool D-02-04's note names for Stage 03): ran
  against a throwaway migrated database (all migrations applied):
  "Introspected 65 tables and generated src/generated/db-types.ts in ~1.1s"
  (63 schema tables + pgmigrations + the v_content_level_violations view).
  Enums become string-literal unions, no `any` anywhere.
- **schemats 3.0.3**: ran against the same database. Exit code 0 but it wrote
  NO output file and printed nothing (silent no-op on this stack: Node 22,
  pg 8, Postgres 16). Unusable; the package was removed again.
- **pg-to-ts**: not run after the D-02-04-named tool succeeded and schemats
  failed; noted for completeness, not evaluated.

## Type mappings (documented per J3 task 3)

- Postgres enums -> string-literal union types (e.g. `AccountStatus =
"active" | "deleted" | "pending" | "suspended"`).
- `numeric` -> `Numeric = ColumnType<string, number | string, number | string>`:
  reads are **string** (pg returns numeric as text; no precision is lost).
- `jsonb` -> `Json` (a recursive JsonValue type), NOT `any`.
- `timestamptz` -> `Timestamp = ColumnType<Date, Date | string, Date | string>`:
  reads are `Date` (what the pg driver returns). One existing query keeps an
  explicit `created_at::text` cast so the API record keeps its ISO string;
  that override is written next to the cast, not hidden.
- Arrays -> `T[]` (e.g. `text[]` -> `string[]`).
- Columns with defaults/identity -> `Generated<T>`; reads use `Selectable<>`
  which unwraps to `T`.

## Table-count check (J3 task 6) - discrepancy found, reported not hidden

- Live migrated database: **63 schema tables** (62 from v1.3.1 migration 0001
  - auth_sessions from migration 0002) + pgmigrations + 1 view = 65 objects,
    matching the 65 generated interfaces (64 tables + 1 view).
- The order's expectation "64 tables from v1.3.1 plus auth_sessions" (=65
  schema tables) does not match the approved schema: the Stage-01 changelog
  itself records "62 tables" for v1.3.1. Counted with:
  `SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename
<> 'pgmigrations'` on the migrated database. The generated type list matches
  the live database exactly; the order's number was off by two.
- The type-level test covers five key tables: users, auth_sessions,
  asset_licenses, vehicle_configurations and vehicle_models - the schema has
  NO `vehicles` table (the catalogue core is vehicle_configurations +
  vehicle_models), so vehicle_models stands in for the order's "vehicles".

## Determinism and drift

- `pnpm db:types` creates a throwaway database (gap_dbtypes_scratch) on the
  server `DATABASE_URL` points at (default: the docker-compose Postgres),
  migrates it, generates, prints the live counts, drops the scratch database.
- Deterministic: two consecutive runs produce byte-identical output
  (sha256 f64a987c4009fa9ca32fb3ead38c6cd115649aa4bbb68c947cf099f72b82dfd9
  both times on 2026-12-03).
- CI drift check: the database job regenerates and runs
  `git diff --exit-code packages/db/src/generated/db-types.ts`.
- Renaming a column breaks typecheck (proof run with a scratch migration
  renaming users.email, reverted and never committed): errors in
  apps/api/src/users/users.service.ts and the type-level test file.

## Cost / licence

kysely-codegen 0.20.0 MIT, kysely 0.29.9 MIT (types only), expect-type 1.4.0
Apache-2.0 (type-level test assertions, compile-time only). All recorded in
docs/licenses/dependencies-s03.md. No paid service, no account.

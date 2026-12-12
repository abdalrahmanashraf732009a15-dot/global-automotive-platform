# API hardening — measured, not estimated

Branch `perf/api-hardening`, cut from `origin/feat/vision-phase-a`. Target: measure the critical read
endpoints, change the queries where a measurement says the change helps, add a caching policy, and
leave the response shape exactly as it was. Nothing was merged, deployed, tagged or force-pushed.

Three things in the order did not match this repository, and one thing in the repository is broken.
Both are recorded before any number, because they decide what the numbers mean.

## 1. Where the order and the repository disagree

| The order says                                          | The repository has                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Use `@Cache({ ttl: 300 })`                              | No such API exists in NestJS. There is no `@nestjs/cache-manager` dependency here either. The real mechanisms used are HTTP `Cache-Control` headers plus a small in-process cache interceptor (`apps/api/src/common/public-cache.ts`), written with `SetMetadata` + a Nest `Interceptor`. No invented decorator.                                                                                               |
| The queries read `vehicle.price` and `vehicle.pictures` | There is no `vehicle` table and no `pictures` relation. Prices are `vehicle_configurations.price_amount / price_currency / price_type` (migration 0006). Pictures are `vehicle_images` → `media_assets`, gated by an approved licence in `asset_licenses`. The queries use those columns; no column was invented.                                                                                              |
| Measure `scripts/audit-api.ts`                          | The measurement script lives at `apps/api/scripts/audit-api.ts`, because it needs `@gap/api`'s own `autocannon` devDependency and the repo's TypeScript config, neither of which resolves from the root `scripts/` directory. Same script, real path.                                                                                                                                                          |
| Measure against Postgres                                | This sandbox has no Postgres server. A real PostgreSQL engine runs through PGlite over the ordinary Postgres wire protocol (`scripts/dev-db.mjs`, already in the repo for this purpose). It is a real engine, single-connection and single-threaded, so the absolute numbers below are **not** production numbers; the before/after pairs are comparable because engine, data, host and harness are identical. |

## 2. A regression on the base branch, found by measuring

`GET /vehicles/:id` returns **500** on `feat/vision-phase-a` at `e569339`. The detail query selects
`img.storage_key / img.alt_text / img.license_type`, but the `LATERAL` join that defines `img` was only
added to the list query, so the statement does not parse:

```
ERROR:  missing FROM-clause entry for table "img"
LINE 21: img.storage_key AS image_key, img.alt_text AS image_alt, img...
```

Reproduced against a live API process (`500`, `code: INTERNAL_ERROR`) and against the database directly.
The endpoint is covered by `apps/api/test/vehicles.spec.ts` and `contract.spec.ts` with `expect(200)`, so
the `api` job cannot be green on that commit; this is a real break, not a slow query.

It is fixed here, because the critical endpoint could not otherwise be measured at all: the picture join
is now one shared constant used by both the list and the detail read, so the two answer the picture
question the same way. The declared response shape does not change: `imageKey`, `imageAlt` and
`imageIllustrative` are fields `VehicleDetail` already inherits from `VehicleSummary`, and they now
carry values instead of a 500.

## 3. What changed

1. **`GET /vehicles` is one statement in two phases** (`apps/api/src/vehicles/vehicles.service.ts`).
   Phase one selects the page — ids, catalogue order, and the total as a window over the same filtered
   set — touching no picture, no licence and no content-level subquery. Phase two projects the summary
   columns for those rows only. `MATERIALIZED` keeps the planner from inlining the CTE and running the
   lateral join over the whole table again. Effect at 1,200 configurations: the picture lookup and the
   two `EXISTS` subqueries run **20 times instead of 1,200**.
2. **Four partial indexes** (`packages/db/migrations/0009_api_read_indexes.sql`) for the two correlated
   lookups (`vehicle_images`, `vehicle_3d_models`) and the `?year=` filter. No column, constraint,
   trigger or row changes: the content-level rule, the licence gate and the picture policy are
   untouched. The full chain `0001 → 0009` was applied from scratch by `node-pg-migrate` to prove the
   migration is valid.
3. **A cache policy** (`apps/api/src/common/public-cache.ts`, applied with `@Cacheable(30)` on the two
   catalogue routes): `Cache-Control: public, max-age=30, stale-while-revalidate=30`, plus a bounded
   in-process cache whose TTL is `API_CACHE_TTL_SECONDS` (default 10, `0` disables it, capped by the
   route's max-age). `X-Cache: HIT|MISS` on every cached response so a stale answer is visible.
   `/health` is not cacheable and is unchanged.
4. **A measurement script** (`apps/api/scripts/audit-api.ts`): autocannon against a running API, seven
   routes, refuses to print a number if the API is not answering.

Response shape: unchanged. The page the new query returns was diffed against the old query's page on the
same data — same 20 rows, same order, same values (the only extra column is the internal `total_count`,
which is not serialised).

## 4. How the numbers were produced

- Host: 1 vCPU, ~1.9 GB RAM, no GPU. Node v22.23.5.
- Database: PGlite (PostgreSQL compiled to WASM) behind `scripts/dev-db.mjs`, protocol port 55432.
- Data: the 5-vehicle seed is too small to say anything about a query, so a **synthetic scale fixture**
  was loaded on top of the real schema: 40 brands, 300 models, 600 production years, 1,200
  configurations, 516 licensed published pictures, 240 published 3D models. Every row satisfies the
  real triggers and the real licence gate. It is fixture data, not catalogue data, and it is not
  committed.
- Query numbers: `EXPLAIN (ANALYZE, BUFFERS)` on the exact SQL the service builds, captured from the
  compiled service rather than retyped.
- HTTP numbers: `apps/api/scripts/audit-api.ts`, 3 s per route, 1 connection.

## 5. Results — query level

`GET /vehicles` (20 rows, no filter), `EXPLAIN (ANALYZE)` execution time:

| Shape                                                                      | Without 0009 indexes | With 0009 indexes                         |
| -------------------------------------------------------------------------- | -------------------- | ----------------------------------------- |
| before: `count(*)` query                                                   | 13.9 ms              | 6.2 ms                                    |
| before: page query                                                         | 49.9 ms              | 46.2 ms                                   |
| before: **per request** (both queries)                                     | **63.8 ms**          | **52.4 ms**                               |
| after: single query with `count(*) OVER ()` (intermediate shape, rejected) | 51.0 ms              | 52.9 ms                                   |
| after: **two-phase statement (shipped)**                                   | —                    | **24.3 / 26.7 / 28.2 / 31.6 ms** (4 runs) |

`GET /vehicles/:id`:

|              | Before                                             | After                       |
| ------------ | -------------------------------------------------- | --------------------------- |
| detail query | `ERROR: missing FROM-clause entry for table "img"` | 0.42 – 0.97 ms (single row) |

Two honest notes on this table. The window-function-only rewrite (one statement, count riding along,
no `MATERIALIZED` phase split) measured **no improvement** — 51.0 ms against 52.4 ms — because the
lateral join and the two `EXISTS` subqueries still ran once per catalogue row. It was rejected rather
than kept as a plausible-looking change. And the indexes alone bought about 18 %; the phase split is
what bought the rest.

## 6. Results — HTTP level

`apps/api/scripts/audit-api.ts`, 1 connection, 3 s per route, 1,200 configurations.

| Route                          | Before (p50 / p95, req/s) | After, cache off (p50 / p95, req/s) | After, cache on (p50 / p95, req/s) |
| ------------------------------ | ------------------------- | ----------------------------------- | ---------------------------------- |
| `GET /health`                  | 0 / 3 ms, 748             | 1 / 6 ms, 602                       | 1 / 5 ms, 615                      |
| `GET /vehicles`                | 48 / 74 ms, 20            | 18 / 28 ms, 52                      | 0 / 3 ms, 1,127                    |
| `GET /vehicles?take=20&skip=0` | 43 / 49 ms, 23            | 18 / 28 ms, 52                      | 0 / 3 ms, 1,257                    |
| `GET /vehicles?make=<slug>`    | 14 / 28 ms, 64            | 14 / 26 ms, 67                      | 0 / 1 ms, 1,434                    |
| `GET /vehicles?q=perf`         | 52 / 61 ms, 19            | 22 / 27 ms, 43                      | 0 / 1 ms, 1,313                    |
| `GET /vehicles?minLevel=3`     | 80 / 114 ms, 12           | 40 / 50 ms, 24                      | 0 / 2 ms, 1,054                    |
| `GET /vehicles/:id`            | **500 on every request**  | 9 / 21 ms, 92                       | 0 / 2 ms, 1,601                    |

autocannon has no exact p95 bucket; the p95 column is its p97.5 value. `?make=` barely moved because it
returns four rows: there was nothing to save.

One anomaly, reported rather than smoothed: in the cache-off run, three routes recorded **1 non-2xx
request each out of roughly 130**. The cache-on run recorded zero, the earlier baseline run recorded
none at 1 connection, and the access log at `LOG_LEVEL=error` did not keep the status line, so the cause
is **not established**. It is one request, not a pattern, but it is not explained either.

## 7. What this could not measure, and why

- **Production latency.** PGlite is one connection, one thread, no parallel query. Every absolute number
  here is slower than a real PostgreSQL 16 server would be, and the ratio between shapes can differ from
  a server's. No number in this report is a production figure.
- **Concurrency above 1.** The PGlite socket shim serves one connection at a time: a 10-connection run
  produced 2,220 × 503 out of 2,490 requests, which measures the shim, not the API. All HTTP numbers
  here are 1 connection.
- **The API test suite.** `apps/api/test/global-setup.ts` creates a scratch database with
  `CREATE DATABASE`, which the local shim cannot do (`DefineEnum` error). The suite therefore cannot run
  in this sandbox at all; it runs in CI, where the `api` job has a real Postgres service. What was run
  here instead: `pnpm --filter @gap/api typecheck` (clean), `pnpm --filter @gap/api build` (clean), and
  live HTTP against a running process for every route above.
- **CDN or browser caching.** The `Cache-Control` header is set and visible on the wire; whether a proxy
  or a browser honours it was not measured, because there is no CDN in front of this build.
- **Catalogue-scale behaviour.** 1,200 configurations is the fixture. The project target is ≥300 models
  and then thousands of configurations; the shape of the win (per-row work removed) should hold, but the
  exact milliseconds at 10,000 rows were not measured.

## 8. Deliberately not done

- `skip` still has no upper bound (API audit finding B5). Adding `@Max` would make a currently-accepted
  request return 400, which is an API contract change, and this PR is not allowed to make one.
- No materialised `effective_level` column (API audit B4's second half). It changes the schema the
  content-level rule is enforced on, which is a decision for the owner, not a performance tweak.
- No cache invalidation on write. The catalogue is written by the importer and the admin routes, not by
  this process, so the only invalidation is time: at most 10 s of staleness by default, and `X-Cache`
  makes a hit visible.

## 9. How to reproduce

```
# database with the fixture (schema only, no catalogue data)
node scripts/dev-db.mjs /tmp/vision-db 55432
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/postgres pnpm --filter @gap/db migrate:up

# the API, cache off then on
DATABASE_URL=... JWT_ACCESS_SECRET=... API_PORT=4010 API_CACHE_TTL_SECONDS=0 node apps/api/dist/main.js
pnpm --filter @gap/api exec tsx scripts/audit-api.ts --base http://127.0.0.1:4010 --seconds 3 --connections 1
```

# Phase K — measurement: report

Branch `feat/phase-k-analytics`, cut from `main` at **5499487** (perf(lighthouse): enforce five-reading
measurement gate). Nothing was merged, closed or deployed; the branch only opens a pull request.

Status: ready for the owner's review. The decisions in §8 need his word before anything else happens.

## 1. What the order asked for, and what this branch does

| Requirement                                  | Result                                                                                                                                                                                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Measure the ten core events                  | 6 wired on the pages that exist in `main`; 4 declared with their contract, storage and report ready, and **not** wired because the feature they measure does not exist in `main` (search, garage, design creation, share, registration). Named in §3, not faked. |
| Respect privacy, minimum data                | No IP, no user agent, no cookie, no free text, no email, no account id. Enforced in three places: the collector, the API's closed property set, and the table's `CHECK` constraints.                                                                             |
| Document it                                  | `docs/analytics/EVENT-CATALOG.md` — every event, its properties, what is never collected, the identifier design, retention, and how to add an event.                                                                                                             |
| Not duplicated                               | Client `once` key, a per-event uuid, and `UNIQUE (session_hash, event_id)` with `ON CONFLICT DO NOTHING`. A retried batch reports `duplicates` and stores nothing new.                                                                                           |
| No unnecessary personal data                 | Free-text is rejected by shape: a search query cannot even be expressed in the schema (`400 ANALYTICS_PROP_REJECTED`).                                                                                                                                           |
| Aggregatable into reports                    | One SQL function `analytics_report(days, tz)` read by the admin API and by a CLI, so both show the same numbers.                                                                                                                                                 |
| No effect on site performance                | No third-party script. First-load JS: `/[locale]/cars` 120 → 121 kB, `/[locale]/cars/[id]` 107 → 108 kB, shared bundle unchanged at 103 kB. Batched sends, `sendBeacon` on page hide, failures dropped.                                                          |
| No external tracking tool                    | Nothing leaves the origin. The e2e test fails if any page under test makes a single request to a third-party host.                                                                                                                                               |
| No merge / close / deploy                    | None done. One branch, one pull request.                                                                                                                                                                                                                         |
| Re-check what already exists before building | §2.                                                                                                                                                                                                                                                              |

## 2. What already existed at 5499487 (nothing was rebuilt)

- `grep -ri "analytic\|telemetry\|track(" --include=*.ts --include=*.tsx apps packages` → only Lighthouse
  JSON evidence, a Redis throttle store, and a perf script. **No product analytics existed**: no table,
  no endpoint, no collector, no report.
- A `docs/measurements/` folder holds Lighthouse numbers only; it is not product measurement.
- The repo already had: `docs/api/openapi.json` with a contract test that fails on any undocumented or
  unexercised route (updated here), a bundle-budget gate that fails on an unlisted route (updated here),
  and a constraint-test count that is asserted exactly (87 → 98).
- No search UI, no garage/favourites, no build-creation endpoint, no share control, no registration
  route. `POST /auth/login` is the only account entry point, and it is the admin sign-in.

## 3. The ten events

| Event                   | Wired                                                       | Where                                     |
| ----------------------- | ----------------------------------------------------------- | ----------------------------------------- |
| `catalog_view`          | yes                                                         | `CarsBrowser.tsx`                         |
| `filter_applied`        | yes                                                         | `CarsBrowser.tsx` (make badges)           |
| `vehicle_view`          | yes                                                         | `cars/[id]/page.tsx` via `TrackEvent.tsx` |
| `compare_started`       | yes                                                         | `CompareFromParams.tsx`                   |
| `studio_start`          | yes                                                         | `StudioLaunch.tsx` (on launch)            |
| `auth_event` (login)    | yes                                                         | `LoginForm.tsx`                           |
| `search_performed`      | no — no search UI in `main`                                 | contract, storage, report and tests ready |
| `garage_save`           | no — no garage in `main` (PR #81 adds favourites, unmerged) | same                                      |
| `design_created`        | no — no build-creation endpoint in `main`                   | same                                      |
| `share_created`         | no — no share control in `main`                             | same                                      |
| `auth_event` (register) | no — no registration route in `main`                        | same                                      |

## 4. Files

New:

- `packages/db/migrations/0017_analytics_events.sql` — the table, its constraints, `purge_analytics_events()`, `analytics_report()`.
- `packages/db/src/report-analytics.ts` + `analytics:report` script — the CLI report and purge.
- `apps/api/src/analytics/{events,salt,analytics.dto,analytics.service,analytics.controller,analytics.module}.ts`
- `apps/api/src/config/analytics-throttle.ts`
- `apps/api/test/analytics.spec.ts` — 20 tests (14 over real HTTP + 6 on the closed property set).
- `apps/web/src/lib/analytics.ts` — the collector.
- `apps/web/src/components/TrackEvent.tsx`
- `apps/web/src/app/api/analytics/[...path]/route.ts` — the proxy (POST ingest, GET admin report).
- `apps/web/scripts/analytics.test.mjs` — 8 unit tests.
- `apps/web/e2e/analytics.spec.ts` — 2 browser tests on the real path.
- `docs/analytics/EVENT-CATALOG.md`

Changed:

- `apps/api/src/app.module.ts` (module), `apps/api/src/config/env.ts` (four settings + timezone validation), `apps/api/test/helpers.ts`
- `apps/api/test/contract.spec.ts` (exercises the new routes: 202/400/429 and 200/400/401/403)
- `apps/web/src/components/{CarsBrowser,CompareFromParams,StudioLaunch}.tsx`, `apps/web/src/app/[locale]/cars/[id]/page.tsx`, `apps/web/src/app/[locale]/login/LoginForm.tsx`
- `apps/web/bundle-budget.json` (new route baseline, 103 kB), `apps/web/package.json` (unit test)
- `packages/db/tests/constraint_tests.sql` (+11 cases), `packages/db/src/test-constraints.ts` (87 → 98), `packages/db/src/generated/db-types.ts` (regenerated by `db:types`, not by hand), `packages/db/package.json`
- `docs/api/openapi.json` (regenerated by `pnpm --filter @gap/api openapi`)
- `.env.example`

## 5. Tests, and what they actually printed

All of these were run on this branch on 2026-12-08, against a real PostgreSQL 16.16 and a real
`next build` + `next start`. Local CI cannot run the Redis service test (no Redis binary here) and the
compose job (no container engine); hosted CI covers both, and its results are on the pull request.

```
pnpm test:db                     → constraint tests: 98/98 passed (expected 98)
pnpm db:rollback:test            → ROLLBACK TEST PASSED: up, down, up gives an identical schema
pnpm --filter @gap/db test:seed  → PASS (5 seeded, re-seed adds nothing)
cd apps/api && jest --runInBand --coverage (all specs except the Redis one)
                                 → Test Suites: 13 passed, Tests: 121 passed
                                   All files   95.58 stmts / 82.43 branch / 90.16 fn / 96.24 lines
                                   src/analytics 99.47 / 89.65 / 100 / 99.43
apps/web node --test scripts/analytics.test.mjs → 8 pass, 0 fail
next build → check-bundle-budget → 21 routes within baseline + 8 kB
playwright --project=chromium e2e/analytics.spec.ts → 2 passed
playwright --project=chromium e2e/public.spec.ts e2e/admin.spec.ts → 13 passed
```

What the browser test proves, because it drives the built app and reads the real requests:

- `/ar/cars` sends exactly one `catalog_view` with `route: "/ar/cars"`, `result_count`, `filtered: false`.
- Clicking a make badge sends `filter_applied` with that make as the value.
- Opening a car page sends `vehicle_view` with `route: "/ar/cars/[id]"` and a catalogue uuid.
- Pressing launch on the studio sends `studio_start` with a boolean `webgl`.
- Every batch came back **202** from the real API through the real route handler.
- Every event has exactly the seven envelope keys; `sessionId` is one random uuid for the whole visit;
  `route` never contains `?`; no property key is in the personal-data list.
- Signing in sends `auth_event {action: login, result: success}` and the email never appears in it.
- **Zero** requests to any third-party host from any of those pages.

The report, printed from the events that run left in the local database:

```
Window: last 7 day(s), 2026-12-02 to 2026-12-08 (Africa/Cairo). Raw events in window: 13.
2026-12-08 | active sessions 7 | events 13
catalog_view 4 · auth_event 3 · studio_start 2 · vehicle_view 2 · filter_applied 2
Most viewed: 21f7d213-… (2)      Studio: 2 starts, 2 sessions, 0 designs
```

## 6. Design in one paragraph

The browser keeps a random id in `sessionStorage` and sends it with each event; the API never stores
it, only `HMAC(salt(day), sessionId)[0..16]`, where `salt(day)` is derived from a secret and the day,
so the same visitor cannot be followed across days and a database dump cannot be reversed into
sessions. Every property is an int, a boolean, an enum from a fixed list, a catalogue uuid or a
lowercase slug; props are capped at 512 bytes. Unknown event names, unknown properties, full URLs,
query strings, batches over 20 events and reports outside 1..365 days are all rejected rather than
silently trimmed.

## 7. Risks and limits, stated

1. **The four unwired events are unmeasured until their features exist.** Anyone reading the report
   will see `search_performed: 0`, and that means "no search exists", not "nobody searches".
2. **Returning-visitor rate is not available by design.** It needs a stable identifier, which this
   design deliberately does not store. The report returns `available: false` with the reason instead of
   a number that would need one.
3. **Active users are active _sessions_.** One person in two tabs counts twice; the same person
   tomorrow counts as new, by design.
4. **Retention is a function, not a schedule.** `purge_analytics_events(90)` exists and is tested, but
   nothing calls it yet: there is no host to run a cron on. Until it runs, raw events accumulate.
5. **A retry that crosses midnight** gets a new salt and is therefore stored once more. The window is
   one second wide (23:59:59 → 00:00:01) and the cost is one duplicate page view.
6. **The rate limit is per client and in-memory without Redis.** With Redis set, instances share it.
7. **The studio event fires when the viewer is activated**, which is the moment the heavy 3D chunk
   starts loading; a visitor who presses launch and leaves before the model appears is counted.
8. **Nothing here is a substitute for a real analytics product.** It answers the ten questions in the
   order and nothing else; a funnel over arbitrary steps would need schema work.

## 8. Needs the owner's decision

1. Merge or not (no merge was done, as instructed).
2. Whether a returning-visitor metric is worth a stable identifier. Privacy trade-off, his call.
3. Where the 90-day purge runs (a cron on the API host, a scheduled job, or manual).
4. Whether an internal `/admin/analytics` page should exist: the numbers are available through the CLI
   and the admin API today, and a new admin screen is a design change, which is his to approve.

## 9. Out of scope, found while working (not touched)

| Finding                                                                                   | Severity | Impact                                                                                            | Recommendation                                                        |
| ----------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `main` has no search, garage, design-creation, share or registration flow                 | Medium   | Four of the ten events cannot be measured yet, and the product is missing those journeys entirely | Track them as their own phases; the instrumentation is ready for them |
| PR #81 (favourites) is unmerged and would be the garage                                   | Low      | Garage measurement waits on it                                                                    | Merge decision is the owner's                                         |
| No scheduled job infrastructure anywhere in the repo                                      | Low      | Retention, purges and any nightly report have nowhere to run                                      | Decide hosting before Phase K data grows                              |
| The admin area has no analytics screen                                                    | Low      | The owner sees numbers through a CLI today                                                        | Owner's design call (§8.4)                                            |
| `apps/api/test/rate-limit-redis.spec.ts` needs a real Redis; the local gate cannot run it | Low      | One spec is only covered by hosted CI                                                             | Documented in `tools/ci/local-gate.sh` already                        |

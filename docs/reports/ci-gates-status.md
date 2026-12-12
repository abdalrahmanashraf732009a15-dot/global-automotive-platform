# CI gates on `feat/vision-phase-a`: what runs, what is red, and why

Base: `feat/vision-phase-a` at `e569339`. Branch measured: `chore/ci-gates` (this PR).
Measured: 12 December 2026, locally.

## Read this first: no GitHub Actions result exists

The account's included Actions allowance is used up until the January reset, so **no job in this
report ran on GitHub**. Nothing here is a hosted CI result and nothing here is a promise about one.
Every state below is a local run of the same command, with the same tool versions, against a local
PostgreSQL 16.16 server. Hosted CI is deferred until the allowance is available; when it is, this
table is what the first run should be compared against.

Local environment: Node 22.23.5, pnpm 10.9.0, PostgreSQL 16.16, no Redis, no Docker, no Chrome.
Those three absences decide which jobs could be measured (see the table).

## The order's assumptions, checked against the repo

| Assumed                                           | Actual                                                                                                                                                                                                                                                |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/verify.yml` exists             | There is exactly one workflow, `.github/workflows/ci.yml`, with 8 jobs. There is no `verify.yml`, so nothing was duplicated: the missing gates went into the jobs that own them.                                                                      |
| `pnpm --filter @gap/api test:db`                  | No such command. `test:db` lives in the root package and runs `pnpm --filter @gap/db test:constraints`. `@gap/api` has no `test:db` script.                                                                                                           |
| `pnpm verify` is the whole gate set               | `verify` = `lint && format:check && typecheck && test && check:contrast && check:licenses`. It does not run the dataset gates, the database gates, the build, the bundle budget, axe, Lighthouse, e2e or compose. A green `verify` is not a green CI. |
| `bundle-budget` is red on `/[locale]` by decision | Confirmed as a declared red, not measured here (a full Next build needs a served API and more machine than this box). `/[locale]` baseline is 106 kB with an 8 kB allowance, so the gate fails above 114 kB. Left exactly as it is.                   |

## The 8 jobs, measured

| Job                                                       | Gates it runs                                                                                                                                                                    | State now                              | Why red                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Program or old debt                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quality` — Lint, format, types                           | LOD budgets, real-device bundle check, lint, format, typecheck, licences, asset manifest, bidi, phase, i18n + unit + phase + i18n-render tests, **contrast (new)**, `pnpm audit` | Green, with the audit advisory visible | Nothing. Every step passes locally: LOD budgets within tolerance, real-device `app.js` sha256 `36043856…59bf`, 130 asset files all in the licence table, manifest regenerates with no diff, 25 contrast pairings pass.                                                                                                                                                                                                                                                                                                                | —                                                                                                                                                                                                                                                                                                                             |
| `dataset` — Dataset invariants                            | validate, invariants, quality self-test, quality, row counts, row-count negative tests, dedupe, export drift                                                                     | Green                                  | Nothing. 35 models, 82 rows, 1318 values, 0 without a source; quality 0 errors / 11 review items; row counts 148 → 139 → 91 → 99 → 82 match the committed baseline; 3/3 negative cases; export regenerates with no drift.                                                                                                                                                                                                                                                                                                             | —                                                                                                                                                                                                                                                                                                                             |
| `database` — migrations, constraint tests, rollback, seed | `test:db`, **`test:mutations` (new)**, rollback, seed, backup/restore, `db:types` drift                                                                                          | **Red — three separate causes**        | 1) `test:db`: `84/84 passed (expected 87)` — three declared tests from migration 0003 produce no result row, i.e. the spec-block uniqueness guards they exercise are gone. 2) `test:mutations`: `84/84 (expected 87)`, same three. 3) `db:types`: the committed `packages/db/src/generated/db-types.ts` is stale — regenerating it makes `start_year`, `model_year` and `trims.name` nullable, which migration 0007 already declared. Rollback passes (65 tables, fingerprint `f7c3c2325217e084`, up/down/up identical), seed passes. | **Program, phase A.** On `main` the same two suites pass 87/87, so both came in with this sprint's migrations (0003 guards lost around 0008; types not regenerated after 0007). The 0003 question is an open owner decision — fix the tests or restore the triggers — so nothing here was "fixed" by editing a test.          |
| `api` — API tests, 80 % coverage gate                     | `pnpm --filter @gap/api test`                                                                                                                                                    | **Red**                                | 3 of 13 suites, 15 of 112 tests. (a) `contract.spec.ts`: `docs/api/openapi.json` is stale — the new `VehicleDetail` fields (`acceleration0To100`, `cylinders`, …) were never regenerated into it. (b) `vehicles.spec.ts` and `media-upload.spec.ts`: `error: missing FROM-clause entry for table "img"` → `GET /vehicles/:id` answers 500, and every test that reads a detail row fails with it.                                                                                                                                      | **Program, phase A.** `one()` builds its select from `SUMMARY_COLUMNS`, which names `img.*`, but the detail query lists its joins by hand and never adds the `img` lateral that `SUMMARY_JOINS` adds. Introduced by `3b6c719`. `main`'s suite is green (111 passed, 1 skipped), so this is a sprint regression, not old debt. |
| `web-build` — Web + Storybook build, bundle budget        | build, bundle budget, route-size summary, storybook                                                                                                                              | Not measured here                      | A full `next build` needs a served API and a build budget this box cannot give it.                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Bundle budget on `/[locale]` stays red by the declared decision. Nothing in this PR touches it.                                                                                                                                                                                                                               |
| `a11y-lighthouse` — axe + Lighthouse                      | axe on app and Storybook, Lighthouse mobile median                                                                                                                               | Not measured here                      | Needs a Chrome binary and a built, served app.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                             |
| `admin-e2e` — Playwright                                  | Chromium + WebKit e2e, axe, 3D timing (non-blocking)                                                                                                                             | Not measured here                      | Needs Playwright browsers and a built, served app.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                                                                             |
| `compose` — docker compose                                | compose up, connection test, migrations, seed                                                                                                                                    | Not measured here                      | No Docker in this box.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | —                                                                                                                                                                                                                                                                                                                             |

## What this PR changes in the workflow

1. `quality`: adds `pnpm check:contrast`. `pnpm verify` has run this locally for a while; CI never
   did, so a token-contrast regression passed every hosted job.
2. `database`: adds `pnpm --filter @gap/db test:mutations`. The job ran the constraint tests and the
   rollback test only, so a trigger that stopped enforcing anything stayed green. This step is red
   today for the same three missing 0003 guards, and stays red until that decision lands.
3. `quality`: the `pnpm audit --prod` step carried both `continue-on-error: true` and `|| true`, so
   it was green even when the command crashed. The `|| true` is gone; the step still does not fail
   the job (advisory policy, unchanged) but it now reports its real exit code. Today: 8 advisories,
   6 moderate, 2 high.
4. Every job gets `timeout-minutes` (15 / 15 / 30 / 20 / 30 / 30 / 45 / 20). The default is 360, so a
   hung browser install could hold a runner for six hours; a hang is now a red job with logs.

## What was deliberately not changed

- **`cancel-in-progress: true` (C1 in the phase-6 audit).** A second push to the same branch cancels
  the two four-minute jobs, so the browser gates can finish on a SHA that is not HEAD, and GitHub
  shows that as a grey `cancelled`. The fix is one `concurrency` block per heavy job, and it _spends
  more runner-minutes_ — a cost decision for the owner, not a gate change to make quietly. Left as
  found, recorded here.
- **`test:layout` (`apps/web/scripts/layout-bounds.mjs`).** A real gate in the repo that CI does not
  run. It needs a served app (`BASE`) and a Chrome path, and it was not verified in this environment,
  so wiring it blind would have risked a red from machine noise. The honest place for it is
  `admin-e2e`, after the "Start web and wait" step, with `CHROME_PATH` pointed at the runner's Chrome.
- **The three reds themselves.** Each belongs to a different stream (0003 guards, 0007 types, the
  `img` lateral, the OpenAPI artifact), and two of them wait on an owner decision. A CI PR that
  quietly rewrites the tests it just turned on would defeat the point of turning them on.

## The `pnpm verify` run

Command: `DATABASE_URL=postgresql://… pnpm verify` on `chore/ci-gates`.

Result: **exit 1**, at `pnpm test`.

```
> global-automotive-platform@0.2.0 verify
> pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm check:contrast && pnpm check:licenses

lint         exit 0   (4 s)
format:check exit 0   (11 s)
typecheck    exit 0   (16 s)
test         exit 1   apps/api: Test Suites: 3 failed, 10 passed, 13 total
                      Tests: 15 failed, 1 skipped, 96 passed, 112 total
check:contrast  not reached in this run; run on its own: exit 0, 25 pairings pass
check:licenses  not reached in this run; run on its own: exit 0, 130 asset files
```

The raw log is attached to the delivery. It is one unedited capture: 867 lines, ending in
`ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL @gap/api@0.2.0 test`.

## How to reproduce

```bash
git checkout chore/ci-gates
pnpm install --frozen-lockfile
# any PostgreSQL 16 server; the API test setup creates and migrates its own scratch database
export DATABASE_URL=postgresql://gap@127.0.0.1:5432/gap_dev
pnpm verify                                     # exit 1 today, see above
pnpm test:db                                    # exit 1: 84/84, expected 87
pnpm --filter @gap/db test:mutations            # exit 1: 84/84, expected 87
pnpm --filter @gap/db test:rollback             # exit 0
pnpm --filter @gap/db test:seed                 # exit 0
pnpm db:types && git diff --exit-code packages/db/src/generated/db-types.ts   # exit 1 today
python3 tools/dataset/validate.py --baseline && python3 tools/dataset/invariants.py \
  && python3 tools/dataset/quality.py && python3 tools/dataset/rowcounts.py --check \
  && python3 tools/dataset/dedupe.py --check    # all exit 0
```

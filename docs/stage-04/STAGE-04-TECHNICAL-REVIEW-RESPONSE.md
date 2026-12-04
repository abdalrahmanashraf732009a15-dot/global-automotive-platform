# Stage 04 technical review: response

Status: **NOT APPROVED.** This document answers the owner's review of 4 December 2026. Acceptance is the owner's decision alone. Nothing here is tagged, and nothing was merged to `main` for this review.

Base of everything below: `main` at `0d0e84a5b5af833ad797f92a5a97e5db5f879a25` (the tip when the review arrived).

How to read the labels used throughout:

- **PROVEN**: reproduced by a command whose output is quoted, or by a CI run on the exact commit named.
- **UNVERIFIED**: not checked, or checked and inconclusive. Never read it as a pass.
- **EMULATED**: produced by headless Chrome with software rendering, or by Playwright's Linux browsers. Not a real-device result.
- **OPEN**: waiting on the owner, or not done yet.
- **NOT MEASURED**: the thing was not measured at all.

## Summary of what changed

Five pull requests, all open, none merged, each one thing:

| #   | What                                             | Branch                     | Latest head | CI on that head                                              |
| --- | ------------------------------------------------ | -------------------------- | ----------- | ------------------------------------------------------------ |
| 25  | Real-device 3D measurement page                  | `feat/real-device-measure` | `2f3d2f5`   | green on `67ae019` (run 47343865562); `2f3d2f5` not read yet |
| 26  | Dependency audit: 37 advisories down to 11       | `fix/deps-audit`           | `0a5cadc`   | green (run 47346971199, **re-run** of the same code)         |
| 27  | Response and error schemas for all 16 operations | `feat/api-contracts`       | `a496449`   | first run red on one flaky e2e; re-run pending               |
| 28  | Playwright WebKit project                        | `feat/webkit`              | `88d30aa`   | red: 3 WebKit-only failures, causes below                    |
| 29  | Backup and restore test on PostgreSQL 16         | `test/backup-restore`      | `4fc316b`   | green (run 47347307465)                                      |

No tag exists. `v0.2.0` was not created, per "Nothing is tagged until I say so."

## 1. Dependency security

**Done.** Full report in the repository at `docs/security/DEPENDENCY-AUDIT-2026-12-04.md` (PR #26).

Measured with `pnpm audit --json` on this repository:

|                         | Critical | High | Moderate | Low | Advisories |
| ----------------------- | -------- | ---- | -------- | --- | ---------- |
| Before (`main` 0d0e84a) | 0        | 9    | 27       | 1   | 33         |
| After (PR #26)          | 0        | 2    | 9        | 0   | 8          |

Every one of the 33 original advisories is listed in that document with its GHSA id, affected package, installed version, vulnerable range, patched range and dependency path.

Five bumps, no `overrides`, no `resolutions`:

| Package                          | From    | To      | Cleared                                                                                       |
| -------------------------------- | ------- | ------- | --------------------------------------------------------------------------------------------- |
| `vite` (packages/ui, dev)        | ^5.4.0  | ^6.4.4  | 1 high, 6 moderate, 1 low, plus the `esbuild` advisory                                        |
| `lighthouse` (apps/web, dev)     | ^12.2.0 | ^13.7.0 | `basic-ftp`, `zod`, the `@opentelemetry/*` chain                                              |
| `puppeteer-core` (apps/web, dev) | ^23.0.0 | ^26.0.0 | `extract-zip` (two highs; no patched `extract-zip` exists, the new version no longer uses it) |
| `next-intl` (apps/web)           | ^3.26.0 | ^4.9.2  | 2 moderate (no patched 3.x)                                                                   |
| `node-pg-migrate` (packages/db)  | ^7.9.0  | ^8.0.4  | `glob` high (needs >= 11.1.0)                                                                 |

Checks: typecheck, lint, format, the web build and the full API suite were run locally on the bumped tree. CI run 47346971199 (head `0a5cadc`) is green on all seven jobs: lint, database, API, web build, axe and Lighthouse, docker compose, admin e2e.

**Still open, accepted risk, with the reason recorded:**

- **postcss 8.4.31 inside `next` (2 high, 2 moderate).** `next` pins its own postcss. Checked against the registry: `next@15.5.29`, the newest 15.x, still pins 8.4.31. The only route to a patched copy is `next` 16, a framework major (React and App Router behaviour). Whether our own CSS can trigger the advisory is **UNVERIFIED**. Recommendation: plan `next` 16 as its own stage with its own tests, not inside a security pass.
- **glob and minimatch in development tools (2 moderate glob, 2 moderate minimatch).** Paths: `@gltf-transform/cli` (model build tool), `jest` (tests), `node-pg-migrate` (migrations CLI). These read patterns we write ourselves and never run in the deployed site or API. The patched versions need a major bump of the tool that bundles them, and no current release of those tools declares one.

No database file was edited. No migration was changed.

## 2. API contracts

**Done.** PR #27. `docs/api/openapi.json` is generated from the code (`pnpm --filter @gap/api openapi`).

Found first: the earlier report's "6 of 16 operations have a response schema" was too generous. `MeResponse` and `HealthResponse` were documented as **empty objects** (no properties at all), so only 4 of 16 operations had a usable success schema.

Added:

- Response DTOs for the 10 operations that had none: admin user list, admin user detail, set roles, revoke sessions, moderation list, moderation action, media upload, licence read, licence revoke, and real properties for `MeResponse` and `HealthResponse`.
- A shared `ErrorResponse` schema (`statusCode`, `code`, `message`, `requestId`, `timestamp`, optional `details`) documented on every route that can fail, with the applicable statuses: 400, 401, 403, 404, 429, 503. `/health` documents its 503 (database unreachable). `/auth/logout` documents its 204 with no body.
- Request-body schemas for `SetRolesDto` and `ModerationActionDto`, which were also empty.

The contract tests (`apps/api/test/contract.spec.ts`) now do more than check status codes:

1. Every success body is validated against a **closed** schema: an object schema is treated as `additionalProperties: false`, so a field the code returns but the document does not list fails the test. Proven by mutation: adding one extra field to the set-roles response made the test fail with "must NOT have additional properties"; the change was reverted.
2. `uuid` and `date-time` formats are validated for real (ajv ships no formats; both are registered).
3. Every documented error status is produced by the **real API** and its body validated: 400/401/403/404 on the admin, moderation and media routes, 401 on refresh and `/users/me`, 404 on `/users/me` for an account that is no longer active, 400 and 404 on vehicles, and 429 from the login throttle.
4. The suite fails if any documented response has no schema, and fails if any documented response was never exercised. One status is deliberately not triggered: `GET /health 503`, which needs the database down; it is listed in the test as the single exception.

Local result on PostgreSQL 16.4: contract spec 5 of 5 passing; full API suite 75 passed, 1 skipped; coverage 96.31% statements, 83.87% branches, 89.7% functions, 97.19% lines (gate 80%).

CI on `fd68568` was red on one e2e test unrelated to this change (the studio memory-leak test, see point 6). An empty commit `a496449` re-ran the identical code; result pending at the time of writing.

## 3. Real-device 3D performance

**Built. No real-device number yet. Nothing here is a real-device result.**

Page: PR #25, `tools/real-device/` (source) and `apps/web/public/real-device/` (served copy). A hosted copy that opens from a link, for a phone with no build step: https://files.instinct.com/cmflaye665r8-real-device-3d-measurement (File revision `filerevision-01M90N8RYESMT9QXXX2CRK70CC`, access anyone with the link; models are CC-BY, nothing private, nothing sent anywhere).

What one run records: first-load TTFV and a TTI proxy (5 consecutive frames of 50 ms or less after the first frame), FPS per LOD (12 s orbit at each of the three coupe LODs), four model switches, five wheel swaps, six colour changes, JS heap via `performance.memory`, geometry and texture counts, and device information. GPU memory is **NOT MEASURED** (no portable API).

What the page refuses to do: it prints "REAL DEVICE" only on an Android phone browser with a non-software GPU. Everywhere else it prints "NOT A REAL-DEVICE RESULT" in red, and the result is stored with `realDevice: false`.

Testing so far: headless Chrome with software rendering only, which correctly printed "NOT A REAL-DEVICE RESULT". Those numbers are EMULATED and are not quoted anywhere as a result.

**OPEN: the owner's own phone did not produce a run.** He tapped Start and nothing happened. The diagnostic version now live prints, on screen, the loading state, a WebGL probe with the renderer string, "Start tapped" the moment the handler is entered, and any uncaught error as plain text. The most likely cause, **UNVERIFIED**: the 7.3 MB page script is injected after the page is painted, and on a phone it can take several seconds to parse, during which the button has no handler. An empty 3D area before Start is normal: the canvas is created inside the handler.

There is **no** measurement without WebGL. If the probe reports a null context, the device or that browser setting cannot produce the number, and that is the honest answer.

**OPEN: LOD policy.** No final LOD policy is set and none will be set from EMULATED numbers.

## 4. Browser compatibility

**Partly done.** PR #28 runs the existing e2e suite on Playwright WebKit as a separate CI step, so a WebKit difference cannot hide inside a Chromium result.

CI run 47347099882: Chromium passed. WebKit: 26 passed, 3 failed.

| Test                                                   | Result on WebKit                                                  | What it is                                                                                                                              |
| ------------------------------------------------------ | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `public.spec.ts` login sets an HttpOnly refresh cookie | FAILED: `gap_rt` not present in the browser context after login   | Real engine difference, cause **UNVERIFIED**. `COOKIE_SECURE=false` is already set in CI, so "Secure over http" is not the explanation. |
| `admin.spec.ts` admin flow                             | FAILED: dashboard heading `لوحة التحكم` never appears after login | Most likely the same cause as the cookie (not proven). The admin console is **UNVERIFIED** on WebKit.                                   |
| `studio-fallback.spec.ts` WebGL disabled               | FAILED at launch: `Unknown option --disable-webgl`                | Test-tool limitation: that flag is Chromium-only. Needs a WebKit-compatible way to disable WebGL (init script overriding `getContext`). |

The other 26 WebKit checks passed: AR and EN home, RTL and LTR, cars list and detail, language switch, keyboard navigation, 404, the studio memory test, LOD policy, and the axe pages.

What is still **UNVERIFIED**: real Safari and real iOS. Playwright's WebKit is a Linux build. It shows engine behaviour, not Safari on a phone. No iPhone was used.

Nothing was removed, skipped or marked expected-failure to get this result.

## 5. Legacy pull requests #9 to #12

**Done, by content comparison against `main` 0d0e84a5.** Method: merge-base of each branch with `main`, then for every file the branch changed, compare the blob with `main`.

| Branch                 | PR  | Commits not on main      | Files                                                                     | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | --- | ------------------------ | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci/pipeline`          | #9  | 2 (`3a0679f`, `1b53eaa`) | `SECURITY.md`, `CONTRIBUTING.md`, `README.md`, `.github/workflows/ci.yml` | `SECURITY.md` byte-identical. `CONTRIBUTING.md` is a superset on main (0 lines removed). `README.md` was rewritten later: the old stage-2 status table and "not built yet" notes are gone because they are outdated, replaced by an updated table. `ci.yml` differs by 3 lines: the push trigger is now `[main, fix/stage-02-1]`, the Database job is renamed "... in postgres:16 container", and the coverage artifact line is reformatted (same `api-coverage` name and path, now with `retention-days: 30`). Main adds the LOD budget check, the licence check, a non-blocking audit, the db-types drift check and a Redis service. |
| `feat/web-foundation`  | #10 | 1                        | `ci.yml`                                                                  | Same 3-line difference. Its real content arrived through the #13 chain and later merges.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `feat/3d-spike`        | #11 | 1                        | `ci.yml`                                                                  | Same.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `docs/stage-02-report` | #12 | 1                        | `ci.yml`                                                                  | Same.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

**No important change is missing.** None of the four is an ancestor of `main` (their histories were not merged directly), so equivalence is by content, as shown. The old heads were not re-run. All four stay closed, per the owner's 2:59 instruction.

## 6. Operational verification

- **Backup and restore on PostgreSQL 16: PROVEN.** PR #29 adds `packages/db/src/test-backup-restore.ts`, run in the Database CI job with `postgresql-client-16`. It migrates and seeds a scratch database, `pg_dump --format=custom`, `pg_restore` into an empty database, then compares a schema fingerprint (columns, constraints, indexes, triggers, function bodies) and, for every table, the row count and a hash of the content. Local run: server 16.4, pg_dump 16.2, 63 tables, 82 rows, identical after restore. Negative check: with the system pg_dump 14.24 against the 16.4 server the test fails loudly, which is exactly the earlier failure this replaces. One detail: `customization_options.ck_option_type_values` is printed by PostgreSQL in a different cast form after restore with the same predicate, so CHECK constraints are compared by name and validated flag; every other constraint is compared in full.
- **Windows and Mac: NOT TESTED.** No step was run on either, and no claim is made.
- **Netlify preview: UNVERIFIED.** The site returns 401 to this environment (the owner's login wall), so the deploy was not exercised. The deploy branch is `deploy/static-preview`.
- **Arabic Lighthouse flake: OPEN.** Earlier failure: run 47187301252, `/ar` median performance 0.890 against the 0.9 gate, head `1bf4cb46`. The gate is a median of 3 and was not touched. Investigation and numbers are being written up separately.
- **Stage 04 dataset (`data/s04-canonical-dataset`, 10 commits, 64 files): reviewed, NOT merged, NOT wired into the site.** Contents: 29 models, 93 variants, 1296 field values. `tools/dataset/verify.py` passes: 1296 of 1296 values carry a source URL, retrieval date and page evidence. Sources are eight official brand or importer sites. Findings:
  1. Coverage is **45.0%** of possible fields (1296 of 2883). Some fields are near-empty: acceleration 1 of 93 variants, split torque 1 of 93.
  2. `data/NEEDS-SECOND-SOURCE.md` lists 27 values as "not published until an independent second source agrees", but those values are **still present** in the model JSON files (example: the Lexus ES 350 trims carry `displacement_l = 2.5` while the trim name implies 3.5 L). The hold-back rule is described, not enforced. The validator behind the list is a median heuristic, so some flagged values may well be correct (the Hilux 4.0 L rows, for instance); each needs a human decision rather than a silent delete.
  3. `prettier --check` fails on 17 files in the branch, so merging as it stands would turn the Lint job red.
  4. Reuse rights: the README says sites with restrictive terms were left out. Each site's terms were **not** verified here. **UNVERIFIED**, and an owner decision before any publishing.
  5. The dataset is not linked to the five seeded cars or to the database schema.

## 7. Final review

This document. The seven points above are answered in order, each with what was done, how it was proven, and what remains.

## What is still open

| Item                                                      | State                                       | Owner or agent                  |
| --------------------------------------------------------- | ------------------------------------------- | ------------------------------- |
| Real-device measurement number                            | OPEN: diagnostic page live, no real run yet | owner (run it)                  |
| LOD policy                                                | OPEN: waits on the real number              | owner                           |
| `next` 16 upgrade to clear the postcss advisories         | OPEN: recommended as its own stage          | owner decides                   |
| WebKit cookie and admin-console failures                  | OPEN: cause being investigated              | agent                           |
| Arabic Lighthouse flake                                   | OPEN: investigation in progress             | agent                           |
| Stage 04 dataset hold-back rule, formatting, reuse rights | OPEN: fixes in progress, no merge           | agent, owner decides on rights  |
| Windows and Mac verification                              | NOT DONE                                    | needs a machine of each         |
| Netlify preview verification                              | UNVERIFIED: behind the owner's login        | owner, or a deploy he can share |
| Tag `v0.2.0`                                              | NOT CREATED, waiting for the owner's word   | owner                           |
| Stage acceptance                                          | NOT APPROVED                                | owner                           |

## What was not done, on purpose

- No test was deleted, skipped or weakened, and no CI gate was lowered or made non-blocking.
- No database file was edited outside the migrations system; no migration was changed.
- No `overrides` or `resolutions` were added to force a dependency version.
- Nothing was tagged.
- No new stage was started.
- No emulated number is presented as a real-device result.

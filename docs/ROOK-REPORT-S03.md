# Stage 03 completion report (J1-J7)

> **خلاصة عربية:** تقرير إتمام المرحلة 03 (J1–J7): كومة الـPRs، وكيف تتحقق من كل ادعاء، ومهام الخطوط والحدود وقاعدة البيانات والصور والإدارة والاستوديو والضمان.

Date: 2026-12-04. Branch: `feat/s03-j7-assurance`. **Status: NOT APPROVED — only the owner can approve a stage.**

This report covers the seven jobs of the Stage 03 master order, in the order's own
blocks. Every claim below has a command, a file, a route or a CI run behind it, so it
can be checked without reading any chat.

## PR stack

Each job is one branch and one PR, stacked (a job's base is the previous job's head).
Nothing is merged into `main`; no PR is closed, reopened or force-pushed.

| Job | Branch                    | PR                                                                                   | Head      | Base      | CI (all jobs green)                                                                                   |
| --- | ------------------------- | ------------------------------------------------------------------------------------ | --------- | --------- | ----------------------------------------------------------------------------------------------------- |
| J1  | `feat/s03-j1-fonts-gates` | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/14 | `14be748` | `3781449` | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47184512286 |
| J2  | `feat/s03-j2-ratelimit`   | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/15 | `101a9ba` | `14be748` | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47188739595 |
| J3  | `feat/s03-j3-db-types`    | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/16 | `d047838` | `101a9ba` | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47192481247 |
| J4  | `feat/s03-j4-media`       | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/17 | `7f1adb8` | `d047838` | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47198765135 |
| J5  | `feat/s03-j5-admin`       | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/18 | `076b7bd` | `7f1adb8` | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47204371819 |
| J6  | `feat/s03-j6-3d-harness`  | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/19 | `4c83383` | `076b7bd` | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47209605420 |
| J7  | `feat/s03-j7-assurance`   | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/20 | this PR   | `4c83383` | see the PR's CI section                                                                               |

## How to check this report

```bash
git checkout feat/s03-j7-assurance
pnpm install --frozen-lockfile
pnpm verify                                  # lint, format, types, tests, licence gate
pnpm --filter @gap/api test                  # API suite incl. contract + security
pnpm --filter @gap/web exec playwright test  # e2e; needs API + web running (docs/ops/local-setup.md)
node tools/3d/verify-lods.mjs                # 3D triangle/size budgets
pnpm check:licenses                          # every asset has a licence record
```

---

## J1 — self-hosted fonts and CI quality gates

**Built.** Barlow Condensed 600/700 (the weights named in the UI tokens) self-hosted
from `@fontsource/barlow-condensed` with the OFL licence copied to
`docs/licenses/BarlowCondensed-OFL.txt`; CI quality gates (lint, format, typecheck,
licence gate) wired so a violation fails the build. The primary button colour is
`#1F57E0`, declared in `packages/config/src/color_palette.json` (`blue-hover`) and
used by `packages/ui/src/tokens.css` (`.gap-btn { background: var(--gap-blue-hover) }`).

**Proof.** `docs/licenses/dependencies-s03.md`, `pnpm check:licenses` green, font
faces in `apps/web/src/app/globals.css`, CI run above. Measured with a puppeteer
request log on `/ar` and `/en`: **201,788 font bytes requested on Home** (Cairo 103,984

- Inter 67,572 + SpaceGrotesk 30,232 woff2; Barlow Condensed 22,308 + 22,444 ships but
  Home does not request it), and **zero requests to any external font host** - every font
  request goes to same-origin `/fonts/*.woff2`, with 0 references to
  `fonts.googleapis.com` or `fonts.gstatic.com` in the source or the `.next` output.
  Screenshots, committed: `docs/screenshots/s03/j1-home-ar-390.png`,
  `j1-home-ar-1280.png`, `j1-home-en-390.png`, `j1-home-en-1280.png`.

## J2 — Redis-backed rate limit and proxy settings

**Built.** Shared rate-limit store on Redis (ioredis) with a per-route policy: public
read routes fail **open** and `/auth/*` fails **closed** when the store is unreachable,
controlled by `RATE_LIMIT_ON_STORE_ERROR=open|closed`, with a structured log line and
a counter on each fallback. `TRUST_PROXY_HOPS` 0..5 is validated and warns in
production when it is 0.

**Proof.** `apps/api/src/config/env.ts`, `apps/api/test/rate-limit-redis.spec.ts`,
`docs/api/rate-limit.md`.

## J3 — generated database types

**Built.** TypeScript row types generated from the migrated schema with
`kysely-codegen`; the schema stays the single source of truth and drift fails the
typecheck. Decision record: `docs/adr/ADR-S03-db-types.md` (PROPOSED).

**Proof.** `packages/db/src/generated/db-types.ts` (generated by
`packages/db/src/gen-types.ts`, `pnpm db:types`), the type-level test
`packages/db/src/generated/db-types.test-d.ts`, and the CI step
`git diff --exit-code packages/db/src/generated/db-types.ts`
(`.github/workflows/ci.yml` line 58), which fails the build when the committed types
drift from the schema.

## J4 — media upload with licence evidence

**Built.** `POST /media` (multipart: image + evidence PDF/image + licence fields),
server-side decode with `sharp`, EXIF/GPS stripped (proved by a fixture carrying EXIF
GPS), WebP re-encode and responsive sizes, a licence record per asset, a moderation
queue entry, `GET /media/:id/licence`, `PATCH /media/:id/licence/revoke`. An image is
public only while its licence is approved.

The 10 MB cap is enforced twice: the multipart parser refuses an oversized part while
it is being read (`limits.fileSize` on `FileFieldsInterceptor`, default
`MEDIA_MAX_BYTES_DEFAULT` in `apps/api/src/config/env.ts`), and the service keeps its own
check for a raised `MEDIA_MAX_BYTES`.

**Proof.** `apps/api/src/media/`, `apps/api/test/media-upload.spec.ts` (guard matrix,
EXIF strip, public/revoke behaviour, level drop, and a 10 MB + 1 byte upload that must
come back 413 before it is buffered).

## J5 — admin console

**Built.** Users section (list, detail, role change via `PATCH /admin/users/:id/roles`,
session revoke via `POST /admin/users/:id/sessions/revoke`, both audited) and a
moderation section (posts and comments, status transitions with a required reason,
audited). Arabic RTL and English, axe-clean, screenshots in
`docs/screenshots/s03/admin/`.

**Proof.** `apps/api/test/admin.spec.ts`, `apps/web/e2e/admin.spec.ts`,
`apps/web/src/app/[locale]/admin/`.

## J6 — 3D viewer hardening and the measurement harness

**Built.** WebGL-unavailable and context-lost poster fallback (posters rendered from
the repo's own CC-BY models), full GPU disposal with a 20-switch leak test, pause when
the tab is hidden, no auto-rotate (reduced-motion respected), adaptive LOD policy
(PROPOSED thresholds, 14 unit tests), `/studio/measure` (30-second scripted scene per
LOD, median + p5 fps, frame-time p95, load, GPU/UA/DPR/screen/battery, JSON + copy,
AR+EN summary, offline service worker, sends nothing), `tools/3d/verify-lods.mjs` as a
CI budget gate, `docs/REAL_DEVICE_SHEET.md`.

**Proof.** `apps/web/src/components/MeasureRunner.tsx`, `apps/web/src/lib/lod-policy.ts`,
`apps/web/e2e/studio*.spec.ts`, `docs/measurements/3d-emulated-s03.json`.

**MEASURED.** LOD budgets (6/6), leak counts, load times, axe. **EMULATED.** The fps
table (software WebGL). **PROPOSED.** LOD thresholds. **UNVERIFIED.** Real-device fps.

**KTX2 decision.** `toktx` installs free and works, but at this texture budget it was
a measured regression (coupe.high 2.05 -> 2.44 MB; the WebP sources cannot be read by
toktx). Kept WebP + meshopt; rationale in `docs/3d-ktx2.md`.

## J7 — assurance: e2e, contract, security, performance, runbooks, this report

### 1. End-to-end suite (Playwright, chromium)

`apps/web/e2e/` holds five specs: `public.spec.ts` (10 tests: home AR/EN with
`dir`/`lang`, cars list + client-side make filter, all five car detail pages with no
`null`/`undefined`/`NaN` leaking and the "Not published by the manufacturer" label
where data is missing, unknown id -> 404, language switch, keyboard focus into the nav
with Enter navigating, 404 page, API-down login state, login cookie flags),
`admin.spec.ts`, `studio.spec.ts`, `studio-fallback.spec.ts`, `lod-policy.spec.ts`.
All run against the real API and a migrated, seeded PostgreSQL in CI.

Screenshots: `docs/screenshots/s03/e2e/` (home AR 1280 + 390, home EN, cars list,
filtered cars 390, car detail).

**Not done:** webkit was not added (the order allowed it "if it installs for free";
it was not attempted here), so the suite is chromium-only.

### 2. Contract tests

`apps/api/test/contract.spec.ts` (3 tests):

- the committed `docs/api/openapi.json` must equal the document the running code
  generates (a stale file fails the build; regenerate with `pnpm --filter @gap/api openapi`);
- every one of the **16 documented operations** is exercised against a real database;
- responses are validated against the documented schemas with `ajv`.

**Gap, stated plainly:** 6 of the 16 documented operations carry a response schema and
are validated with `ajv`:

| Validated (6)        |                    |
| -------------------- | ------------------ |
| `GET /health`        | `GET /vehicles`    |
| `GET /vehicles/{id}` | `POST /auth/login` |
| `POST /auth/refresh` | `GET /users/me`    |

The other **10** are exercised but cannot be schema-validated, because their Swagger
decorators declare no response type: `POST /auth/logout` (204, no body expected),
`GET /admin/users`, `GET /admin/users/{id}`, `PATCH /admin/users/{id}/roles`,
`POST /admin/users/{id}/sessions/revoke`, `GET /admin/moderation/items`,
`PATCH /admin/moderation/items/{type}/{id}`, `POST /media`, `GET /media/{id}/licence`,
`PATCH /media/{id}/licence/revoke`. 16 - 6 = 10; the test now prints all ten, including
the 204. Fixing it means adding response DTOs to the admin and media controllers; not
done, listed under UNVERIFIED.

### 3. Security pass

`apps/api/test/security.spec.ts` (6 tests) plus the existing auth suite:

| Check                              | Where                                                                                                 | Result |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- | ------ |
| Helmet headers                     | `security.spec.ts` (CSP, nosniff, frame-options, HSTS, no x-powered-by)                               | pass   |
| CORS allowlist + preflight         | `security.spec.ts`                                                                                    | pass   |
| Cookie flags                       | `security.spec.ts` + `auth.spec.ts`: HttpOnly, Secure, SameSite=Lax, path /auth                       | pass   |
| Refresh-token reuse revokes family | `security.spec.ts`: replay -> 401 `REFRESH_TOKEN_REUSED`, rotated token dead, zero unrevoked sessions | pass   |
| Login rate limit                   | `auth.spec.ts` (10/min per client)                                                                    | pass   |
| Password hashing parameters        | `auth.spec.ts` asserts argon2id, 19 MiB, 2 passes, 1 lane                                             | pass   |
| Query-param fuzz                   | `security.spec.ts`: 19 junk inputs, never 500, no stack/query leak                                    | pass   |
| SQL-injection probes               | `security.spec.ts`: 10 probes, results never widen past 5 rows, tables intact                         | pass   |

**Dependency audit (`pnpm audit --json`, run 2026-12-04 02:30 Cairo on head
`04c6dae`; the lockfile has not changed since):** 0 critical, **9 high**, **27 moderate**, **1 low** (33 advisories). Every high finding sits in a build/dev tool chain, not in the running API or
web server: `glob` (via `node-pg-migrate`), `postcss` (via `next`, build-time),
`extract-zip`, `basic-ftp` and `zod` (via `lighthouse` -> `puppeteer-core`, a dev
tool), `vite` (Storybook in `packages/ui`). None is imported by application code.
Patched versions exist for all except `extract-zip`. Follow-up: pin overrides or
upgrade those tool chains; not done in this job.

**Secret scan (`gitleaks 8.28.0`, full history):** 63 commits, 12.69 MB scanned,
**no leaks found**. Summary only; no secret value is reproduced anywhere.

### 4. Performance baselines (LOCAL MACHINE)

`apps/api/scripts/perf-baseline.mjs` (autocannon), API on a local process with a local
PostgreSQL 16, seeded. Machine details in `docs/measurements/api-perf-s03.json`.
**LOCAL MACHINE — not production.**

| Endpoint               | Conns | req/s | p50 ms | p95 ms | p99 ms | non-2xx |
| ---------------------- | ----- | ----- | ------ | ------ | ------ | ------- |
| GET /vehicles (5 rows) | 1     | 272   | 3      | 6      | 9      | 0       |
| GET /vehicles (5 rows) | 10    | 285   | 33     | 44     | 81     | 0       |
| GET /vehicles (5 rows) | 50    | 323   | 149    | 187    | 204    | 0       |
| GET /vehicles/:id      | 1     | 265   | 3      | 6      | 7      | 0       |
| GET /vehicles/:id      | 10    | 257   | 38     | 52     | 60     | 0       |
| GET /vehicles/:id      | 50    | 252   | 193    | 231    | 239    | 0       |

autocannon has no exact p95 bucket; the p95 column holds its p97.5 value
(conservative). Raw data: `docs/measurements/api-perf-s03.json`.

### 5. Runbooks (`docs/ops/`)

`local-setup.md`, `database-migration-and-rollback.md`, `create-admin-user.md`,
`backup-and-restore.md`, `incident-checklist.md`, `rate-limit.md`. Verified literally
on a clean clone: transcript in `docs/ops/clean-clone-s03.md` (secrets redacted).
Steps 1-10 passed; the dump/restore step failed here because the only `pg_dump`
available is 14.24 against a 16.4 server. The runbook now states the client/server
version rule and the step is listed as NOT VERIFIED.

### 6. This report

### 7. API suite totals and coverage

From the API job of CI run
[47237105128](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47237105128)
(head `eaafcbb`, the commit that added the upload size limit and its 413 test):
**9 of 9 test suites passed, 74 tests passed, 0 failed.** The only later code change
is one contract-test line (the logout 204 now goes through the schema check so the log
reports 10, not 9, operations without a response schema); it does not change
coverage. The run for the head that carries this report is cited in the PR's CI
section, never in this file, so this file does not chase its own commit. Coverage, by
metric, against the 80% gate:

| Metric     | This head (J7)       | Stage 02 (`eada339`, run 47158315474) |
| ---------- | -------------------- | ------------------------------------- |
| Statements | **94.43%** (814/862) | 98.75%                                |
| Branches   | **82.14%** (299/364) | 94.61%                                |
| Functions  | **89.55%** (120/134) | 96.66%                                |
| Lines      | **95.32%** (734/770) | 99.16%                                |

The drop from Stage 02 is new code, not lost coverage: J3 to J5 added the generated
types, the media path and the admin console, which the Stage 02 suite never saw. Any
coverage number in this project is a percentage of statements, branches, functions or
lines as named; there is no single "coverage" figure.

---

## The four mockup corrections

Each line states what the built code does and where it can be checked.

1. **J6 scene is 30 seconds, not 60.** `apps/web/src/components/MeasureRunner.tsx`
   line 43: `const SECONDS = 30;`, and the runner stops at
   `now - start >= SECONDS * 1000`. The AR/EN summary on `/studio/measure` reports
   `secondsPerLod: SECONDS`. Honoured.
2. **J5 has no Suspend user action.** The admin users UI offers role change and
   session revoke only; `grep -ri suspend apps/web/src/app/[locale]/admin` returns
   nothing, and the API surface in `docs/api/openapi.json` has
   `PATCH /admin/users/{id}/roles` and `POST /admin/users/{id}/sessions/revoke` and no
   suspend route. Honoured.
3. **J5 sidebar keeps the Parts catalogue.** `apps/web/src/app/[locale]/admin/layout.tsx`
   line 28 adds `/{locale}/admin/parts` to the admin navigation. Honoured.
4. **J2 Redis outage: fail-open public, fail-closed /auth/\*.** `apps/api/src/config/env.ts`
   line 60 wires `rateLimitOnStoreError` from `RATE_LIMIT_ON_STORE_ERROR`, line 94
   rejects any value other than `open`/`closed`; the route-aware default is `closed`
   for `/auth/*` and `open` elsewhere, tested in
   `apps/api/test/rate-limit-redis.spec.ts`. Honoured.

## Bugs found and fixed in Stage 03 (with the test that proves each)

| #   | Bug                                                                                                                                                                                | Fixed in                                                                                 | Failing -> passing evidence                                                                                                                                                |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Swagger documented `bodyStyle`, `url`, `retrievedAt` as `type: object` while the API returns strings (`string \| null` could not be inferred), so the published contract was wrong | J7: explicit `type: String` on the three decorators, `docs/api/openapi.json` regenerated | `contract.spec.ts` failed with `GET /vehicles -> 200: data/items/0/bodyStyle must be object`; after the fix the same test passes and the OpenAPI equality test guards it   |
| 2   | The login form failed silently when the API was unreachable (the fetch had no `catch`), so the user saw nothing                                                                    | J7: `apps/web/src/app/[locale]/login/LoginForm.tsx`                                      | `e2e/public.spec.ts` "API down shows an error": with the old file it fails (`locator('.gap-alert[data-tone="error"]') Expected: visible`); with the fix it passes (643 ms) |
| 3   | The backup runbook did not state the `pg_dump` client/server version rule; following it on the clean clone failed                                                                  | J7: `docs/ops/backup-and-restore.md`                                                     | recorded in `docs/ops/clean-clone-s03.md`; the doc now carries the rule (the step itself remains NOT VERIFIED here)                                                        |
| 4   | J6: GPU resources were not fully disposed on model/wheel switch (geometry + material textures leaked)                                                                              | J6                                                                                       | `apps/web/e2e/studio.spec.ts` 20-switch test: `renderer.info.memory` returns exactly to baseline                                                                           |
| 5   | J6: KTX2 looked like an upgrade but measured as a size regression at this texture budget                                                                                           | J6: kept WebP + meshopt                                                                  | `docs/3d-ktx2.md` records both measurements                                                                                                                                |

## New dependencies added in Stage 03 (all free, all recorded)

| Package                      | Version | Job    | Licence                   |
| ---------------------------- | ------- | ------ | ------------------------- |
| @fontsource/barlow-condensed | 5.3.0   | J1     | MIT package; font OFL-1.1 |
| ioredis                      | 6.1.1   | J2     | MIT                       |
| kysely-codegen               | 0.20.0  | J3     | MIT                       |
| sharp                        | 0.35.6  | J4     | Apache-2.0                |
| piexifjs                     | 1.0.6   | J4 dev | MIT                       |
| @types/piexifjs              | 1.0.0   | J4 dev | MIT                       |
| @playwright/test             | 1.65.2  | J5 dev | Apache-2.0                |
| ajv                          | 8.20.0  | J7 dev | MIT                       |
| autocannon                   | 9.0.0   | J7 dev | MIT                       |

Full table with the source of each licence: `docs/licenses/dependencies-s03.md`.
No paid service, no account, no card and no key was added anywhere in Stage 03.

## Decisions taken without the owner (running list)

1. **J6: KTX2 rejected** after measuring a size regression; WebP + meshopt kept
   (`docs/3d-ktx2.md`). Revisit when real-car texture sets arrive.
2. **J6: adaptive LOD thresholds are PROPOSED**, not tuned on real devices.
3. **J6: poster fallback images** rendered from the repo's own CC-BY models rather than
   licensing new art.
4. **J7: the 10 undocumented responses** (9 admin/media plus the 204 logout) are listed, not invented.
5. **J7: dependency-audit findings** are recorded with an assessment (dev/build chains
   only) rather than forced upgrades at the end of the stage.
6. **J7: webkit not added** to the e2e suite.

## UNVERIFIED (nobody has proved these yet)

- Real-device 3D fps — the owner runs `docs/REAL_DEVICE_SHEET.md`.
- Production deployment behaviour: no production environment exists yet.
- Docker compose on this machine (docker is not installed here; the CI job runs it in
  a real container and passes).
- Backup/restore (`pg_dump`/`pg_restore`) on PostgreSQL 16 — blocked here by the
  client version.
- Webkit / Safari rendering of the e2e suite (chromium only).
- A real Redis outage in production (simulated in tests).
- The 10 responses without a documented schema (9 admin/media plus `POST /auth/logout` 204): exercised, not validated.

## OWNER-ONLY

- Approve or reject Stage 03.
- The one open owner question in `docs/OWNER-QUESTIONS-S03.md`: users cannot report
  content, because schema v1.3.1 has no reports/flags table. Options: add that table in
  a later stage, or keep moderator-driven review of all content only. Recommendation in
  the file. Nothing about it blocks the build. The six decisions listed under "Decisions
  taken without the owner" above are also his to reverse.
- Any decision that costs money, creates an account, or changes a public claim.
- Real-device measurement and the final visual sign-off on the 3D scene.

## What is still not proven (summary)

The API, database, web app, admin console and 3D fallbacks are exercised by automated
tests in CI on every push. What no test here can prove: how the 3D scene performs on a
real phone, how the system behaves on a production host, and how a PostgreSQL 16
backup/restore behaves with a matching client. Those three are named above with the
step that would prove each.

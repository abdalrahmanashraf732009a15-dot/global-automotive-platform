# Stage 02 completion report

> **خلاصة عربية:** تقرير إتمام المرحلة 02: كومة الـPRs من #9 إلى #12، وأمر كل ادعاء ودليله الخام، وجدول القياسات المحاكاة، وما بقي غير متحقق.

**Status: NOT APPROVED.** Only the owner can approve. Date of all runs: 2026-12-03 (Cairo). Repo: https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform

Pull requests (nothing merged to `main`; acceptance is the owner's):

- #9 CI workflow: https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/9
- #10 Web foundation and UI package: https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/10
- #11 3D spike: https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/11
- #12 This report: https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/12
- Stage 02.1 fix branch `fix/stage-02-1` (PR to be opened when the fix round is accepted for review)

The PRs are stacked: #11 contains #10, #12 contains #11, and `fix/stage-02-1` contains #12. Merge order: #9, #10, #11, #12, then the fix PR. The three middle branches had dropped `.github/workflows/ci.yml`; it was restored on each (4800c3c, bf0840e, cbf380a) so merging cannot delete the pipeline.

## Claim to evidence (every claim, the exact command, where the raw output lives)

| Claim                                           | Exact command                                                           | Raw evidence                                                                                                                                        |
| ----------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema rolls back and forward, same fingerprint | `pnpm db:rollback:test`                                                 | `docs/evidence/ci-database-job-run47158315474-eada339.log` (64 tables, fingerprint `7a3866a7e92809e4` identical before and after the down/up cycle) |
| 51 constraint tests                             | `pnpm test:db`                                                          | same CI log: "constraint tests: 51/51 passed (expected 51)"                                                                                         |
| Seed checks                                     | `pnpm --filter @gap/db test:seed`                                       | same CI log (seed step, job conclusion success)                                                                                                     |
| API tests + coverage                            | `pnpm --filter @gap/api test`                                           | `docs/evidence/ci-api-coverage-run47158315474-eada339.log` (statements 98.75%, branches 94.61%, functions 96.66%, lines 99.16%)                     |
| Web + Storybook build                           | `pnpm --filter @gap/web build`, `pnpm --filter @gap/ui build-storybook` | CI job "Web build + Storybook build" on run 47158315474 and later                                                                                   |
| axe WCAG 2.2                                    | `node apps/web/scripts/axe.mjs` and `STORYBOOK=1 ... axe.mjs`           | CI job "axe WCAG 2.2 ..." logs on the final-head run (id in the 02.1 report)                                                                        |
| Lighthouse CI (mobile, median of 3)             | `node apps/web/scripts/lighthouse-ci.mjs`                               | CI job logs + `docs/evidence/lighthouse/` artifacts on the final-head run                                                                           |
| Fresh clone runs from README                    | `docs/fresh-clone-log.md`                                               | step-by-step timed log, ~32s total                                                                                                                  |
| docker compose healthy                          | `docker compose up -d --wait` in CI                                     | `compose` job log on the final-head run                                                                                                             |
| Licence gate                                    | `pnpm check:licenses`                                                   | local output (15 files, PASS) and the CI quality job                                                                                                |
| Logo check, coupe and SUV                       | `node tools/3d/extract-textures.mjs` + visual inspection                | `docs/evidence/licenses/*.png`                                                                                                                      |
| Fonts load, chosen by look                      | build + screenshot                                                      | `docs/evidence/fonts/*.png`                                                                                                                         |

All CI evidence above is from run 47158315474 on commit `eada339` unless a later final-head run replaces it; the Stage 02.1 report carries the final run id.

## What was built, with a check for each claim

| Claim                                                                                                                                        | Verify with                                          | Result (MEASURED)                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stage 01 SQL v1.3.1 is the baseline migration, rolls back and forward                                                                        | `pnpm db:rollback:test`                              | 64 tables, down to 0, up again, same fingerprint within a run (local sandbox `426b491b0c5ac44e`; CI postgres:16 `7a3866a7e92809e4` - the fingerprint is stable per server version, not across minor versions), 5 content levels, 3 roles                           |
| 51 constraint tests pass on real PostgreSQL 16.4                                                                                             | `pnpm test:db`                                       | 51/51 passed                                                                                                                                                                                                                                                       |
| Seed: 5 vehicles with manufacturer source and date                                                                                           | `pnpm --filter @gap/db test:seed`                    | 7 checks passed                                                                                                                                                                                                                                                    |
| API tests                                                                                                                                    | `pnpm --filter @gap/api test`                        | 37 tests passed. Coverage: statements 98.75%, branches 94.61%, functions 96.66%, lines 99.16% (target 80%). Measured in CI on `eada339` (run 47158315474); earlier local run on `ci/pipeline` 1b53eaa reported the same statement/branch figures with lines 99.42% |
| Login uses Argon2id, refresh cookie HttpOnly, rotation, reuse revokes the family, 429 rate limit, logs hide secrets                          | same API test run                                    | covered by tests in `apps/api/test/auth.spec.ts` and `health.spec.ts`                                                                                                                                                                                              |
| OpenAPI file generated from code                                                                                                             | `pnpm --filter @gap/api openapi`                     | `docs/api/openapi.json`, 7 paths                                                                                                                                                                                                                                   |
| CI on GitHub                                                                                                                                 | Actions run 47127929157 (branch `ci/pipeline`)       | success: lint/format/types, database (51 tests, rollback, seed), API with 80% gate                                                                                                                                                                                 |
| Accessibility (updated in the fix round)                                                                                                     | `node apps/web/scripts/axe.mjs` with the app running | axe-core WCAG 2.2 AA tags (`wcag22aa` plus 2.0/2.1): 0 serious violations on the app pages AND every Storybook story; /ar/studio included. One real failure found and fixed (D-02-01)                                                                              |
| Lighthouse (mobile lab, local; measured 2026-12-03 on the pre-fix-round working tree of `feat/3d-spike`; re-run by CI on the fix-round head) | command in `docs/measurements/README.md`             | /en perf 99, /ar/cars 87, car detail 96; accessibility, best practices and SEO 100. These numbers belong to that older commit; the fix-round numbers come from the CI Lighthouse job.                                                                              |
| 3D pipeline                                                                                                                                  | `docs/3d-spike.md`                                   | coupe 36,178 / 13,237 / 5,450 triangles, 2.05 / 0.79 / 0.36 MB                                                                                                                                                                                                     |

## MEASURED table, 3D (EMULATED, not real devices)

Headless Chrome, software WebGL, 1-CPU cloud machine. Full table and raw data: `docs/3d-spike.md`, `docs/measurements/3d-emulated.json`.

| Profile                                | Coupe LOD0 load | Coupe LOD2 load |
| -------------------------------------- | --------------- | --------------- |
| Desktop, no throttling                 | 720 ms          | 152 ms          |
| Emulated mid phone (4x CPU, 4G 9 Mbps) | 2,549 ms        | 585 ms          |
| Emulated low phone (6x CPU, 1.6 Mbps)  | 9,858 ms        | 1,790 ms        |

## Go / no-go (hero car 3D)

GO for the pipeline. NO DECISION on real-device frame rate: the order asks for 3 real devices and none were available to me. Proposed rule in `docs/3d-spike.md`. Cost estimate is in hours per car, PROPOSED, no prices because none could be verified.

## Changed Stage 01 decisions

Button colour (D-02-01) and schema source (D-02-02). Paragraphs in `docs/DECISIONS-STAGE-02.md`, along with every assumption.

## UNVERIFIED (not run or not checked) - reconciled in the Stage 02.1 fix round

Resolved since this report was first written (fix branch `fix/stage-02-1`):

- `docker-compose.yml`: now exercised by the `compose` CI job (healthy services, psql connection test, migrations, seed) - see the final-head run.
- Web build, Storybook build, axe and Lighthouse: now CI jobs on every push (web-build, a11y-lighthouse).
- Storybook pages: axe-checked (STORYBOOK=1 iframe mode over all 13 stories).
- Fonts: Cairo, Inter and Space Grotesk self-hosted as WOFF2 with OFL-1.1 records in the licence table; Barlow Condensed removed.
- Coupe logo check: done texture by texture (6 textures) plus SUV (5) and the self-made wheels; no manufacturer marks found. Evidence: `docs/evidence/licenses/`.
- `pnpm install --frozen-lockfile` on later branches: verified by the fresh-clone run and by every CI job on `fix/stage-02-1`.

Still UNVERIFIED:

- No real devices: no phone, iPhone or laptop measurement. Frame rate is not reported. Owner task (`docs/measurements/REAL_DEVICE_SHEET.md`).
- KTX2 texture compression was not used.
- Model sizes are in file units, not verified to real-world dimensions.
- Lighthouse numbers vary by several points between runs; CI uses the median of 3 runs for this reason.
- Windows and Mac first-run: NOT VERIFIED BY ROOK (see `docs/WINDOWS-MAC-CHECKLIST.md`). Linux only is what was tested.

## Free-tier limits (sources fetched 2026-12-03)

- GitHub Free, private repositories: monthly included compute usage of $12 USD and 500 MB Actions storage; usage above that is charged unless a budget with "Stop usage when budget limit is reached" is set. Source: https://docs.github.com/en/billing/reference/product-usage-included and https://docs.github.com/en/actions/concepts/billing-and-usage. **Action for the owner:** set that budget to $0 so nothing can bill. I did not change the account.
- Sketchfab: models under Creative Commons are free to download through the Download API; the page I fetched states no numeric rate limit. Source: https://sketchfab.com/developers/download-api. Rate limit: unknown, not verified.
- Nothing in this stage used a paid service or purchase.

## Golden rules check

- Free tiers only: yes (see above).
- Every asset has a licence record: the two 3D models do (`docs/licenses/3d-models.json`). The seed uses text facts only, no images.
- No manufacturer logos or press images: none used. Coupe logo check is open (see UNVERIFIED).
- Numbers are MEASURED (device, date, method) or PROPOSED: yes. Real-device numbers are missing, not guessed.
- Nothing claimed without a run: each claim above has a command.

## Scope fence

No marketplace, community, payments or parts catalogue. Screens 07 to 12 are direction only. The admin note (Users and Moderation as their own sidebar section) is in `docs/design-notes.md`.

Next: `docs/STAGE-03-RECOMMENDATIONS.md`. Demo: `docs/DEMO-SCRIPT.md`. Changes: `CHANGELOG.md`.

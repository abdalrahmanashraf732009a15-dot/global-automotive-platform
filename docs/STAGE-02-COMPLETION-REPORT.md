# Stage 02 completion report

**Status: NOT APPROVED.** Only the owner can approve. Date of all runs: 2026-12-03 (Cairo). Repo: https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform

Pull requests (nothing merged to `main` after the first push):

- #9 CI workflow: https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/9
- #10 Web foundation and UI package: .../pull/10
- #11 3D spike: .../pull/11
- This report's branch `docs/stage-02-report` (PR number in the hand-off message).

The PRs are stacked: #11 contains #10, and this report contains #11.

## What was built, with a check for each claim

| Claim                                                                                                               | Verify with                                         | Result (MEASURED)                                                                                          |
| ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Stage 01 SQL v1.3.1 is the baseline migration, rolls back and forward                                               | `pnpm db:rollback:test`                             | 64 tables, down to 0, up again, same fingerprint `426b491b0c5ac44e`, 5 content levels, 3 roles             |
| 51 constraint tests pass on real PostgreSQL 16.4                                                                    | `pnpm test:db`                                      | 51/51 passed                                                                                               |
| Seed: 5 vehicles with manufacturer source and date                                                                  | `pnpm --filter @gap/db test:seed`                   | 7 checks passed                                                                                            |
| API tests                                                                                                           | `pnpm --filter @gap/api test`                       | 37 tests passed. Coverage: statements 98.75%, branches 94.61%, functions 96.66%, lines 99.42% (target 80%) |
| Login uses Argon2id, refresh cookie HttpOnly, rotation, reuse revokes the family, 429 rate limit, logs hide secrets | same API test run                                   | covered by tests in `apps/api/test/auth.spec.ts` and `health.spec.ts`                                      |
| OpenAPI file generated from code                                                                                    | `pnpm --filter @gap/api openapi`                    | `docs/api/openapi.json`, 7 paths                                                                           |
| CI on GitHub                                                                                                        | Actions run 47127929157 (branch `ci/pipeline`)      | success: lint/format/types, database (51 tests, rollback, seed), API with 80% gate                         |
| Accessibility                                                                                                       | `pnpm --filter @gap/web test:a11y` with app running | axe-core WCAG 2.1 A/AA: 0 violations on 6 pages (AR and EN). One real failure found and fixed (D-02-01)    |
| Lighthouse (mobile lab, local)                                                                                      | command in `docs/measurements/README.md`            | /en perf 99, /ar/cars 87, car detail 96; accessibility, best practices and SEO 100                         |
| 3D pipeline                                                                                                         | `docs/3d-spike.md`                                  | coupe 36,178 / 13,237 / 5,450 triangles, 2.05 / 0.79 / 0.36 MB                                             |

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

## UNVERIFIED (not run or not checked)

- `docker-compose.yml` was never run (no Docker in the build environment). The tests used a real PostgreSQL 16.4 started without Docker.
- No real devices: no phone, iPhone or laptop measurement. Frame rate is not reported.
- Web build, Storybook build, axe and Lighthouse ran locally only. GitHub CI has not run them (the CI workflow is on PR #9 and has no web job yet).
- Storybook pages were not axe-checked.
- Fonts are named but not bundled; no licence record yet.
- The coupe model textures were not checked by eye for logos.
- KTX2 texture compression was not used.
- Model sizes are in file units, not verified to real-world dimensions.
- Lighthouse numbers vary by several points between runs on this machine.
- `pnpm install --frozen-lockfile` on GitHub is verified only for the state of PR #9, not for later branches.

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

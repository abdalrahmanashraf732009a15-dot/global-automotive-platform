# Remote branches — staleness and proposed action

Generated 2026-12-11 20:20:06 UTC by `scripts/stale-branches.ts`.

Data source: local git remote-tracking refs (`git for-each-ref refs/remotes/origin`) plus open pull-request head refs from the **GitHub GraphQL API**, called directly with a token from the environment because the `gh` CLI is not authenticated on this machine.

Scope: every remote branch on `origin` except `main` and `HEAD`: **154 branches**. Nothing was deleted, renamed, pushed or closed; every row is a proposal with `Approval = pending`.

## 1. Summary

| Measure                                                | Count |
| ------------------------------------------------------ | ----- |
| Remote branches examined (excluding `main` and `HEAD`) | 154   |
| Branches with an open pull request                     | 57    |
| Branches already merged into `feat/vision-phase-a`     | 46    |
| Proposed action `propose-close`                        | 46    |
| Proposed action `keep-pending`                         | 0     |
| Proposed action `keep`                                 | 108   |

## 2. Rules behind the Action column

| Action          | Rule                                                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `keep`          | An open pull request still points at the branch, or the branch moved within the last 30 days, or the open-PR state could not be established. |
| `keep-pending`  | No open pull request and the last commit is 30 days old or more, but under 90: worth asking about, not yet a candidate to close.             |
| `propose-close` | No open pull request **and** either the branch is already merged into `feat/vision-phase-a` or its last commit is 90 days old or more.       |

> **No branch is deleted by this report.** Deleting a branch is a remote mutation that needs the owner’s explicit written approval for that branch, and it stays reversible only while the commit is still reachable from another ref.

## 3. Every remote branch

| Branch                                          | Last commit | Author                         | Open PR | Merged into feat/vision-phase-a | Age (days) | Action        | Approval | Reason                                  |
| ----------------------------------------------- | ----------- | ------------------------------ | ------- | ------------------------------- | ---------- | ------------- | -------- | --------------------------------------- |
| `feat/ui-package`                               | 2026-12-03  | Instinct Agent                 | no      | yes                             | 8          | propose-close | pending  | already merged into feat/vision-phase-a |
| `fix/stage-02-1`                                | 2026-12-03  | Instinct Agent                 | no      | yes                             | 8          | propose-close | pending  | already merged into feat/vision-phase-a |
| `data/s04-canonical-dataset`                    | 2026-12-04  | sim                            | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `data/s04-defect-fixes`                         | 2026-12-04  | sim                            | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `docs/changelog-drift-proven`                   | 2026-12-04  | abdalrahmanashraf732009a15-dot | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `docs/k1-merge-plan`                            | 2026-12-04  | sim                            | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/api-contracts`                            | 2026-12-04  | sim                            | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/real-device-measure`                      | 2026-12-04  | sim                            | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/s03-j1-fonts-gates`                       | 2026-12-04  | Instinct Agent                 | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/s03-j2-ratelimit`                         | 2026-12-04  | Instinct Agent                 | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/s03-j3-db-types`                          | 2026-12-04  | Instinct Agent                 | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/s03-j4-media`                             | 2026-12-04  | Instinct Agent                 | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/s03-j5-admin`                             | 2026-12-04  | Instinct Agent                 | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/s03-j6-3d-harness`                        | 2026-12-04  | Instinct Agent                 | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/s03-j7-assurance`                         | 2026-12-04  | sim                            | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/s03-product-fixes-rtl-badge`              | 2026-12-04  | sim                            | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/webkit`                                   | 2026-12-04  | Instinct Agent                 | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `fix/deps-audit`                                | 2026-12-04  | sim                            | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `fix/studio-switch-race`                        | 2026-12-04  | sim                            | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `test/backup-restore`                           | 2026-12-04  | sim                            | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `test/studio-lod-baseline`                      | 2026-12-04  | Instinct Agent                 | no      | yes                             | 7          | propose-close | pending  | already merged into feat/vision-phase-a |
| `cleanup/studio-inert-css`                      | 2026-12-05  | Instinct Agent                 | no      | yes                             | 6          | propose-close | pending  | already merged into feat/vision-phase-a |
| `data/wave1-c`                                  | 2026-12-04  | abdalrahmanashraf732009a15-dot | no      | yes                             | 6          | propose-close | pending  | already merged into feat/vision-phase-a |
| `design/s04-werks`                              | 2026-12-05  | abdalrahmanashraf732009a15-dot | no      | yes                             | 6          | propose-close | pending  | already merged into feat/vision-phase-a |
| `docs/s04-review-response`                      | 2026-12-04  | sim                            | no      | yes                             | 6          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/s04-enforcement`                          | 2026-12-05  | Instinct Agent                 | no      | yes                             | 6          | propose-close | pending  | already merged into feat/vision-phase-a |
| `fix/env-production-database-url`               | 2026-12-05  | abdalrahmanashraf732009a15-dot | no      | yes                             | 6          | propose-close | pending  | already merged into feat/vision-phase-a |
| `fix/i18n-icu-placeholders`                     | 2026-12-05  | Instinct Agent                 | no      | yes                             | 6          | propose-close | pending  | already merged into feat/vision-phase-a |
| `gate/rowcounts`                                | 2026-12-04  | abdalrahmanashraf732009a15-dot | no      | yes                             | 6          | propose-close | pending  | already merged into feat/vision-phase-a |
| `test/s04-2c-2e-evidence`                       | 2026-12-05  | sim                            | no      | yes                             | 6          | propose-close | pending  | already merged into feat/vision-phase-a |
| `docs/evidence-index`                           | 2026-12-06  | agent                          | no      | yes                             | 5          | propose-close | pending  | already merged into feat/vision-phase-a |
| `docs/real-device-a15-row`                      | 2026-12-06  | agent                          | no      | yes                             | 5          | propose-close | pending  | already merged into feat/vision-phase-a |
| `docs/s04-defects-register`                     | 2026-12-06  | Instinct Agent                 | no      | yes                             | 5          | propose-close | pending  | already merged into feat/vision-phase-a |
| `docs/studio-launch-gate-spec-and-evidence`     | 2026-12-06  | Abdalrahman Ashraf             | no      | yes                             | 5          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/s04-studio-compare-fitment-r2`            | 2026-12-06  | Instinct Agent                 | no      | yes                             | 5          | propose-close | pending  | already merged into feat/vision-phase-a |
| `chore/ui-06-hero-cleanup`                      | 2026-12-06  | abdalrahmanashraf732009a15-dot | no      | yes                             | 4          | propose-close | pending  | already merged into feat/vision-phase-a |
| `ci/real-device-bundle-check`                   | 2026-12-07  | Instinct Agent                 | no      | yes                             | 4          | propose-close | pending  | already merged into feat/vision-phase-a |
| `data/s04-wave1-narrow-2`                       | 2026-12-07  | Instinct Agent                 | no      | yes                             | 4          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/ui-06-visual-identity`                    | 2026-12-06  | abdalrahmanashraf732009a15-dot | no      | yes                             | 4          | propose-close | pending  | already merged into feat/vision-phase-a |
| `fix/dataset-not-recorded`                      | 2026-12-07  | Instinct Agent                 | no      | yes                             | 4          | propose-close | pending  | already merged into feat/vision-phase-a |
| `fix/rtl-page-gutter`                           | 2026-12-07  | Rook                           | no      | yes                             | 4          | propose-close | pending  | already merged into feat/vision-phase-a |
| `restructure/repo-layout`                       | 2026-12-06  | abdalrahmanashraf732009a15-dot | no      | yes                             | 4          | propose-close | pending  | already merged into feat/vision-phase-a |
| `sprint/landing-data`                           | 2026-12-07  | Instinct Agent                 | no      | yes                             | 4          | propose-close | pending  | already merged into feat/vision-phase-a |
| `sprint/perf-gate`                              | 2026-12-07  | Instinct Agent                 | no      | yes                             | 4          | propose-close | pending  | already merged into feat/vision-phase-a |
| `sprint/vision-docs-corrections`                | 2026-12-07  | abdalrahmanashraf732009a15-dot | no      | yes                             | 4          | propose-close | pending  | already merged into feat/vision-phase-a |
| `feat/vision-phase-a`                           | 2026-12-10  | VISION build                   | no      | yes                             | 1          | propose-close | pending  | already merged into feat/vision-phase-a |
| `ci/pipeline`                                   | 2026-12-03  | Instinct Agent                 | no      | no                              | 8          | keep          | pending  | no open PR but active 8 days ago        |
| `deploy/free-preview`                           | 2026-12-03  | Instinct Agent                 | no      | no                              | 8          | keep          | pending  | no open PR but active 8 days ago        |
| `docs/stage-02-report`                          | 2026-12-03  | Instinct Agent                 | no      | no                              | 8          | keep          | pending  | no open PR but active 8 days ago        |
| `feat/3d-spike`                                 | 2026-12-03  | Instinct Agent                 | no      | no                              | 8          | keep          | pending  | no open PR but active 8 days ago        |
| `feat/web-foundation`                           | 2026-12-03  | Instinct Agent                 | no      | no                              | 8          | keep          | pending  | no open PR but active 8 days ago        |
| `data/s04-holdback`                             | 2026-12-04  | sim                            | yes     | no                              | 7          | keep          | pending  | open pull request still points at it    |
| `deploy/static-preview`                         | 2026-12-04  | sim                            | no      | no                              | 7          | keep          | pending  | no open PR but active 7 days ago        |
| `archive/pr48-83e09ba`                          | 2026-12-05  | abdalrahman                    | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `ci/cost`                                       | 2026-12-04  | abdalrahmanashraf732009a15-dot | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `data/wave1`                                    | 2026-12-04  | abdalrahman                    | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `docs/3d-free-sourcing-audit`                   | 2026-12-05  | Instinct                       | yes     | no                              | 6          | keep          | pending  | open pull request still points at it    |
| `docs/s04-night-pack`                           | 2026-12-05  | sim                            | yes     | no                              | 6          | keep          | pending  | open pull request still points at it    |
| `e2e-spec-fix`                                  | 2026-12-05  | Stage 02 build                 | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `evidence/lighthouse-38233df`                   | 2026-12-05  | abdalrahmanashraf732009a15-dot | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `evidence/lighthouse-ci-47529838869`            | 2026-12-05  | abdalrahmanashraf732009a15-dot | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `feat/s04-studio-compare-fitment`               | 2026-12-05  | abdalrahmanashraf732009a15-dot | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `fix/admin-enum-labels`                         | 2026-12-05  | abdalrahmanashraf732009a15-dot | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `fix/lighthouse-file-urls`                      | 2026-12-05  | Instinct                       | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `fix/seed-entry-guard`                          | 2026-12-05  | Instinct                       | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `fix/windows-file-urls`                         | 2026-12-05  | GAP agent                      | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `verify/provenance`                             | 2026-12-04  | abdalrahmanashraf732009a15-dot | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `wip/i18n-studio-measure-placeholders`          | 2026-12-05  | Instinct Agent                 | no      | no                              | 6          | keep          | pending  | no open PR but active 6 days ago        |
| `docs/management-baseline-audit`                | 2026-12-06  | Instinct Agent                 | no      | no                              | 5          | keep          | pending  | no open PR but active 5 days ago        |
| `docs/phase5-briefs`                            | 2026-12-06  | agent                          | no      | no                              | 5          | keep          | pending  | no open PR but active 5 days ago        |
| `docs/pr-inventory`                             | 2026-12-06  | Abdalrahman Ashraf             | no      | no                              | 5          | keep          | pending  | no open PR but active 5 days ago        |
| `docs/studio-launch-gate-audit`                 | 2026-12-06  | Abdalrahman Ashraf             | no      | no                              | 5          | keep          | pending  | no open PR but active 5 days ago        |
| `feat/design-system-pass1`                      | 2026-12-06  | abdalrahman ashraf             | yes     | no                              | 5          | keep          | pending  | open pull request still points at it    |
| `fix/ui-05-mobile-menu-label`                   | 2026-12-06  | Instinct Agent                 | no      | no                              | 5          | keep          | pending  | no open PR but active 5 days ago        |
| `data/s04-wave1-narrow-3`                       | 2026-12-07  | abdalrahmanashraf732009a15-dot | no      | no                              | 4          | keep          | pending  | no open PR but active 4 days ago        |
| `feat/car-detail-reference`                     | 2026-12-07  | Instinct Agent                 | no      | no                              | 4          | keep          | pending  | no open PR but active 4 days ago        |
| `fix/lighthouse-script-paths`                   | 2026-12-07  | abdalrahmanashraf732009a15-dot | yes     | no                              | 4          | keep          | pending  | open pull request still points at it    |
| `perf/lighthouse-warmup`                        | 2026-12-07  | Abdalrahman Ashraf             | no      | no                              | 4          | keep          | pending  | no open PR but active 4 days ago        |
| `sprint/rec-42`                                 | 2026-12-07  | Instinct Agent                 | yes     | no                              | 4          | keep          | pending  | open pull request still points at it    |
| `sprint/rec-48`                                 | 2026-12-07  | VISION sprint                  | no      | no                              | 4          | keep          | pending  | no open PR but active 4 days ago        |
| `sprint/rec-54`                                 | 2026-12-07  | Instinct                       | no      | no                              | 4          | keep          | pending  | no open PR but active 4 days ago        |
| `sprint/rec-55`                                 | 2026-12-07  | Instinct Agent                 | yes     | no                              | 4          | keep          | pending  | open pull request still points at it    |
| `sprint/verify-in-ci`                           | 2026-12-07  | Instinct Agent                 | no      | no                              | 4          | keep          | pending  | no open PR but active 4 days ago        |
| `sprint/verify-in-ci-2`                         | 2026-12-07  | Instinct Agent                 | yes     | no                              | 4          | keep          | pending  | open pull request still points at it    |
| `sprint/vision-data-quality`                    | 2026-12-07  | abdalrahmanashraf732009a15-dot | no      | no                              | 4          | keep          | pending  | no open PR but active 4 days ago        |
| `sprint/vision-reports`                         | 2026-12-07  | Instinct Agent                 | no      | no                              | 4          | keep          | pending  | no open PR but active 4 days ago        |
| `ci/gate-summary-reads-policy`                  | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `ci/lighthouse-job-name-five-runs`              | 2026-12-08  | Instinct Agent                 | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `ci/verify-provenance-in-ci`                    | 2026-12-08  | abdalrahmanashraf732009a15-dot | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `diag/lighthouse-old-vs-new`                    | 2026-12-08  | Rook                           | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `diag/lighthouse-traces`                        | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `diag/lighthouse-traces-tbt`                    | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `diag/studio-raster-off`                        | 2026-12-08  | diag                           | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `diag/studio-tbt-bisect-c6b3b87`                | 2026-12-08  | Instinct Agent                 | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `diag/tbt-instrument-a`                         | 2026-12-08  | Instinct Agent                 | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `diag/tbt-instrument-b`                         | 2026-12-08  | Instinct Agent                 | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `docs/fix-doc-drift`                            | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `docs/perf-correction-and-abandoned-record`     | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `docs/phase-l-handbook`                         | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `feat/catalog-reference-design`                 | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `feat/home-reference-design`                    | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `feat/phase-k-analytics`                        | 2026-12-08  | Abdalrahman Ashraf             | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `feat/phase1-markets-ops-limits`                | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `feat/sitemap-robots`                           | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `feat/vehicle-data-search`                      | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `feat/vision-identity-scope`                    | 2026-12-08  | Rook                           | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/admin-enum-labels-clean`                   | 2026-12-08  | abdalrahmanashraf732009a15-dot | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/arabic-search-locale-guard`                | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/auth-audit-trail`                          | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/body-style-facets`                         | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/car-page-specs`                            | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/catalogue-card-fields`                     | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/catalogue-card-fields-cleanup`             | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/client-error-mapping`                      | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/dataset-trim-and-drivetrain-label`         | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/db-resilience`                             | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/empty-market-state`                        | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/home-batch-label`                          | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/market-names-i18n`                         | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/media-write-before-commit`                 | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/preview-image-licence-cleanup`             | 2026-12-08  | Instinct Agent                 | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `fix/search-every-word`                         | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/studio-activation-and-failure-states`      | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/studio-copy`                               | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/studio-credits`                            | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/studio-webgl-probe-on-click`               | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/studio-wheels-paint-quality`               | 2026-12-08  | Abdulrahman                    | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/tap-targets`                               | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `fix/verified-badge-tied-to-status`             | 2026-12-08  | Instinct Agent                 | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `gh-pages`                                      | 2026-12-08  | Instinct Agent                 | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `mission/vision-2026-12-08`                     | 2026-12-08  | Instinct Agent                 | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `perf/lighthouse-english-paths`                 | 2026-12-08  | abdalrahmanashraf732009a15-dot | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `perf/lighthouse-fresh-browser-per-reading`     | 2026-12-08  | Rook                           | yes     | no                              | 3          | keep          | pending  | open pull request still points at it    |
| `perf/lighthouse-stalled-runs`                  | 2026-12-07  | Abdalrahman Ashraf             | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `perf/studio-hydration`                         | 2026-12-08  | Instinct Agent                 | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `report/2026-12-08`                             | 2026-12-08  | Instinct Agent                 | no      | no                              | 3          | keep          | pending  | no open PR but active 3 days ago        |
| `feat/owner-decisions-verification-brand-scope` | 2026-12-09  | Abdalrahman Ashraf             | no      | no                              | 2          | keep          | pending  | no open PR but active 2 days ago        |
| `feat/password-reset`                           | 2026-12-09  | abdalrahmanashraf732009a15-dot | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `feat/studio-credit-and-combined-test`          | 2026-12-09  | Instinct Agent                 | no      | no                              | 2          | keep          | pending  | no open PR but active 2 days ago        |
| `fix/catalog-filters-sort-locale-deadend`       | 2026-12-09  | abdalrahmanashraf732009a15-dot | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `fix/catalog-pagination`                        | 2026-12-08  | Instinct Agent                 | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `fix/catalogue-pager-roundtrip`                 | 2026-12-09  | Instinct Agent                 | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `fix/catalogue-read-limit`                      | 2026-12-08  | Instinct Agent                 | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `fix/catalogue-sort-one-order`                  | 2026-12-08  | Instinct Agent                 | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `fix/import-dataset-batch-message`              | 2026-12-09  | abdalrahmanashraf732009a15-dot | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `fix/phase1-ops-evidence`                       | 2026-12-09  | abdalrahmanashraf732009a15-dot | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `fix/search-locale-comment-and-fuzzy-guard`     | 2026-12-09  | Instinct Agent                 | no      | no                              | 2          | keep          | pending  | no open PR but active 2 days ago        |
| `fix/studio-perf-activation`                    | 2026-12-09  | Instinct Agent                 | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `perf/lighthouse-font-ltr`                      | 2026-12-09  | Abdalrahman Ashraf             | no      | no                              | 2          | keep          | pending  | no open PR but active 2 days ago        |
| `perf/lighthouse-font-subset`                   | 2026-12-09  | Abdalrahman Ashraf             | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `test/e2e-imported-catalogue`                   | 2026-12-09  | Abdalrahman Ashraf             | yes     | no                              | 2          | keep          | pending  | open pull request still points at it    |
| `chore/triage`                                  | 2026-12-11  | Instinct Agent                 | no      | no                              | 0          | keep          | pending  | no open PR but active 0 days ago        |
| `data/vision-catalog-63`                        | 2026-12-11  | Instinct Agent                 | no      | no                              | 0          | keep          | pending  | no open PR but active 0 days ago        |
| `feat/vision-catalogue-preview`                 | 2026-12-11  | VISION agent                   | no      | no                              | 0          | keep          | pending  | no open PR but active 0 days ago        |

## 4. Reproducing this report

```text
GITHUB_TOKEN=... node scripts/stale-branches.ts
npx prettier@3 --write docs/reports/stale-branches.md
```

The token is read from the environment and never written to the report or to the repository. Without it the script still runs, the open-PR column reads `unknown`, and no branch is proposed for closing.

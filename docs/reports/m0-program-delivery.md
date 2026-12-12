## 📦 M0 delivery — Order 005 (8 work packages)

Status: 13 work-package PRs open against `feat/vision-phase-a` (#163–#175), plus #176 (the generated-types refresh) and this one. **No merge. No deploy. No tag. No secret. The bundle is not in git.**

### The PRs

| WP                              | Branch                      | PR      | Commit     | State                                  |
| ------------------------------- | --------------------------- | ------- | ---------- | -------------------------------------- |
| 1.1 constraint tests after 0008 | `chore/db-constraints-fix`  | #163    | `c3549ca4` | open, red in `verify` (rebase on #167) |
| 1.2 CI gates                    | `chore/ci-gates`            | #164    | `ce25cbc9` | open, red in `verify` (rebase on #167) |
| 1.3 API hardening               | `perf/api-hardening`        | #165    | `71d258f1` | open, 4 tests red (openapi only)       |
| 1.4 web performance             | `perf/web-lighthouse`       | #166    | `ab9c0b6b` | open, red in `verify` (rebase on #167) |
| 1.5 API coverage + detail fix   | `test/api-coverage`         | #167    | `b3992e5d` | open, **green**                        |
| 2.1 Neon sheet + schema         | `infra/neon-free`           | #170    | `fef6ff90` | open                                   |
| 2.2 Vercel steps                | `infra/vercel-preview`      | #171    | `6a3edb72` | open                                   |
| 2.3 R2 layout + upload script   | `infra/r2-storage`          | #172    | `dfbf7986` | open                                   |
| 3 sixteen ADRs                  | `docs/adr-m0`               | #168    | `fc722749` | open, stacked on #160                  |
| 4 schema v2 (migration 0010)    | `feat/db-schema-v2`         | #174    | `9f4e1e86` | open                                   |
| 5 VDV verification trail        | `feat/vdv-system`           | #173    | `450b4851` | open                                   |
| 6 licence policy + CI gate      | `feat/license-policy`       | #169    | `fb913c82` | open                                   |
| 7 3D studio foundation          | `feat/3d-studio-foundation` | #175    | `b1007415` | open                                   |
| 8 this report + bundle          | `docs/m0-final-report`      | this PR | —          | open                                   |

### Key findings

1. **`GET /vehicles/:id` answers 500 on the base branch.** `one()` selects `img.*` but the detail query never adds the `img` lateral that `SUMMARY_JOINS` adds. Fixed in #167 (and, for the join only, in #165). `main` is green — this is a sprint regression, not old debt.
2. **Only #167 is green in `verify`.** #163/#164/#166 fail 15 of 112 API tests, #165 fails 4; both causes are the detail-500 and the stale `openapi.json`. **Land #167 first, then rebase the rest.** Repeating the fix on four branches was rejected.
3. **The data is not verified yet, and the report says so:** 889 rows audited, 0 verified, 0 possible, 889 unknown. The trail records the gap instead of inventing levels.
4. **Licence debt is now visible:** none of the 16 records in `docs/licenses/images.json` carries a `licenseType`; 5 say `commercialUseAllowed: UNKNOWN`, 8 have no such field at all, and one record covers 54 car files. The new CI gate prints this debt on every run and fails only with `--strict`.
5. **The studio has 6 of 20 features**, not 7 — the interior view shows an empty shell because the models carry no cabin, so it is declared not working. Wheels work on the two test models only; spoiler and body kit are browser-drawn shapes, labelled on the page. `/[locale]/studio` is 113 kB against a 113 kB limit.
6. **Hosted CI runs exist for every branch, and they are red.** The repository is public, so Actions is free on it; the claim that the account's Actions allowance was spent is wrong. At 11:20 EET on 12 Dec: 9 of the 14 branches had a completed run with failure, 4 were still running and this PR's run was queued. On #167's run, `Lint, format, types` and `API tests with coverage gate (80 %)` passed while the web build, admin e2e, database and axe/Lighthouse jobs failed — the same picture the local run gives.

### Constraints verified

- [x] No main push, no force-push
- [x] No merge
- [x] No deploy
- [x] No tag, no `gh release`
- [x] No secret
- [x] No licence record edited
- [x] No owner decision taken
- [x] Bundle not committed; only the report and its SHA256 are

### Waiting on

- Owner: landing order (#167 first), the licence question, the two DRAFT ADRs, studio interior funding, Neon region
- Supervisor: bundle-budget decision (`/[locale]` 122 kB vs 114 kB), review of #176 (`db-types.ts` refresh, delivered 12 Dec), branch protection
- Hosted CI: a green run on the 14 branches (9 red, 4 in progress, 1 queued at 11:20 EET). #167's hosted API suite is already green; the rest follows the landing order above

### Full report

`docs/reports/m0-final-report.md`

### Bundle

`evidence-m0-<ts>.tar.gz` — SHA256 in `docs/reports/m0-bundle-sha256.txt`, verified with `scripts/verify-bundle.sh`. The work packages' reports are pulled from their own branches; `sources.tsv` inside the bundle names the branch, path and blob hash of each file.

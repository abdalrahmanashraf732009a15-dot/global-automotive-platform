# VISION — M0 final report (Order 005)

Programme: VISION Order 005 — the M0 foundation, eight work packages (WP1–WP8).
Generated: 2026-12-12 (Africa/Cairo).
Branch: `docs/m0-final-report`, cut from `origin/feat/vision-phase-a` at `e5693392`.
Pull request: this branch, base `feat/vision-phase-a`.
State: 13 work-package PRs open (#163–#175), plus #176 (the generated-types refresh) and this one. **0 merges, 0 deploys, 0 tags, no secret.**

خلاصة بالعربي: الأمر 005 اتقسم 8 حزم. سبع حزم منهم بقت PRs مفتوحة على `feat/vision-phase-a` (13 PR: #163–#175، وكمان #176 لتحديث أنواع قاعدة البيانات)، والحزمة الثامنة هي التقرير ده. القياس الحقيقي بيقول إن **#167 لوحده أخضر في `verify`**، والباقي من WP1 واقعين على عيب واحد في الفرع الأساسي: `GET /vehicles/:id` بيرجع 500 لأن join الصور (`img`) ناقص، و`docs/api/openapi.json` قديم. الحل الوحيد اللي مرفوع للتسليم: **#167 يدخل الأول، وبعدين الباقي يعمل rebase عليه**. باقي الحزم مسلّمة بنتائج مقاسة (WP2 بنية تحتية، WP3 ستاشر ADR، WP4 سكيما موحدة اتأكدت على PGlite، WP5 نظام تحقق بـ889 صف، WP6 سياسة تراخيص وبوابة CI، WP7 استوديو 6 من 20 خاصية شغالة). مفيش merge ولا deploy ولا tag ولا سر. الحزمة (bundle) مش متلتزمة في git؛ الـsha بتاعها متلتزم في `docs/reports/m0-bundle-sha256.txt`.

---

## 1. Executive summary

Order 005 asked for eight work packages on top of `feat/vision-phase-a`. Seven produced code and documentation on their own branches; the eighth is this report and its evidence bundle. Every package delivered a PR against `feat/vision-phase-a`; none was merged, deployed or tagged, and no secret was written to the tree.

Two results decide what happens next:

1. **The base branch is broken at one endpoint.** `GET /vehicles/:id` answers 500 on `feat/vision-phase-a` at `e5693392`: `one()` builds its select from `SUMMARY_COLUMNS`, which names `img.*`, but the detail query lists its joins by hand and never adds the `img` lateral that `SUMMARY_JOINS` adds. Every API test that reads a detail row fails with it, and `docs/api/openapi.json` is stale on top of that. Two packages fixed it independently (#165 and #167), which is why only #167 is green in `verify` and the other three WP1 branches are not.
2. **Nothing in M0 is verified product data.** The verification trail (WP5) holds 889 catalogue rows and every one of them is `unknown`: 0 verified, 0 possible. That is the honest state, not a defect in the delivery.

The rest of this report is the evidence for both, package by package, plus the list of things that were deliberately left undone.

---

## 2. The work packages and their PRs

Commit ids below are the branch heads measured on 2026-12-12 (`git log --oneline -1 origin/<branch>`), not the ids in the order.

| WP    | What it was                                               | Branch                      | PR      | Head commit | Key artifact                                                                                      |
| ----- | --------------------------------------------------------- | --------------------------- | ------- | ----------- | ------------------------------------------------------------------------------------------------- |
| WP1.1 | Constraint tests follow migration 0008                    | `chore/db-constraints-fix`  | #163    | `c3549ca4`  | `docs/reports/db-constraints-fix.md`                                                              |
| WP1.2 | CI gates: contrast + mutation, every job bounded          | `chore/ci-gates`            | #164    | `ce25cbc9`  | `docs/reports/ci-gates-status.md`                                                                 |
| WP1.3 | API hardening: two-phase page, indexes, cache policy      | `perf/api-hardening`        | #165    | `71d258f1`  | `docs/reports/api-hardening.md`                                                                   |
| WP1.4 | Web: lazy card pictures, Arabic face only on Arabic pages | `perf/web-lighthouse`       | #166    | `ab9c0b6b`  | `docs/reports/lighthouse-after.md`                                                                |
| WP1.5 | API coverage 80 %+ and the detail-500 fix                 | `test/api-coverage`         | #167    | `b3992e5d`  | tests + regenerated `docs/api/openapi.json`                                                       |
| WP2.1 | Neon free project sheet + one-paste schema                | `infra/neon-free`           | #170    | `fef6ff90`  | `infra/neon/README.md`, `infra/neon/schema.sql`                                                   |
| WP2.2 | Vercel preview steps                                      | `infra/vercel-preview`      | #171    | `6a3edb72`  | `docs/reports/vercel-setup.md`                                                                    |
| WP2.3 | R2 bucket layout + signing upload script                  | `infra/r2-storage`          | #172    | `dfbf7986`  | `infra/r2/README.md`, `scripts/upload-to-r2.ts`                                                   |
| WP3   | Sixteen M0 decisions as ADRs                              | `docs/adr-m0`               | #168    | `fc722749`  | `docs/adr/ADR-0002…0017`, `docs/decisions.md`                                                     |
| WP4   | Unified schema v2, migration 0010                         | `feat/db-schema-v2`         | #174    | `9f4e1e86`  | `packages/db/migrations/2026121201_0010_unified_schema.sql`, `docs/evidence/migration-0010-*.txt` |
| WP5   | VDV — the verification trail and its report               | `feat/vdv-system`           | #173    | `450b4851`  | `docs/reports/vdv-design.md`, `docs/reports/data-verification-report.md`                          |
| WP6   | Image and 3D licence policy, gated in CI                  | `feat/license-policy`       | #169    | `fb913c82`  | `docs/adr/ADR-0018`, `ADR-0019`, `scripts/check-license-compliance.ts`                            |
| WP7   | 3D studio foundation                                      | `feat/3d-studio-foundation` | #175    | `b1007415`  | `apps/web/src/components/studio/*`, `apps/web/src/data/3d/models.json`                            |
| WP8   | This report, the delivery note and the bundle             | `docs/m0-final-report`      | this PR | —           | this file, `m0-program-delivery.md`, `scripts/bundle-evidence-m0.sh`                              |

All 14 are open against `feat/vision-phase-a` (#163–#175 and #176; read from the repository's pull-request list, 2026-12-12 11:20 +02:00). None is merged.

---

## 3. The measurement that decides the landing order

### 3.1 What `verify` said, branch by branch

Measured on 2026-12-12 with a local PostgreSQL 16.6, one separate worktree per branch, no edit to any branch:

| Branch                     | PR   | `verify`           | Detail                                                  |
| -------------------------- | ---- | ------------------ | ------------------------------------------------------- |
| `test/api-coverage`        | #167 | **green** (exit 0) | 135 tests pass; coverage 97.6 % lines / 90.2 % branches |
| `chore/db-constraints-fix` | #163 | red                | 15 of 112 API tests fail                                |
| `chore/ci-gates`           | #164 | red                | 15 of 112 API tests fail                                |
| `perf/web-lighthouse`      | #166 | red                | 15 of 112 API tests fail                                |
| `perf/api-hardening`       | #165 | red                | 4 of 112 API tests fail                                 |

قياس سابق على نفس الـcommit أعطى 134 لأن اختبار rate-limit-redis يتخطى بدون TEST_REDIS_URL؛ العدد الكلي 135.

`lint`, `format:check`, `typecheck`, `check:contrast` and `check:licenses` passed on all five branches. The failures are all in the API suite, and they have two causes:

1. **`GET /vehicles/:id` answers 500** — `missing FROM-clause entry for table "img"`. The detail query selects `img.storage_key / img.alt_text / img.license_type` but the `LATERAL` join that defines `img` exists only in the list query. Introduced by `3b6c719`; `main`'s suite is green, so it is a sprint regression on `feat/vision-phase-a`, not old debt.
2. **`docs/api/openapi.json` is stale** — the `VehicleDetail` fields added this sprint (`acceleration0To100`, `cylinders`, …) were never regenerated into it, a +193-line difference.

#165 carries fix 1 only, which is why it fails 4 tests instead of 15: its four failures are the stale contract alone. #167 carries both fixes, which is why it is the only green branch.

### 3.2 What that means for landing

- **#167 lands first.** It is the branch that carries both repairs, and it is the only one whose suite is green.
- **The other four rebase onto it.** #165 then needs only the regenerated `openapi.json`; #163, #164 and #166 need nothing beyond the rebase.
- **Repeating the fix on four branches is rejected.** Four copies of the same query repair would conflict on `vehicles.service.ts` and leave four branches to reconcile by hand.

This is a sequencing recommendation, not a merge: no branch was merged, and merging stays with the owner.

---

### 3.3 Hosted CI: the runs exist, and they are red

The repository is public, so GitHub Actions is free on it and hosted runs do happen: **677 runs** are recorded on it as of 2026-12-12 11:20 EET. Every M0 branch has a run, triggered by its push.

| Branch                               | Run         | State at 11:20 EET |
| ------------------------------------ | ----------- | ------------------ |
| `chore/db-constraints-fix`           | 48943632967 | completed, failure |
| `chore/ci-gates`                     | 48943925592 | completed, failure |
| `perf/api-hardening`                 | 48944108989 | completed, failure |
| `perf/web-lighthouse`                | 48944307712 | completed, failure |
| `test/api-coverage`                  | 48944498945 | completed, failure |
| `infra/neon-free`                    | 48954793679 | completed, failure |
| `infra/vercel-preview`               | 48954796266 | in progress        |
| `infra/r2-storage`                   | 48954797692 | in progress        |
| `docs/adr-m0`                        | 48954551868 | completed, failure |
| `feat/db-schema-v2`                  | 48955100530 | completed, failure |
| `feat/vdv-system`                    | 48954797895 | in progress        |
| `feat/license-policy`                | 48954693047 | completed, failure |
| `feat/3d-studio-foundation`          | 48955859593 | in progress        |
| `docs/m0-final-report` (this branch) | 48956908552 | queued             |

The hosted API suite agrees with the local one: on #167's run, **`Lint, format, types` and `API tests with coverage gate (80 %)` passed**, while the web build, admin e2e, database and axe/Lighthouse jobs failed. That is the same picture §3.1 gives locally — the detail-500 and the stale contract are what break the API job on the other branches.

One correction this report makes to its own sources: the WP1.2 report (`chore/ci-gates`, #164) states that no GitHub Actions result exists for this work because the account's Actions allowance is spent until January. That is wrong — the repository is public and Actions is free on it. The WP1.2 report carries the same wrong sentence on its own branch; correcting it there is not part of this PR.

---

## 4. Package findings

### WP1 — the four foundation PRs and the one that carries the repair

- **#163** repairs the constraint suite after migration 0008 deliberately dropped the 0003 spec-block triggers. The owner's decision (12 Dec) was that the removal is intentional and the tests follow it, not the triggers. The suite goes back to 87 rows (86 calls + 1 direct row); the six tests that used to assert the 0003 rule now assert the 0008 rule (a second trim may share a spec block; the same car row twice is still refused). Precision note from the branch: 0008 drops **two** triggers, not three — the "3" in the earlier report was the number of tests left without a result row.
- **#164** measures the eight CI jobs locally and adds two missing gates: `pnpm check:contrast` in `quality`, and `pnpm --filter @gap/db test:mutations` in `database`. It also records that every state in that report is a local run of the same command. Its stated reason — that the account's Actions allowance is spent — is **wrong, and corrected here**: the repository is public, so Actions is free on it, and the repository carries 677 hosted runs. What is true is narrower: none of that branch's own jobs had a hosted result when it measured. Hosted runs were triggered for every M0 branch afterwards, and §3.3 records their state. The repository has one workflow, `.github/workflows/ci.yml`, with 8 jobs; there is no `verify.yml`, and `pnpm verify` is not the whole gate set (it runs lint, format, typecheck, test, contrast, licences — not the build, bundle budget, axe, Lighthouse, e2e or compose).
- **#165** rewrites the catalogue page as one statement in two phases (page ids first, summary columns for those rows only), adds the read indexes, and sets the cache policy through HTTP `Cache-Control` plus a small in-process interceptor — NestJS has no `@Cache` decorator and the repo has no cache-manager dependency, so nothing was invented. Measurements ran against PGlite, so the before/after pairs are comparable but the absolute numbers are not production numbers.
- **#166** loads the four catalogue card pictures lazily and declares the Arabic face only on Arabic pages. `next/image` was measured and rejected: with default settings the optimiser re-encodes to WebP/AVIF (forbidden by the owner's format rule), and forcing the source format makes Next serve JPEG bytes under `image/apng`; importing it also added 5 kB to first-load JS against a gate already over its limit. The `/[locale]` route stays at 122 kB against a 114 kB limit — 14 gate breaches before and after, unchanged by this branch.
- **#167** raises API coverage to 97.6 % lines / 90.2 % branches with contract tests for vehicles, auth and admin, fixes the detail-500, and regenerates `openapi.json`. It is the branch §3.2 depends on.

### WP2 — infrastructure prepared, nothing wired

- **#170** is the owner's Neon setup sheet plus `infra/neon/schema.sql`, generated from the migrations. **The schema file was never executed against a Postgres server**: it is generated text, not a verified bootstrap. No Neon project exists.
- **#171** documents the Vercel preview and deliberately adds **no** `vercel.json`: that file is added by #149 (`deploy/preview-config`), still open, and already carries every key the order named (framework, frozen install, `pnpm build`, `fra1`, silent GitHub, four security headers). Two branches adding the same path would leave the owner reconciling copies.
- **#172** prepares the R2 layout, the free-tier arithmetic (10 GB-month; one upload ≈ four objects ≈ 600 kB, so on the order of 16,000 pictures) and `scripts/upload-to-r2.ts`. **The signature was never exercised against a real bucket** — there is no R2 credential and no bucket in this programme, so the signing code is written and reviewed, not proven.

### WP3 — sixteen decisions recorded

`docs/adr/ADR-0002` … `ADR-0017` plus `template.md` and `docs/decisions.md`. Status: **14 ACCEPTED, 2 DRAFT** — ADR-0003 (vehicle images) and ADR-0012 (legal review before launch) stay draft because both wait on an owner decision. The branch is stacked on #160 (`chore/adr-status`), which is still open.

### WP4 — schema v2 verified on PGlite

Migration `2026121201_0010_unified_schema.sql` adds **16 entities: 14 new tables plus `brands` and `users` extended by ALTER**. Four name conflicts with the existing schema were resolved before writing SQL; two worth naming: `favorites` became `user_favorites` and `assets_3d` became `model_assets_3d`, because reusing the old names would drop constraints that already exist. Twelve assertions pass: the chain `0001…0008` applies in order, the 111-car catalogue imports, 0010 leaves v1 rows intact (a v1 brand keeps its name and gains `name_en`), and the Down Migration returns the schema to the exact shape it had, fingerprint included. Everything ran on PGlite — a real Postgres engine in WASM, not a server and not Docker.

### WP5 — the verification trail

`verification_audit` is append-only: a record's level is the newest row for `(table_name, record_id)`, and a correction is a new row, never an edit. Levels are `verified` (two independent sources agree), `possible` (one source, never shown as confirmed) and `unknown`. The generated report audits **889 rows across 17 catalogue tables plus `models` and `variants` when they exist**: **0 verified (0.0 %), 0 possible (0.0 %), 889 unknown (100.0 %), 0 low-confidence**. `scripts/verify-data.ts` is read-only. `packages/db/src/generated/db-types.ts` was updated by hand on this branch, because the generator's full output breaks `apps/api` and `apps/web` once `year`/`trim` become nullable.

### WP6 — licence policy and its gate

ADR-0018 (images) and ADR-0019 (3D) are ACCEPTED, and `scripts/check-license-compliance.ts` runs in the `quality` CI job. It reads both the on-disk licence records and, when `DATABASE_URL` is set, the `asset_licenses` rows and the five tables that point at them. A record dated before the policy is reported as legacy debt and does not fail the run (`--strict` fails on it), because a policy cannot rewrite history and order 005 forbids editing an existing licence record.

The measurement on `docs/licenses/images.json`, taken on this branch head:

| Measure                                               | Count                                |
| ----------------------------------------------------- | ------------------------------------ |
| Asset records                                         | 16                                   |
| Records carrying a `licenseType` field                | **0** (none of the 16 has the field) |
| `commercialUseAllowed: "UNKNOWN"`                     | 5                                    |
| No `commercialUseAllowed` field at all                | 8                                    |
| `commercialUseAllowed` naming an in-house origin      | 3                                    |
| Files covered by the single `cars-pass-images` record | 54                                   |

So 13 of the 16 records carry no recorded commercial-use permission, and the whole `apps/web/public/cars` set (54 files) hangs on one record. That is the licence debt the gate now prints on every run.

### WP7 — the studio, honestly counted

**Six of the twenty features work, not seven.** The interior view is not one of them: the models carry no cabin, so the "interior" control shows an empty shell, and it is now declared not working rather than counted. Working: exterior view, colours, wheels, spoiler, body kit, save. Limits, all stated on the page:

- wheels work on the two test models only — each has a single wheel set, so the control locks and says why;
- spoiler and body kit are shapes drawn in the browser, not licensed parts, and the page says so;
- no dependency was added: `@react-three/fiber` and `drei` are not in the tree, so the viewport is plain `three.js`;
- `/[locale]/studio` measures **113 kB against a 113 kB limit** — zero headroom, the next change to that route breaks the gate.

---

## 5. What was not done, and why

| Item                                                                     | Why                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Merge, deploy, tag, force-push, push to `main`                           | Forbidden by the owner's rules for this order; every branch is open and untouched                                                                                                                                                    |
| `gh release` / bundle as a release asset                                 | A release creates a tag, and tags are forbidden; the bundle stays outside git                                                                                                                                                        |
| The bundle committed to git                                              | The order says the bundle is not committed; only the report and its SHA are                                                                                                                                                          |
| `chore/db-types-refresh` (regenerating `db-types.ts` for the whole repo) | **Delivered as #176** on 12 Dec (`8b487cb` + `e12d0c5`, 9 files, +292/−36). The generated file was stale before it: `start_year`/`model_year`/`trims.name` were non-nullable and `acceleration_0_100_s` was `number`. Regenerated from the branch's own chain; the web and API now carry `null` and show — in both languages, with no default year. WP5's hand edit covered only what VDV needed                                                                                                                                                 |
| Running `infra/neon/schema.sql` on a Postgres server                     | No server in this programme; the file is generated, not proven                                                                                                                                                                       |
| R2 signing against a bucket                                              | No bucket and no credential in this programme                                                                                                                                                                                        |
| Creating the Neon or Vercel project                                      | Owner steps; both need his account and his decision                                                                                                                                                                                  |
| Clearing the image licence debt                                          | Owner decision; editing an existing licence record is forbidden by the order                                                                                                                                                         |
| 14 of the studio's 20 features                                           | Declared M8                                                                                                                                                                                                                          |
| Making the data verified                                                 | Requires two independent sources per value; the trail records the gap rather than inventing levels                                                                                                                                   |
| Hosted CI results                                                        | The runs exist and they are red (§3.3): at 11:20 EET on 12 Dec, 9 of the 14 branches had completed with failure, 4 were still running and this branch's run was queued. A green hosted run needs #167 to land and the rest to rebase |

---

## 6. Open decisions

**Owner**

1. Image licence: 13 of 16 records have no recorded commercial-use permission and 54 car files hang on one record. Confirm ownership per record, or replace the pictures.
2. ADR-0003 (vehicle images) and ADR-0012 (legal review) stay DRAFT until he decides.
3. Studio: fund the interior models (cabin geometry) or keep the interior out of the feature count.
4. Neon region: Frankfurt (matches `fra1`) or Singapore if Gulf traffic dominates — a recommendation, no latency was measured.

**Supervisor / programme**

1. Landing order: #167 first, then rebase the rest (§3.2).
2. `/[locale]` bundle budget: 122 kB against a 114 kB limit; `/[locale]/studio` 113 kB against 113 kB. Raise the limits or split the routes.
3. #176, the `db-types.ts` refresh — delivered 12 Dec, waiting to be reviewed.
4. Branch protection on `main` and `feat/vision-phase-a` — still not enabled.

---

## 7. Constraints verified

- [x] No merge
- [x] No deploy
- [x] No tag
- [x] No force-push
- [x] No push to `main`
- [x] No secret in any branch
- [x] No licence record edited
- [x] No generated picture switched to displayed
- [x] No owner decision taken on the owner's behalf
- [x] The bundle is not committed; only this report and its SHA are

---

## 8. The evidence bundle

- Built by `scripts/bundle-evidence-m0.sh`; checked by `scripts/verify-bundle.sh`.
- SHA256 in `docs/reports/m0-bundle-sha256.txt` (the only part of the bundle that is committed).
- It carries the git state of the branch, the check logs produced on this commit, this report, the delivery note, and **the work packages' own reports read out of their own branches** (`git show origin/<branch>:<path>`) — none of those branches is merged, so `docs/reports/` on this branch holds none of them. `sources.tsv` inside the bundle names the branch, the path and the blob hash of every file it pulled, so each artifact can be traced back.

What the bundle does **not** carry: a full `pnpm test` pass. This box has no Postgres server, no Docker and no Chrome, and PGlite is not a dependency of this base, so the API suite stops at `ECONNREFUSED 127.0.0.1:5432`. `verify.log` records exactly that; lint, format, typecheck, contrast and licences pass on this commit. The per-branch test numbers in §3.1 come from the verification run that had a database.

---

## 9. How to reproduce

```bash
git fetch origin
git checkout docs/m0-final-report
bash scripts/bundle-evidence-m0.sh
bash scripts/verify-bundle.sh .evidence-m0/evidence-m0-<ts>.tar.gz
```

The bundle script pulls each work package's report from its branch, so it needs the branches fetched (`git fetch origin`). It runs the check set it can run in this box and records the rest as not run, rather than writing a log it did not produce.

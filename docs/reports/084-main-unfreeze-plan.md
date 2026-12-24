# Order 084 — plan for unfreezing `main` (the 329-commit reconciliation)

**خلاصة:** `main` متجمّد عند `5eee759` منذ 12 ديسمبر، و`feat/vision-phase-a` قبله بـ**329 كوميت** و**1,114 ملفاً** (+201,314/−4,669) و**18 migration جديدة**. الخطة أدناه لا تلمس `main`: هي توصية ومسار تنفيذ ومعايير Go/No-Go وخطة تراجع. التوصية الهندسية: **لا يُفكّ التجميد الآن**؛ بعد 085–087 وبعد سلسلة المرحلة الأولى (#255 → #260) وبعد PR واحد للدمج بنوع Merge Commit (لا squash)، مع فرع نسخة احتياطية وخطة تراجع مكتوبة.

Measured 2026-12-19 18:11–18:20Z against `main = 5eee7594556e7cd2fbcfbcad1e25c8d3243bd4a7` and `feat/vision-phase-a = 406f9c80cf2298983c5bd179941263fe89d3c0fd`.

## 1. The size of the delta

`git diff --shortstat origin/main...origin/feat/vision-phase-a` → **1,114 files changed, 201,314 insertions(+), 4,669 deletions(-)**.
`git diff --name-status …` → **964 added, 122 modified, 27 deleted, 1 renamed**.

| Area            | Files | Added lines | Deleted lines |
| --------------- | ----- | ----------- | ------------- |
| `apps/web`      | 256   | 11,159      | 1,672         |
| `apps/api`      | 133   | 22,418      | 382           |
| `packages/db`   | 39    | 6,557       | 167           |
| `packages/ui`   | 4     | 53          | 26            |
| `docs`          | 488   | 30,790      | 2,341         |
| `scripts`       | 124   | 104,683     | 0             |
| `data`          | 32    | 22,102      | 4             |
| everything else | 38    | 3,552       | 77            |

Two facts a reviewer should see before deciding:

- **`scripts` +104,683 lines** is not code growth: it is the parts and fitment feeds (`scripts/parts/feeds/ngk-2026-fitments.json` alone is 3.8 MB) plus the ingestion and sourcing CLIs. Merging is cheap; reading the diff is not.
- **The tree is 108.7 MiB** (1,749 files at phase-a), of which the largest blobs are HDRI environments (6.4 MB, 5.5 MB) and GLB models (2.0 MB). Git history keeps every version of them.

## 2. Migrations that have never reached `main`

18 new migration files, all additive, in number order:

```
0010_schema_hardening            0016_translations                0026_manufacturers_source_required
0011_search_functions            0018_cc_by_sa_rejected           0027_seed_backfill
0012_confidence_guard            0019_image_cleanup               0028_parts_expansion
0013_currencies                  0022_parts_and_service_centers   0041_vehicle_figures
0014_contact_users               0023_extend_approve_verified     0042_licence_scope
0015_outreach                    0024_manufacturers_provenance
                                 0025_push_notifications
```

Risks:

1. **Ordering is safe only as a whole.** `main` has 0001–0009; the new files depend on each other (0011's functions are used by 0012's guard; 0023 extends a function 0022 creates; 0027 backfills rows that 0010's columns allow). Applying a subset — for instance cherry-picking 0042 because a PR needs `asset_licenses.license_scope` — would fail or, worse, half-apply.
2. **Rollback is not symmetric.** The 9 December audit of `0001→0021` on an isolated database recorded that the Down path fails at `0006` on real data. A merge that runs these migrations forward has **no scripted way back**; the rollback is a database restore, and there is no production database yet (Neon was deleted 4 Dec), so the cost today is zero and the cost after launch is not.
3. **`0040` is not on phase-a.** The service-centres migration lives on the WP45b branch (#252/#261), so the migration set on the merge day will be 18 files **plus** whatever #261 and #260 add. The register in `docs/migrations-numbering.md` reserves the numbers; it does not prove the files are on the branch.
4. **Seed changes**: 0027 moves legacy seed rows back to `unverified`. On an empty database it is a no-op; on a database that already ran the old seed it rewrites verification state. The merge plan must say which database it targets (today: none).

## 3. The phase guard after a merge

- `apps/api/src/config/phase.ts` refuses a non-`private` phase unless `GAP_LICENSED_ASSETS_CONFIRMED=true`, every origin is https and non-localhost, and the zero-spend phase is explicitly ended. Default with no env is `private`.
- `apps/web/scripts/check-phase.mjs` mirrors it for the web build and start.
- Measured on `406f9c80`: `pnpm test:phase` → **12 pass, 0 fail**; `pnpm check:phase` → `phase gate: ok (GAP_PHASE=private, localhost only)`.
- The PR #251 audit (in `084-pr-queue-audit.md`) confirms the versioned API surface does not open marketplace, compare, garage, public registration or any price route.

**Conclusion:** merging phase-a into `main` does not, by itself, make anything public. The guard is the switch, and it is off.

## 4. Risk map

| #   | Risk                                                                        | Likelihood       | Impact                          | Mitigation                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------- | ---------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Migrations applied against a database that is not empty                     | Medium           | High (half-applied schema)      | Merge only with an empty staging DB first; record `pnpm db:migrate:deploy` output; never cherry-pick migrations                                                                   |
| 2   | The 3D catalogue ships 15 models where the last public build had 72         | **Certain**      | Medium (visible product change) | The drop is the corrected measurement, not a regression; say so in the release note, and let the owner decide whether to ship 15 or hold the catalogue                            |
| 3   | A merge swallows unreviewed branch work                                     | Medium           | High                            | Merge **only** phase-a → main; every feature branch enters phase-a through its own PR with a reviewer verdict                                                                     |
| 4   | CI on `main` goes red after the merge because the workflows differ          | Low              | Medium                          | Phase-a's CI is green on `406f9c8`; run the same four workflows on the merge commit before tagging                                                                                |
| 5   | Squash loses D4/PR provenance the reviewer tracks                           | High if squashed | High                            | Merge commit only; the order forbids squash for this reason                                                                                                                       |
| 6   | The repo is public, so the merge publishes docs/evidence that were internal | Medium           | Medium                          | The tree is already public at `feat/vision-phase-a`; a merge changes the default branch, not the visibility. A content review of `docs/reports/evidence/` is still worth one pass |
| 7   | GitHub Pages keeps serving a stale build                                    | High             | Low                             | `gh-pages` is at `95592a3`; re-deploy from the merge commit or leave Pages off until the server-rendered build replaces it                                                        |
| 8   | The merge lands while Order 085 is rewriting catalogue data                 | High             | High                            | Sequence: 085 → 086 → 087, then merge                                                                                                                                             |

## 5. Recommendation: when to unfreeze

**Not now.** The merge is technically easy (phase-a is a fast-forward-shaped ancestor of nothing else; the diff is large but additive) and organisationally expensive: Order 085 is rewriting catalogue data on its own branch, #260 is still in review, and the 3D published set (15) is smaller than anything previously shown. Merging first would force 085 and 260 to rebase onto a new `main` mid-flight.

Proposed sequence:

1. **Order 085** completes the catalogue data work and lands on phase-a through its own PR.
2. **#260** (phase-01 fixes) merges into `feat/m2-3d-catalogue-1000`, then that branch merges into phase-a.
3. **#261** merges into phase-a (it is ready today; it can go first without waiting).
4. **A dry run**: a `release/phase-a-merge` PR from `feat/vision-phase-a` into `main`, left open, with the four workflows green on its merge commit and the migration run on an empty database.
5. **The owner's written approval**, then merge with a **merge commit**, then a draft tag `v0.3.0-rc1` (the order forbids a tag without the owner's word; this is the plan for when he gives it).

Criteria the owner can decide on, in his terms: (a) does he want 15 3D models visible or the catalogue hidden until 085 finishes; (b) does he accept that the first migration run has no scripted rollback; (c) does he want the merge before or after the reviewer signs #260.

## 6. Safe merge strategy (plan only — nothing executed)

| Element           | Plan                                                                                                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backup            | Branch `backup/main-pre-unfreeze-5eee759` created **at** `5eee759` before the merge, pushed, never deleted. Nothing else on it.                                                                                     |
| Merge shape       | A **Release PR** `feat/vision-phase-a` → `main`, **Merge Commit** (never squash, never rebase). The PR body carries the migration list, the four workflow runs on the merge commit, and the rollback section below. |
| Tag               | `v0.3.0-rc1`, **draft**, created only after the owner's written approval and after the merge commit is green. No tag on a red commit.                                                                               |
| Branch protection | Not changed by this order. If `main` is protected, the merge goes through the PR, which is the shape above anyway.                                                                                                  |
| Freeze window     | Between step 4 and step 5 no other branch merges into phase-a, so the dry run stays representative.                                                                                                                 |

**Rollback plan**

| Layer           | How to undo                                                                                                                                                                                                 | Residual cost                                   |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Code            | `git revert -m 1 <merge-commit>` on `main` (a merge commit, so revert is well-defined), or reset `main` to the backup branch with the owner's approval — a force-push, which this order forbids without him | none                                            |
| Database        | No Down path past `0006`. Restore from the pre-merge dump. Today there is no production DB, so this is a rehearsal; after launch it is the only path                                                        | data written between merge and rollback is lost |
| GitHub Pages    | Re-run the Pages deploy from the previous commit, or disable Pages until the server-rendered build replaces it                                                                                              | a stale preview for as long as it takes         |
| Vercel previews | Redeploy the previous deployment from the dashboard                                                                                                                                                         | none                                            |

## 7. Go / No-Go gates

Go only if **all** of these hold on the merge commit:

1. `ci.yml`, `a11y.yml`, `data-ci.yml`, `3d-ci.yml` all green on the merge commit (run ids recorded in the release PR).
2. `pnpm db:migrate:deploy` applied cleanly to an **empty** Postgres 16, and the migration count matches the files on the branch.
3. `pnpm test:phase` 12/12 and `pnpm check:phase` prints `private`.
4. `pnpm validate:models` green, with the published count stated in the PR body.
5. `pnpm lint && pnpm format:check && pnpm typecheck` exit 0 on the merge commit.
6. The reviewer has signed #260 (or the owner has said in writing that it ships unreviewed).
7. The backup branch exists and is pushed.
8. The owner has said "merge" in writing, for this merge.

No-Go if any of: a red workflow on the merge commit; a migration applied out of order or to a non-empty database; a squash merge proposed; a tag proposed before the owner's word; or Order 085 still open.

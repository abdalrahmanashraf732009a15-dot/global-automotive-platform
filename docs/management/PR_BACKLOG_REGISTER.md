# PR backlog register — all open pull requests at main `8e9e408`

**خلاصة بالعربية:** هذا سجل لكل Pull Request مفتوح وقت المراجعة، عددها 14، وكل حقل فيه مأخوذ من واجهة GitHub نفسها لا من الذاكرة: الرقم، العنوان، الفرع الأساسي، فرع التعديل، هل هو Draft، هل هو قابل للدمج، هل تغييره موجود فعلًا في main، هل يعتمد على PR آخر، هل يحتاج إعادة بناء، والتوصية. لم أغلق أي PR ولم أعدّل أي واحد منها، والتوصية مقترح للمراجع والمالك فقط.

**Method.** `gh pr list --state open --limit 100 --json …` returned 14 PRs. For each one, "change already in main" is `git merge-base --is-ancestor <head OID> origin/main` (yes means the branch's commits are contained in main). "Commits behind main" is the GitHub compare API `main...<head>` (`behind_by`). "Depends on another PR" is read from the PR's base branch and its body, and the base branch is named in the table. Nothing here was measured from memory or from an earlier report.

**Recommendation vocabulary** is the work order's: KEEP (احتفاظ), RE-REVIEW (إعادة مراجعة), UPDATE (تحديث), PROPOSE CLOSE (إغلاق مقترح). Every PROPOSE CLOSE is a proposal for the reviewer and the owner; no PR was closed, edited, retargeted or merged in this audit.

## Summary

| Count                                | Value                  |
| ------------------------------------ | ---------------------- |
| Open PRs (recounted from the API)    | 14                     |
| Draft                                | 8                      |
| Not draft                            | 6                      |
| CONFLICTING with main                | 2 (#62, #54)           |
| Change already in main               | 1 (#57)                |
| Base branch is not `main`            | 4 (#57, #48, #45, #31) |
| Behind main by more than 100 commits | 12                     |
| Recommended PROPOSE CLOSE            | 2 (#57, #45)           |

Counts above are computed from the same `gh pr list --state open` payload the detail table is built from, not typed by hand: 8 of the 14 PRs report `isDraft: true` and 6 report `false`. PR #66, the pull request that carries this register, is itself open and draft and is **not** counted here, because it did not exist when the open set was counted.

## Register

### PR #62 — Design pass 1: cinematic stage, two-tone display type, pill chrome

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #62                                                                                  |
| Title (verbatim from the API)                      | Design pass 1: cinematic stage, two-tone display type, pill chrome                   |
| Base branch                                        | `main`                                                                               |
| Head branch                                        | `feat/design-system-pass1`                                                           |
| Draft?                                             | yes                                                                                  |
| Mergeable?                                         | `CONFLICTING` (`mergeStateStatus` `DIRTY`)                                           |
| Change already in main?                            | no                                                                                   |
| Depends on another PR?                             | no                                                                                   |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 86 commits behind main, 4 ahead                                                |
| Size                                               | 11 files, +778 / -19                                                                 |
| Last updated                                       | 2026-12-05                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/62 |
| Recommendation                                     | **UPDATE** (تحديث)                                                                   |

Why: Draft design pass; conflicts with main and is 86 commits behind. It cannot be judged until it is rebased and a fresh run exists on the new head.

### PR #57 — feat(s04): the studio stack replayed onto feat/s04-enforcement (replaces #43)

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #57                                                                                  |
| Title (verbatim from the API)                      | feat(s04): the studio stack replayed onto feat/s04-enforcement (replaces #43)        |
| Base branch                                        | `feat/s04-enforcement`                                                               |
| Head branch                                        | `feat/s04-studio-compare-fitment-r2`                                                 |
| Draft?                                             | no                                                                                   |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                             |
| Change already in main?                            | yes                                                                                  |
| Depends on another PR?                             | yes — base is `feat/s04-enforcement`, no open PR for that base                       |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 34 commits behind main, 0 ahead                                                |
| Size                                               | 136 files, +59392 / -19504                                                           |
| Last updated                                       | 2026-12-06                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/57 |
| Recommendation                                     | **PROPOSE CLOSE** (إغلاق مقترح)                                                      |

Why: Its head is already an ancestor of main: the change is in main. Keeping it open holds a stale stack; the disposition is the owner's, not mine.

### PR #55 — fix(db): detect direct invocation by path, not by a hand-built file:// string

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #55                                                                                  |
| Title (verbatim from the API)                      | fix(db): detect direct invocation by path, not by a hand-built file:// string        |
| Base branch                                        | `main`                                                                               |
| Head branch                                        | `fix/seed-entry-guard`                                                               |
| Draft?                                             | yes                                                                                  |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                             |
| Change already in main?                            | no                                                                                   |
| Depends on another PR?                             | no                                                                                   |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 144 commits behind main, 3 ahead                                               |
| Size                                               | 6 files, +103 / -2                                                                   |
| Last updated                                       | 2026-12-05                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/55 |
| Recommendation                                     | **UPDATE** (تحديث)                                                                   |

Why: Draft, mergeable, 144 commits behind main. Its evidence predates main's tip, so a rebase and a fresh run are needed before any review.

### PR #54 — fix(web): resolve script-relative paths with fileURLToPath, not .pathname

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #54                                                                                  |
| Title (verbatim from the API)                      | fix(web): resolve script-relative paths with fileURLToPath, not .pathname            |
| Base branch                                        | `main`                                                                               |
| Head branch                                        | `fix/lighthouse-file-urls`                                                           |
| Draft?                                             | yes                                                                                  |
| Mergeable?                                         | `CONFLICTING` (`mergeStateStatus` `DIRTY`)                                           |
| Change already in main?                            | no                                                                                   |
| Depends on another PR?                             | no                                                                                   |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 144 commits behind main, 3 ahead                                               |
| Size                                               | 6 files, +102 / -4                                                                   |
| Last updated                                       | 2026-12-05                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/54 |
| Recommendation                                     | **UPDATE** (تحديث)                                                                   |

Why: Draft and CONFLICTING with main, 144 behind. The conflict has to be resolved before anyone can review it.

### PR #53 — fix(dataset): a field the row never read is not_recorded, not unavailable

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #53                                                                                  |
| Title (verbatim from the API)                      | fix(dataset): a field the row never read is not_recorded, not unavailable            |
| Base branch                                        | `main`                                                                               |
| Head branch                                        | `fix/dataset-not-recorded`                                                           |
| Draft?                                             | yes                                                                                  |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                             |
| Change already in main?                            | no                                                                                   |
| Depends on another PR?                             | no                                                                                   |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 144 commits behind main, 1 ahead                                               |
| Size                                               | 32 files, +165 / -2                                                                  |
| Last updated                                       | 2026-12-05                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/53 |
| Recommendation                                     | **UPDATE** (تحديث)                                                                   |

Why: Draft, mergeable, 144 behind. Rebase and a fresh run first.

### PR #51 — data(wave 1): the three Wave 1 rows, cut from main (supersedes #45)

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #51                                                                                  |
| Title (verbatim from the API)                      | data(wave 1): the three Wave 1 rows, cut from main (supersedes #45)                  |
| Base branch                                        | `main`                                                                               |
| Head branch                                        | `data/s04-wave1-narrow-3`                                                            |
| Draft?                                             | yes                                                                                  |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                             |
| Change already in main?                            | no                                                                                   |
| Depends on another PR?                             | no                                                                                   |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 144 commits behind main, 1 ahead                                               |
| Size                                               | 11 files, +1422 / -138                                                               |
| Last updated                                       | 2026-12-05                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/51 |
| Recommendation                                     | **RE-REVIEW** (إعادة مراجعة)                                                         |

Why: Draft, cut from main, supersedes #45. Rebase and re-review; #45 becomes redundant.

### PR #48 — fix(admin): label every user role and account status, and test for it

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #48                                                                                  |
| Title (verbatim from the API)                      | fix(admin): label every user role and account status, and test for it                |
| Base branch                                        | `feat/s04-studio-compare-fitment`                                                    |
| Head branch                                        | `fix/admin-enum-labels`                                                              |
| Draft?                                             | no                                                                                   |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                             |
| Change already in main?                            | no                                                                                   |
| Depends on another PR?                             | yes — base is `feat/s04-studio-compare-fitment`, no open PR for that base            |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 144 commits behind main, 49 ahead                                              |
| Size                                               | 11 files, +196 / -11                                                                 |
| Last updated                                       | 2026-12-05                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/48 |
| Recommendation                                     | **UPDATE** (تحديث)                                                                   |

Why: Base is `feat/s04-studio-compare-fitment`, which has no open PR, so this cannot merge as it stands. Retarget to main (or onto whatever replaced that branch) and re-review.

### PR #46 — docs(s04): free 3D asset and fitment sourcing audit

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #46                                                                                  |
| Title (verbatim from the API)                      | docs(s04): free 3D asset and fitment sourcing audit                                  |
| Base branch                                        | `main`                                                                               |
| Head branch                                        | `docs/3d-free-sourcing-audit`                                                        |
| Draft?                                             | yes                                                                                  |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                             |
| Change already in main?                            | no                                                                                   |
| Depends on another PR?                             | no                                                                                   |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 145 commits behind main, 3 ahead                                               |
| Size                                               | 1 files, +101 / -0                                                                   |
| Last updated                                       | 2026-12-05                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/46 |
| Recommendation                                     | **RE-REVIEW** (إعادة مراجعة)                                                         |

Why: Docs only, draft, 145 behind. Rebase and re-review; nothing to merge into code.

### PR #45 — data(wave 1): BMW 3 Series Saloon 320i, hand-read from the official brochure

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #45                                                                                  |
| Title (verbatim from the API)                      | data(wave 1): BMW 3 Series Saloon 320i, hand-read from the official brochure         |
| Base branch                                        | `data/wave1-c`                                                                       |
| Head branch                                        | `data/s04-wave1-narrow-2`                                                            |
| Draft?                                             | yes                                                                                  |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                             |
| Change already in main?                            | no                                                                                   |
| Depends on another PR?                             | yes — base is `data/wave1-c`, open PR #41                                            |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 147 commits behind main, 5 ahead                                               |
| Size                                               | 12 files, +1485 / -147                                                               |
| Last updated                                       | 2026-12-05                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/45 |
| Recommendation                                     | **PROPOSE CLOSE** (إغلاق مقترح)                                                      |

Why: Base is #41's branch and #51 supersedes it. Two PRs carrying the same three rows is a merge hazard; proposing close on this one keeps the newer.

### PR #44 — docs: night-shift reviewer pack

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #44                                                                                  |
| Title (verbatim from the API)                      | docs: night-shift reviewer pack                                                      |
| Base branch                                        | `main`                                                                               |
| Head branch                                        | `docs/s04-night-pack`                                                                |
| Draft?                                             | yes                                                                                  |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                             |
| Change already in main?                            | no                                                                                   |
| Depends on another PR?                             | no                                                                                   |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 186 commits behind main, 6 ahead                                               |
| Size                                               | 2 files, +336 / -0                                                                   |
| Last updated                                       | 2026-12-05                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/44 |
| Recommendation                                     | **KEEP** (احتفاظ)                                                                    |

Why: A reviewer report, draft by design. Keep as the record of that shift; it is not for merge.

### PR #42 — ci: cut CI cost without weakening a gate (route heavy jobs to the PR, cache browsers, cancel superseded runs)

| Field                                              | Value                                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Number                                             | #42                                                                                                           |
| Title (verbatim from the API)                      | ci: cut CI cost without weakening a gate (route heavy jobs to the PR, cache browsers, cancel superseded runs) |
| Base branch                                        | `main`                                                                                                        |
| Head branch                                        | `ci/cost`                                                                                                     |
| Draft?                                             | no                                                                                                            |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                                                      |
| Change already in main?                            | no                                                                                                            |
| Depends on another PR?                             | no                                                                                                            |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 148 commits behind main, 2 ahead                                                                        |
| Size                                               | 1 files, +81 / -2                                                                                             |
| Last updated                                       | 2026-12-05                                                                                                    |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/42                          |
| Recommendation                                     | **RE-REVIEW** (إعادة مراجعة)                                                                                  |

Why: Rewrites the CI workflow. It needs a fresh run on a rebased head and the reviewer's explicit ruling, because CI changes are exactly what the standing rules fence off.

### PR #41 — data(wave 1): BMW X6, Mercedes C-Class and Audi A6 Sedan with per-row provenance (split out of #38)

| Field                                              | Value                                                                                               |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Number                                             | #41                                                                                                 |
| Title (verbatim from the API)                      | data(wave 1): BMW X6, Mercedes C-Class and Audi A6 Sedan with per-row provenance (split out of #38) |
| Base branch                                        | `main`                                                                                              |
| Head branch                                        | `data/wave1-c`                                                                                      |
| Draft?                                             | no                                                                                                  |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                                            |
| Change already in main?                            | no                                                                                                  |
| Depends on another PR?                             | no                                                                                                  |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 147 commits behind main, 1 ahead                                                              |
| Size                                               | 12 files, +2761 / -202                                                                              |
| Last updated                                       | 2026-12-05                                                                                          |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/41                |
| Recommendation                                     | **RE-REVIEW** (إعادة مراجعة)                                                                        |

Why: Dataset rows. Its merge order against #51 and #45 decides which rows land; re-review together, not one at a time.

### PR #40 — data: restore the missing "unavailable" entries and run verify.py in CI (split out of #38)

| Field                                              | Value                                                                                      |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Number                                             | #40                                                                                        |
| Title (verbatim from the API)                      | data: restore the missing "unavailable" entries and run verify.py in CI (split out of #38) |
| Base branch                                        | `main`                                                                                     |
| Head branch                                        | `verify/provenance`                                                                        |
| Draft?                                             | no                                                                                         |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                                   |
| Change already in main?                            | no                                                                                         |
| Depends on another PR?                             | no                                                                                         |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 148 commits behind main, 1 ahead                                                     |
| Size                                               | 31 files, +214 / -0                                                                        |
| Last updated                                       | 2026-12-05                                                                                 |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/40       |
| Recommendation                                     | **RE-REVIEW** (إعادة مراجعة)                                                               |

Why: Repairs `tools/dataset/verify.py` and regenerates exports; 148 behind. Re-review after a rebase.

### PR #31 — data(s04): enforce the second-source hold-back, format the dataset

| Field                                              | Value                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Number                                             | #31                                                                                  |
| Title (verbatim from the API)                      | data(s04): enforce the second-source hold-back, format the dataset                   |
| Base branch                                        | `data/s04-canonical-dataset`                                                         |
| Head branch                                        | `data/s04-holdback`                                                                  |
| Draft?                                             | no                                                                                   |
| Mergeable?                                         | `MERGEABLE` (`mergeStateStatus` `CLEAN`)                                             |
| Change already in main?                            | no                                                                                   |
| Depends on another PR?                             | yes — base is `data/s04-canonical-dataset`, no open PR for that base                 |
| Needs a rebuild (rebase + fresh run) before merge? | yes — 289 commits behind main, 2 ahead                                               |
| Size                                               | 50 files, +12964 / -12780                                                            |
| Last updated                                       | 2026-12-04                                                                           |
| URL                                                | https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/31 |
| Recommendation                                     | **UPDATE** (تحديث)                                                                   |

Why: Base `data/s04-canonical-dataset` has no open PR, and it is 289 commits behind. Either retarget it or propose close with the base's fate stated.

## What is not in this register

- Merge-queue ordering. Which of #41, #51 and #45 lands first is a decision for the reviewer and the owner; the register only states the dependency.
- Whether any of these PRs would still pass CI after a rebase. Their current heads were not re-run by me; the states above are what GitHub reports for the heads as they stand.
- Any PR that is closed or already merged. This register is the open set only, counted at 2026-12-06 13:06 EET.

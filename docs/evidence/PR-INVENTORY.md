# Open pull requests: inventory (T4.1)

Read from the GitHub API on 2026-12-06 between 00:49 and 00:50 EET. Eighteen open PRs, not
sixteen: #63 and #64 were opened tonight after the reviewer counted. Nothing here proposes a
disposition; that is T4.2.

"Behind / ahead" is `git rev-list --left-right --count origin/main...<head>`. The **first** number
is how many commits `main` has that the head does not, so the head is behind by that many. The
**second** number is how many commits the head has that `main` does not, so the head is ahead by that
many. Worked example: #63 reads `0 / 4`, which means main has nothing the head lacks and the head
carries four commits main does not, so closing #63 drops four commits, the A15 row document among
them. A `0` in the second column would be the only reading that means closing loses nothing, and no
PR in this table has one.

"CI on head" is the newest run for that exact commit, with the number of runs GitHub holds for that
commit in brackets.

| PR | Draft | Head | Base | Files | Behind / ahead | CI on head |
| -- | ----- | ---- | ---- | ----- | -------------- | ---------- |
| #64 | ready | `a519c0b` | `main` | 1 | 54 / 5 | 47578764072 in_progress [1] |
| #63 | ready | `6f43dbc` | `main` | 1 | 0 / 4 | 47576396060 success [1] |
| #62 | draft | `98c39cc` | `main` | 11 | 0 / 4 | 47575574780 failure [1] |
| #61 | ready | `777a192` | `main` | 75 | 0 / 49 | 47575316128 success [2] |
| #57 | ready | `777a192` | `feat/s04-enforcement` | 127 | 0 / 49 | 47575316128 success [2] |
| #55 | draft | `a46e4e1` | `main` | 6 | 58 / 3 | 47529539512 success [2] |
| #54 | draft | `45b5d98` | `main` | 6 | 58 / 3 | 47529530799 success [2] |
| #53 | draft | `5c207af` | `main` | 32 | 58 / 1 | 47537246209 success [3] |
| #51 | draft | `d578d9e` | `main` | 11 | 58 / 1 | 47528683996 success [2] |
| #48 | ready | `4cfd42d` | `feat/s04-studio-compare-fitment` | 11 | 58 / 49 | 47543361320 success [1] |
| #46 | draft | `58e1d89` | `main` | 1 | 59 / 3 | 47529547067 success [2] |
| #45 | draft | `0d708c8` | `data/wave1-c` | 12 | 61 / 5 | 47537224183 success [2] |
| #44 | draft | `cf08954` | `main` | 2 | 100 / 6 | 47537217175 success [2] |
| #42 | ready | `24350a4` | `main` | 1 | 62 / 2 | 47537209997 success [2] |
| #41 | ready | `ed18c29` | `main` | 12 | 61 / 1 | 47537203620 success [2] |
| #40 | ready | `bf0c5f2` | `main` | 31 | 62 / 1 | 47537196308 success [2] |
| #35 | ready | `012e14d` | `main` | 1 | 98 / 6 | 47577599159 success [1] |
| #31 | ready | `74afee1` | `data/s04-canonical-dataset` | 50 | 203 / 2 | no run on this head |

## One line each: what closing it would take

- **#64** docs: add the evidence index  
  Head `a519c0b` on `main`; files `docs/evidence/INDEX.md`; CI in_progress; closing it drops 5 commits that are not in main.
- **#63** docs: record the A15 real-device row and drop the Gmail route from the sheet  
  Head `6f43dbc` on `main`; files `docs/REAL_DEVICE_SHEET.md`; CI success; closing it drops 4 commits that are not in main.
- **#62** Design pass 1: cinematic stage, two-tone display type, pill chrome  
  Head `98c39cc` on `main`; files `apps/web/public/models/hero-coupe.jpg`, `apps/web/public/models/hero-coupe.webp`, `apps/web/src/app/[locale]/layout.tsx` (+8 more); CI failure; closing it drops 4 commits that are not in main.
- **#61** feat(s04): the studio stack on the merged enforcement base (line B, b5d264f)  
  Head `777a192` on `main`; files `.github/workflows/ci.yml`, `apps/api/src/app.module.ts`, `apps/api/src/builds/builds.controller.ts` (+72 more); CI success; closing it drops 49 commits that are not in main.
- **#57** feat(s04): the studio stack replayed onto feat/s04-enforcement (replaces #43)  
  Head `777a192` on `feat/s04-enforcement`; files `.env.example`, `.github/workflows/ci.yml`, `.gitignore` (+97 more); CI success; closing it drops 49 commits that are not in main.
- **#55** fix(db): detect direct invocation by path, not by a hand-built file:// string  
  Head `a46e4e1` on `main`; files `.github/workflows/ci.yml`, `docs/evidence/windows-file-urls-seed-LOCAL.txt`, `packages/db/package.json` (+3 more); CI success; closing it drops 3 commits that are not in main.
- **#54** fix(web): resolve script-relative paths with fileURLToPath, not .pathname  
  Head `45b5d98` on `main`; files `.github/workflows/ci.yml`, `apps/web/package.json`, `apps/web/scripts/lighthouse-ci.mjs` (+3 more); CI success; closing it drops 3 commits that are not in main.
- **#53** fix(dataset): a field the row never read is not_recorded, not unavailable  
  Head `5c207af` on `main`; files `data/README.md`, `data/export/dataset.json`, `data/export/dataset.xlsx` (+29 more); CI success; closing it drops 1 commit that are not in main.
- **#51** data(wave 1): the three Wave 1 rows, cut from main (supersedes #45)  
  Head `d578d9e` on `main`; files `data/COVERAGE.md`, `data/ROW-COUNT-STAGES.json`, `data/export/coverage.json` (+8 more); CI success; closing it drops 1 commit that are not in main.
- **#48** fix(admin): label every user role and account status, and test for it  
  Head `4cfd42d` on `feat/s04-studio-compare-fitment`; files `apps/web/e2e/admin.spec.ts`, `apps/web/e2e/studio-fallback.spec.ts`, `apps/web/e2e/studio-launch-gate.spec.ts` (+8 more); CI success; closing it drops 49 commits that are not in main.
- **#46** docs(s04): free 3D asset and fitment sourcing audit  
  Head `58e1d89` on `main`; files `docs/3d-free-sourcing-audit.md`; CI success; closing it drops 3 commits that are not in main.
- **#45** data(wave 1): BMW 3 Series Saloon 320i, hand-read from the official brochure  
  Head `0d708c8` on `data/wave1-c`; files `data/COVERAGE.md`, `data/ROW-COUNT-STAGES.json`, `data/ROW-COUNTS.md` (+9 more); CI success; closing it drops 5 commits that are not in main.
- **#44** docs: night-shift reviewer pack  
  Head `cf08954` on `main`; files `docs/reports/NIGHT-SHIFT-REVIEWER-PACK.md`, `tools/dataset/__pycache__/common.cpython-310.pyc`; CI success; closing it drops 6 commits that are not in main.
- **#42** ci: cut CI cost without weakening a gate (route heavy jobs to the PR, cache browsers, cancel superseded runs)  
  Head `24350a4` on `main`; files `.github/workflows/ci.yml`; CI success; closing it drops 2 commits that are not in main.
- **#41** data(wave 1): BMW X6, Mercedes C-Class and Audi A6 Sedan with per-row provenance (split out of #38)  
  Head `ed18c29` on `main`; files `data/COVERAGE.md`, `data/ROW-COUNT-STAGES.json`, `data/export/coverage.json` (+9 more); CI success; closing it drops 1 commit that are not in main.
- **#40** data: restore the missing "unavailable" entries and run verify.py in CI (split out of #38)  
  Head `bf0c5f2` on `main`; files `.github/workflows/ci.yml`, `data/export/dataset.json`, `data/export/dataset.xlsx` (+28 more); CI success; closing it drops 1 commit that are not in main.
- **#35** docs(s04): defect register, with UI-01 recorded as fixed in 9305b13  
  Head `012e14d` on `main`; files `docs/stage-04/DEFECTS.md`; CI success; closing it drops 6 commits that are not in main.
- **#31** data(s04): enforce the second-source hold-back, format the dataset  
  Head `74afee1` on `data/s04-canonical-dataset`; files `.gitignore`, `data/COVERAGE.md`, `data/NEEDS-SECOND-SOURCE.md` (+47 more); CI in_progress; closing it drops 2 commits that are not in main.

## Two facts that matter for reading the table

- **#61 and #57 have the same head**, `777a1921ca709c9ebfa08ba858075962e30c8a14`. They differ only
  in base: #61 is based on `main`, #57 on `feat/s04-enforcement`. So they are one tree offered
  twice, not two pieces of work.
- **#31 has no CI run on its head** (`74afee16`). It is the only open PR where "is it green"
  cannot be answered from a run at all, as opposed to answered with a failure.
- **#48 is based on `feat/s04-studio-compare-fitment`**, not on `main`, so its fate is tied to that
  branch: it carries 49 commits that main does not, and merging or closing that branch decides what
  happens to #48 as well. It is the only PR in the table based on a branch other than `main` or
  `data/*`.

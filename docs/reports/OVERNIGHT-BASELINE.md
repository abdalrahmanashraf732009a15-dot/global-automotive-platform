# VISION overnight sprint — Phase 0 baseline

Repo: `abdalrahmanashraf732009a15-dot/global-automotive-platform`
Baseline SHA: `8525b8b4c18edcd13fd02e0564873cd7418bb0f2` (main, "Merge pull request #69")
Written: 2026-12-07, from a fresh clone at `/tmp/vision`, no working tree changes.
Hosted reference for this SHA: CI run [47705093657](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47705093657), 8 of 8 jobs success.

Every claim below carries one of four labels: **PASS** (I ran it on this SHA), **FAIL** (I ran it and it failed),
**NOT RUN** (not executed here, with the reason) and **BLOCKED** (cannot be done in this environment or needs a decision).
Nothing is labelled PASS from an older run on a different branch.

## 1. What this machine could and could not run

| Capability                                                | State                                                         | Consequence                                                                                                            |
| --------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Node 22.23.5, pnpm 10.9.0, git 2.34.1, Python 3           | available                                                     | lint, format, typecheck, node:test suites, python dataset gates all runnable                                           |
| `pnpm install --frozen-lockfile`                          | ran, 17.5 s, from a warm store                                | dependency tree reproduces on this SHA                                                                                 |
| PostgreSQL **server**                                     | **absent** (client tools only, no `postgres`/`initdb` binary) | every DB-touching job (migrations, 76 constraint tests, rollback, seed, backup/restore, API suite) is **NOT RUN** here |
| Docker / docker compose                                   | absent                                                        | the compose job is **NOT RUN** here                                                                                    |
| Playwright browsers, axe, Lighthouse against a live stack | no API + no DB to serve, browsers not installed               | e2e, axe and Lighthouse jobs are **NOT RUN** here                                                                      |

So the local gates I can own are the static and data ones. Everything that needs a database or a browser is
covered only by the hosted run above, which I read but did not execute.

## 2. Gates I ran on 8525b8b

| Gate                       | Command                                   | Result                                                                      |
| -------------------------- | ----------------------------------------- | --------------------------------------------------------------------------- |
| Lint                       | `pnpm lint`                               | **PASS** (eslint, 0 problems)                                               |
| Formatting                 | `pnpm format:check`                       | **PASS** (prettier, all files match)                                        |
| Types                      | `pnpm typecheck`                          | **PASS** (5 of 6 workspace projects, all `tsc --noEmit` clean)              |
| Dataset invariants         | `python3 tools/dataset/invariants.py`     | **PASS** — 29 models, 76 rows, 1223 values, 0 without a source              |
| Dataset provenance gate    | `python3 tools/dataset/verify.py`         | **FAIL** — see §8, it aborts on the first model file                        |
| Phase gate self-tests      | `pnpm test:phase`                         | **PASS** — 12 of 12                                                         |
| i18n placeholder tests     | `pnpm test:i18n`, `pnpm test:i18n-render` | **PASS** — 2 and 5 tests                                                    |
| API unit/integration suite | `pnpm test` (root)                        | **NOT RUN** — global setup needs PostgreSQL on 127.0.0.1:5432               |
| Web unit tests             | n/a                                       | **NOT RUN** — `apps/web` has no `test` script and no jest dependency at all |

## 3. Repository shape

- 321 commits on `main`, 604 tracked files.
- First-parent history of `main` (most recent 8): `8525b8b` #69, `5d41c9e` #68, `ce6637d` UI-05 typography,
  `6be24d3` management baseline doc, `8e9e408` #65, `ba512ff` #61 (studio stack), `03365f0` defect register,
  `b0d5c29` #64.
- Workspace layout: `apps/api` (NestJS), `apps/web` (Next.js App Router, `[locale]`), `packages/db`
  (migrations + seed + generated types), `packages/ui` (Storybook), `packages/config`, `data/` (the canonical
  vehicle dataset and its exports), `tools/dataset` (Python gates and generators), `docs/` (50 MB, mostly evidence images).
- Remote branches: 70. Of those, 59 carry commits that are not on `main` and 11 are fully merged.
- PR refs fetched: 61 (`refs/pull/*/head`), of which 14 correspond to the open PRs in scope.

## 4. The 14 open PRs, measured against `8525b8b`

Commits, files and line counts are `git diff --shortstat` from the PR's real merge-base with `main`, not from
GitHub's recorded `base_sha` (which is stale on most of them). "Merge onto main" is a real `git merge --no-commit`
of the PR head onto `main` in this clone.

| PR  | Title                                                                     | Draft | Head branch                          | Head SHA  | Commits | Files | +/−             | Merge onto main                                | CI on that head         |
| --- | ------------------------------------------------------------------------- | ----- | ------------------------------------ | --------- | ------- | ----- | --------------- | ---------------------------------------------- | ----------------------- |
| #31 | data(s04): enforce the second-source hold-back, format the dataset        | no    | `data/s04-holdback`                  | `74afee1` | 2       | 50    | +12964 / −12780 | **CONFLICT, 32 files**                         | none on this head       |
| #40 | data: restore the missing "unavailable" entries and run verify.py in CI   | no    | `verify/provenance`                  | `bf0c5f2` | 1       | 31    | +214            | clean                                          | 47537196308 success     |
| #41 | data(wave 1): BMW X6, Mercedes C-Class, Audi A6 Sedan                     | no    | `data/wave1-c`                       | `ed18c29` | 1       | 12    | +2761 / −202    | clean                                          | 47537203620 success     |
| #42 | ci: cut CI cost without weakening a gate                                  | no    | `ci/cost`                            | `24350a4` | 2       | 1     | +81 / −2        | clean                                          | 47537209997 success     |
| #44 | docs: night-shift reviewer pack                                           | yes   | `docs/s04-night-pack`                | `cf08954` | 6       | 2     | +336            | clean                                          | 47537217175 success     |
| #45 | data(wave 1): BMW 3 Series 320i, hand-read from the brochure              | yes   | `data/s04-wave1-narrow-2`            | `0d708c8` | 5       | 16    | +4239 / −342    | clean                                          | 47537224183 success     |
| #46 | docs(s04): free 3D asset and fitment sourcing audit                       | yes   | `docs/3d-free-sourcing-audit`        | `58e1d89` | 3       | 1     | +101            | clean                                          | 47529547067 success     |
| #48 | fix(admin): label every user role and account status, and test for it     | no    | `fix/admin-enum-labels`              | `4cfd42d` | 49      | 96    | +57826 / −19257 | **CONFLICT, 13 files**                         | 47543361320 success     |
| #51 | data(wave 1): the three Wave 1 rows, cut from main (supersedes #45)       | yes   | `data/s04-wave1-narrow-3`            | `d578d9e` | 1       | 11    | +1422 / −138    | clean                                          | 47528683996 success     |
| #53 | fix(dataset): a field the row never read is not_recorded, not unavailable | yes   | `fix/dataset-not-recorded`           | `5c207af` | 1       | 32    | +165 / −2       | clean                                          | 47537246209 success     |
| #54 | fix(web): resolve script-relative paths with fileURLToPath                | yes   | `fix/lighthouse-file-urls`           | `45b5d98` | 3       | 6     | +102 / −4       | **CONFLICT, 1 file** (`apps/web/package.json`) | 47529530799 success     |
| #55 | fix(db): detect direct invocation by path                                 | yes   | `fix/seed-entry-guard`               | `a46e4e1` | 3       | 6     | +103 / −2       | clean                                          | 47529539512 success     |
| #57 | feat(s04): the studio stack replayed onto feat/s04-enforcement            | no    | `feat/s04-studio-compare-fitment-r2` | `a75ee8d` | 0       | 0     | —               | nothing to merge                               | 47625250539 success     |
| #62 | Design pass 1: cinematic stage, two-tone display type, pill chrome        | yes   | `feat/design-system-pass1`           | `98c39cc` | 4       | 11    | +778 / −19      | **CONFLICT, 4 files**                          | 47575574780 **failure** |

Two facts that change the shape of the whole backlog:

- **#57 is already on main.** `git merge-base --is-ancestor a75ee8d main` returns true: its head is an ancestor of
  `8525b8b`. The branch `feat/s04-studio-compare-fitment-r2` was merged through **#61** (`ba512ff`). #57 is an open
  PR whose content is fully landed; it has nothing left to merge and should be closed as landed, not recovered.
- **#48 is built on a base that is not on main.** Its base `feat/s04-studio-compare-fitment` (`c9102d6`) is _not_ an
  ancestor of `main`. That is why a 1-file, 1-test fix presents as 49 commits, 96 files and 57 826 insertions: the diff
  against `main` includes the entire pre-#61 studio stack. Only its own admin-label commits are new work.

## 5. Files touched by more than one PR

50 files are touched by two or more of the 14 PRs. They are not spread evenly; they cluster into three groups:

| Group                                   | Files                                                                                                                                                                                      | PRs                          | What it means                                                                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generated dataset exports and baselines | `data/export/dataset.json`, `dataset.xlsx`, `dataset-variants.csv`, `dataset-fields.csv`, `coverage.json`, `data/COVERAGE.md`, `data/ROW-COUNT-STAGES.json`, `tools/dataset/invariants.py` | #31, #40, #41, #45, #51, #53 | These are **regenerated** artefacts. Two PRs can never both carry the right version: whichever merges second must regenerate, and its numbers are wrong until it does. |
| Per-model data rows                     | the 20 Toyota / Nissan / Mitsubishi / Lexus / MG / Chevrolet / Chery JSON files                                                                                                            | #31, #40                     | #31 rewrites them wholesale (hold-back), #40 appends `unavailable` entries. Direct textual conflict.                                                                   |
| Shared app surface                      | `.github/workflows/ci.yml`, `apps/web/messages/ar.json`, `en.json`, `layout.tsx`, `globals.css`                                                                                            | #42, #48, #62                | Three PRs editing the same workflow file or the same two message catalogues and the same root layout.                                                                  |

The generated-export overlap is the reason a naive merge order will produce a dataset whose committed baseline
disagrees with its own rows. Any order that lands two data PRs must regenerate and re-baseline in the second one.

## 6. Dependency graph

```
main 8525b8b
├── #57  ALREADY LANDED (head is an ancestor; merged via #61)          -> close, nothing to recover
├── #40  verify.py + unavailable backfill        ── semantically superseded by #53
├── #53  not_recorded vs unavailable (verify.py rewrite)  ── must land before any new data row
├── #41  three new models (BMW X6 / Merc C-Class / Audi A6) ── rebase needed after #53
│     └── #45  stacked on #41, superseded by #51                -> close #45
├── #51  three new models, cut from main (BMW 3 / Merc GLE / Audi Q5) ── conflicts with #41 in the exports
├── #31  old dataset branch, 32 conflicts, superseded by main's dataset + #41/#51
├── #42  ci.yml rewrite, independent, clean
├── #54  Windows path fix, independent, 1-file conflict in apps/web/package.json
├── #55  seed entry guard, independent, clean
├── #44  docs (draft), independent, clean
├── #46  docs (draft), independent, clean
├── #48  admin labels; needs replay onto main (its base is not on main)  ── depends on #61 content
└── #62  design pass 1 (draft, CI failing, conflicts)  ── needs an owner visual decision
```

## 7. Classification

| PR  | Class                                       | Why                                                                                                                                                        |
| --- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #57 | **superseded / landed**                     | head is an ancestor of `main`                                                                                                                              |
| #31 | **stale + superseded**                      | 32 conflicts against today's dataset; its hold-back concept is now carried by #53's `not_recorded` split                                                   |
| #40 | **superseded by #53**                       | both fix the same failing assertion; #40 records never-read fields as "unavailable", which asserts something about the source that was never read. See §9. |
| #41 | **ready for review, needs rebase**          | clean merge today, but its export baselines must be regenerated after #53 and #51                                                                          |
| #51 | **ready for review, needs rebase**          | supersedes #45; must be regenerated on top of #41, not merged beside it                                                                                    |
| #45 | **duplicate of #51**                        | same three rows, older base                                                                                                                                |
| #42 | **independent, ready**                      | clean, self-contained ci.yml change; not present on main today                                                                                             |
| #44 | **independent, draft (report only)**        | two docs files, clean                                                                                                                                      |
| #46 | **independent, draft (report only)**        | one docs file, clean                                                                                                                                       |
| #48 | **incomplete as presented, needs replay**   | real fix, wrong base: replay its own commits onto main                                                                                                     |
| #53 | **ready, and it is the keystone**           | it defines the missing-data vocabulary every other data PR must satisfy                                                                                    |
| #54 | **ready, needs 1-file conflict resolution** | `apps/web/package.json` only                                                                                                                               |
| #55 | **ready**                                   | clean, isolated                                                                                                                                            |
| #62 | **needs owner decision**                    | draft, CI red on its head, 4 conflicts in the shared layout/CSS                                                                                            |

## 8. Defect found on main while taking the baseline

`tools/dataset/verify.py` **fails on `8525b8b`**, before any PR is applied:

```
File "tools/dataset/verify.py", line 21, in <module>
    assert set(v["unavailable"]) == set(FIELDS) - set(v["fields"]), f
AssertionError: data/vehicles/chery/tiggo-7-pro.json
```

The assertion is true only if every variant's `unavailable` list is exactly the schema fields the variant does not
carry. `electrification`, `drivetrain_code` and `transmission_code` were added to the schema after the rows were
written, so 75 of the 76 rows fail. The reason this is invisible on main is the CI job: `.github/workflows/ci.yml`
runs `tools/dataset/invariants.py` (which passes) and never runs `verify.py`. The stricter provenance gate has been
dead since the schema grew, and a green main does not mean the dataset passes its own integrity check.

This is the single most important finding of phase 0: **main's dataset gate is red and CI does not run it.**
PR #53 and PR #40 both exist because of it. §9 explains which of them is right.

## 9. Why #53 supersedes #40 (data-model meaning, not preference)

`tools/dataset/common.py` defines `unavailable` as "every schema field this row does not carry":

```python
"unavailable": [f for f in FIELDS if f not in self.fields],
```

That definition merges two different facts into one word:

1. **the source does not publish this field** (a fact about the manufacturer page — a real finding), and
2. **nobody has read this field yet** (a fact about our own work — the row predates the field).

#40 resolves the failing assertion by writing the three new fields into `unavailable` on 75 rows: it declares that
75 sources do not publish `electrification`, `drivetrain_code` and `transmission_code`. For the rows nobody re-read,
that claim was never checked against the page. Under the project's own rule ("every value has a source, fetch date
and quote, nothing guessed"), an unchecked claim about a source is exactly what the dataset must not contain.

#53 keeps the two apart: `unavailable` stays "the page does not publish it", and a new `not_recorded` list holds
"we never read it", with the gate asserting the two lists are disjoint and together account for every absent field.
That is the vocabulary the rest of the model needs (§ DATA-MODEL-AUDIT.md).

**Recommendation:** land #53 first; do not land #40. If #40's CI step is wanted, it is one line and belongs inside
#53, which already rewrites the same file.

## 10. What phase 0 establishes for the rest of the sprint

- The backlog is not 14 independent PRs: one is already landed, one is a duplicate, one is superseded by another,
  two are docs, one is a design decision, and five are data changes that share a single keystone (#53).
- A merge order exists and it is not numeric (§6).
- Main's dataset gate is red and unenforced (§8) — that is the first real defect to fix, and the fix is a
  vocabulary decision, not a code tweak.
- Everything that needs PostgreSQL or a browser is **NOT RUN** in this environment and must be proven by CI.

## 11. Commands used (reproducible)

```bash
git clone --no-single-branch https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform.git
git fetch origin '+refs/pull/*/head:refs/remotes/pr/*'
pnpm install --frozen-lockfile --ignore-scripts
pnpm lint; pnpm format:check; pnpm typecheck
python3 tools/dataset/invariants.py
python3 tools/dataset/verify.py
for n in 31 40 41 42 44 45 46 48 51 53 54 55 57 62; do
  mb=$(git merge-base main refs/remotes/pr/$n); git diff --shortstat $mb..refs/remotes/pr/$n
  git checkout -B tmp main && git merge --no-commit --no-ff refs/remotes/pr/$n && git merge --abort
done
git merge-base --is-ancestor a75ee8d main   # #57 already landed
```

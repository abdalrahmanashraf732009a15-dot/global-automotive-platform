# MISSION: VISION — overnight engineering report

Repository: `abdalrahmanashraf732009a15-dot/global-automotive-platform`
Baseline: `main` = `8525b8b4c18edcd13fd02e0564873cd7418bb0f2`
Written across the night of 6–7 December 2026. Every claim below carries one of **PASS** (run on the SHA named),
**FAIL**, **NOT RUN** or **BLOCKED**, and a PASS is only ever for something executed on the exact SHA named.

## 1. What was done, in one paragraph

The 14 open PRs were investigated against `main` with real merge-base diffs and real merge tests, the data model and
the vehicle dataset were audited field by field, a data-quality gate was written, self-tested and wired into CI, the
seed and its test suite were read and then extended with tests that run in CI, the API's catalogue and auth paths, the
CI workflow, the frontend, the studio/3D layer, the asset-rights records and the performance evidence were audited, two
PRs (#48, #54) were replayed cleanly onto `main` as recovery branches, and every finding was written down with the
evidence that produced it. Nothing was merged, closed, deployed, force-pushed, deleted or hidden, and `main` was never
modified.

## 2. Where the work is

| Branch                       | Head                                              | What it is                                                                                                                                                                            | CI                                                   |
| ---------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `sprint/vision-reports`      | docs only; the head moves with each report commit | the reports and the audit documents only                                                                                                                                              | not a PR, so no hosted run; proven in CI through #70 |
| `sprint/vision-data-quality` | `eef23f0` (PR #70)                                | reports, phase 3 CI wiring, the seed suite, the manifest drift check, the CC-BY note, the explicit dataset root, the `?make=` filter as a pure function, and 13 `apps/web` unit tests | **8/8 PASS** on `eef23f0`, run `47728593272`         |
| `sprint/perf-gate`           | `7fcaeabe` (PR #71)                               | the performance gates: per-URL LCP/CLS/TBT medians over five runs, the first-load JS budget, and the `/ar/cars` fix                                                                   | **8/8 PASS** on `7fcaeab`, run `47726231426`         |
| `sprint/rec-48`              | `ef66fb3`                                         | #48's three own commits replayed onto `main`, plus a CI step that runs its label test                                                                                                 | pushed, no PR opened (see §6)                        |
| `sprint/rec-54`              | `919d794`                                         | #54's three commits replayed onto `main`, one union conflict in `apps/web/package.json`                                                                                               | pushed, no PR opened                                 |
| `sprint/landing-data`        | `740d8a5` (PR #72)                                | main + #53 + #51 + #41, export regenerated at each step                                                                                                                               | **8/8 PASS** on `740d8a5`, run `47729307694`         |
| `sprint/rec-42`              | `26a6245` (PR #73)                                | #42 on main, its ci.yml rewrite plus the two dataset-quality steps and the scripts they run                                                                                           | **9/9 PASS** on `26a6245`, run `47729966325`         |
| `sprint/rec-55`              | `9197707` (PR #74)                                | #55 on main, plus the test case that actually catches the guard bug                                                                                                                   | **8/8 PASS** on `9197707`, run `47729354317`         |

The code SHAs that matter and do not move: **`eef23f0`** (8/8 in run `47728593272`), **`7fcaeab`** (8/8 in run
`47726231426`), **`ef66fb3`** (`sprint/rec-48`), **`919d794`** (`sprint/rec-54`).

PR #70 and PR #71 are both titled **"SPRINT ARTIFACT - do not merge"**. They exist only so hosted CI runs the sprint's
own artifacts on a real SHA. Neither is a merge request, and the gate lives on #71 so that a red gate can never make the
evidence PR red.

## 3. Phase status

| Phase                       | State                                                                                                                                                                                                                                               | Evidence                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 0 Baseline                  | **done**                                                                                                                                                                                                                                            | `OVERNIGHT-BASELINE.md`                                                 |
| 1 PR investigation (14 PRs) | **done**                                                                                                                                                                                                                                            | `OVERNIGHT-BASELINE.md` §4–§7                                           |
| 2 Data model                | **done**                                                                                                                                                                                                                                            | `DATA-MODEL-AUDIT.md`, `DATA-DICTIONARY.md`                             |
| 3 Automotive data quality   | **done, and wired into CI**                                                                                                                                                                                                                         | `tools/dataset/quality.py` + self-test; `dataset` job PASS on `925bb09` |
| 4 Backend / API             | **done for the catalogue and auth path**: 7 findings; admin and media are covered under phase 10, and marketplace/community/parts are empty modules                                                                                                 | `API-AUDIT.md`                                                          |
| 5 Database and seed         | **done (static)**; nothing executed against Postgres locally                                                                                                                                                                                        | `DATABASE-SEED-AUDIT.md`                                                |
| 6 CI reliability            | **done**                                                                                                                                                                                                                                            | `CI-RELIABILITY-AUDIT.md`                                               |
| 7 Studio / 3D architecture  | **done (read-only)**                                                                                                                                                                                                                                | `STUDIO-ARCHITECTURE-AUDIT.md`                                          |
| 8 3D asset rights           | **done (read-only)**                                                                                                                                                                                                                                | `ASSET-RIGHTS-AUDIT.md`                                                 |
| 9 Frontend                  | **done (read-only)**                                                                                                                                                                                                                                | `FRONTEND-AUDIT.md`                                                     |
| 10 Security                 | **done**: the whole API surface (18 routes, 9 controllers) with authorisation per route, the upload path and admin routes; 2 open findings (Swagger in production, rate limit open on Redis failure); marketplace/community/parts are empty modules | `SECURITY-SURFACE-NOTES.md`                                             |
| 11 Performance              | **done** from the run's own Lighthouse artifact (8 URLs). The metric gate lives on `sprint/perf-gate`; on that branch it found the `/ar/cars` defect, and the fix is measured                                                                       | `PERFORMANCE-AUDIT.md`; `/ar/cars` LCP 3174.9 ms -> 760.3 ms            |
| 12 Test coverage            | **partial**: the dataset gate and the seed suite (11 checks) are real tests proven in CI; the API and web suites' coverage was not audited                                                                                                          | `quality_selftest.py`, `test-seed.ts`                                   |
| 13 PR recovery              | **done for everything that is not a merge**: #48 and #54 replayed; #53/#51/#41/#42/#55 measured head by head and in combination; #62 stops for an owner decision                                                                                    | `PR-LANDING-EVIDENCE.md`                                                |
| 14 Documentation            | **done**: the twelve documents, the dictionary, this worklog                                                                                                                                                                                        | `docs/reports/`                                                         |
| 15 Final validation         | **partial**: local gates re-run on the branch heads (all PASS) and hosted run 47712701999 is 8/8; anything needing Postgres or a browser locally is NOT RUN                                                                                         | §5                                                                      |
| 16 Delivery package         | **done**: this document is the package                                                                                                                                                                                                              | `OVERNIGHT-ENGINEERING-REPORT.md`                                       |

## 4. The findings that need a decision, not a patch

These are the ones where the correct next step is the owner's, not an engineer's. Each has a document behind it.

1. **Two vehicle universes, no loader between them.** The curated dataset is 29 models, Gulf/Egypt, 1 223 sourced
   values. Postgres is seeded with 5 cars, all US/EU. Nothing loads one into the other, so the site serves the five
   unaudited cars and none of the curated ones. The visitor-visible symptom is measured: the "N/34 specs complete"
   badge renders for **0 of the 5** cars (29 dataset keys, 5 catalogue keys, empty intersection). Choosing which
   universe is the product is the decision; everything in the data PRs is downstream of it.
   (`DATA-MODEL-AUDIT.md`, `FRONTEND-AUDIT.md` F1)
2. **#53 supersedes #40, on meaning.** #40 records three never-read fields as `unavailable`, which claims something
   about a manufacturer page nobody opened. #53 splits `unavailable` (the page does not publish it) from `not_recorded`
   (we never read it) and makes the gate require both lists. Land #53; do not land #40. (`OVERNIGHT-BASELINE.md` §9)
3. **`main` is green while its own dataset gate is red.** `python3 tools/dataset/verify.py` fails on `8525b8b` at the
   first model file, 75 of 76 rows, because three fields were added to the schema after the rows were written. CI never
   runs it. The new `quality.py` is wired in on the sprint branch (PASS on `925bb09`), which is the smallest honest fix
   that does not pre-empt #53's semantics. (`OVERNIGHT-BASELINE.md` §8)
4. **#48's base is not on `main`.** `feat/s04-studio-compare-fitment` is not an ancestor, which is why a one-file admin
   label fix shows 49 commits, 96 files and 13 conflicts. Its own three commits replay onto `main` cleanly
   (`sprint/rec-48`, PASS locally: lint, typecheck, format, the label test 4/4).
5. **The public catalogue ignores `status`.** `vehicles.service.ts` filters on make, year and minLevel only; the seed
   writes every model and trim as `draft`. So "draft" keeps nothing off the site, and the two flags disagree about what
   they mean. (`API-AUDIT.md` B1)
6. **The initial-LOD rule is not supported by the one real measurement.** `chooseInitialLod` sends any `3g` device
   to the lowest-detail model. On `/studio/measure` at `8525b8b` the owner's Galaxy A15 held the 90 Hz refresh rate at
   all three detail levels across nine runs (median 90.1 fps, frame-time p95 12.6 to 13.0 ms, 2,594 to 2,684 frames per
   30 s level), so the device is not GPU-bound on that scene at any level. The measurement is refresh-capped: it does
   not measure headroom above 90 fps and does not rank the levels by cost. The honest reason to start low is bytes
   (2.05 MB, and a 4.6 s fetch measured on the 4 December real-device-page run over a throttled 3G link to a
   Drive-hosted file, which is not the nine `/studio/measure` runs), not frames. (`STUDIO-ARCHITECTURE-AUDIT.md` S1,
   `REAL_DEVICE_SHEET.md`)
7. **The performance gate never reads a Core Web Vital.** It compares a composite score to 0.90. In one run the same
   URL produced LCP 2.7 s (score 95) and LCP 0.8 s (score 99) and both passed. (`PERFORMANCE-AUDIT.md` P1)
8. **CC-BY attribution: R1 fixed, R2 open.** The two CC-BY-4.0 models are credited on the studio page, and the record's
   own `changes` sentence is now appended to their `attributionText`, so the credit indicates the modification
   CC-BY-4.0 §3(a)(1)(B) asks for. The text comes from `7dfc683` on `sprint/vision-data-quality`; `3b258a9` on
   `sprint/vision-docs-corrections` (PR #76) re-applies the same text. Neither is on `main`. Still open: the upstream
   licence text is not stored (the fonts' OFL texts are). (`ASSET-RIGHTS-AUDIT.md` R1, R2)

## 5. What was actually executed, and where

**PASS on `925bb09` in hosted run `47712701999` (8 of 8 jobs):** Lint/format/types · Web build + Storybook ·
Database (migrations, 76 constraint tests, rollback, seed, backup/restore, type-drift) · Dataset invariants **with the
new quality gate and its self-test** · Admin console e2e (Chromium + WebKit, axe, screenshots) · axe WCAG 2.2 +
Lighthouse mobile median of 3 · API tests with the 80 % coverage gate · docker compose.

**PASS locally on the same head:** `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `test:i18n`, `test:phase`,
`test:i18n-render`, `python3 tools/dataset/{invariants,validate,quality_selftest,quality}.py`,
`node tools/3d/verify-lods.mjs`, `node tools/licenses/check-licenses.mjs`.

**PASS locally on `sprint/rec-48` (`ef66fb3`):** lint, typecheck, format:check, `test:i18n-enums` (4/4), `test:i18n`,
`test:phase`. **PASS locally on `sprint/rec-54` (`919d794`):** `@gap/web test:scripts` 22/22, lint, typecheck,
format:check.

**The seed suite is eleven checks, all PASS in the `database` job of run `47712701999`,** including a spawned run of the
real CLI by absolute path (the path #55 fixes was previously untested), the skip message, provenance for engine
configurations and dimensions, one default per trim, and the documented behaviour that a hand-deleted configuration is
not restored by re-seeding.

**The sprint's own gates, proven on the branch that carries them:** run `47722187092` on `57270b3` is 8/8 (manifest
drift check, CC-BY note, explicit dataset root); run `47721228092` on `113dd0a1` is 8/8 with the Core Web Vitals gate at
five runs per URL; run `47719765517` on `17c75c0` is the run that proved the `/ar/cars` fix (`760.3 ms`); run
`47718989368` on `3b79c7e` is the run where the gate first failed (`3174.9 ms`) and was not relaxed.

**NOT RUN anywhere, and therefore not claimed:** the phase 5 SQL test plan against a live database from this
environment (no PostgreSQL server), any browser or GPU work locally (no browser), the API's admin/media/marketplace
routes, the security review of uploads, phases 7–9's rendering claims, and phases 12/14/15 beyond what is listed above.

## 6. PR disposition (14 open at the start)

| PR       | Action                                     | Why                                                                                                                                               |
| -------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| #57      | close as landed                            | its head `a75ee8d` is an ancestor of `main` (merged through #61)                                                                                  |
| #53      | **land first**                             | the keystone: it defines the missing-data vocabulary every data PR must satisfy                                                                   |
| #51      | land after #53, with a regeneration        | supersedes #45                                                                                                                                    |
| #41      | land after #51, with a regeneration        | clean today, but its export baselines must be regenerated                                                                                         |
| #40      | close as superseded                        | #53 fixes the same assertion with honest semantics                                                                                                |
| #45      | close as duplicate                         | same three rows as #51, older base                                                                                                                |
| #31      | close as stale                             | 32 conflicts; its hold-back idea lives on in #53's `not_recorded`                                                                                 |
| #42      | rebase and land                            | its `ci.yml` rewrite collides with the two dataset steps this sprint added; the phase 6 audit names the real content (one build, three consumers) |
| #55      | land early                                 | it fixes the seed's direct-invocation guard, which the new seed suite now covers                                                                  |
| #54      | use `sprint/rec-54` or rebase the original | one union conflict in `apps/web/package.json`                                                                                                     |
| #48      | use `sprint/rec-48` or replay the original | wrong base; three own commits, all clean on `main`                                                                                                |
| #44, #46 | land as documentation                      | independent, draft, docs only                                                                                                                     |
| #62      | **stop: owner visual decision**            | draft, red CI on its head, four conflicts in the shared layout/CSS, and it changes the approved visual identity                                   |

## 7. What I would do next, in order

1. Land #53, then #51, then #41, regenerating the exports between each (they share the regenerated dataset files).
2. Land #55, and add the two `test-seed.ts` items that remain (the status-coherence assertion waits on the product
   decision in §4.5).
3. ~~The three one-line findings~~ **done**: the CC-BY `changes` note, the manifest drift check and the explicit
   dataset root are all in `57270b3`. What remains is the first-load JS budget.
4. ~~Both small gates~~ **done** on `sprint/perf-gate`: the Core Web Vitals medians at five runs per URL, and the
   first-load JS budget against measured per-route baselines (`7fcaeab`, 8/8 in run `47726231426`).
5. ~~The `apps/web` unit tests~~ **done**: thirteen tests over three suites (LOD policy, dataset-root resolver, `?make=`
   filter) in `eef23f0`, run `47728593272`. **The `chooseInitialLod` re-tune is BLOCKED, not pending**:
   `docs/REAL_DEVICE_SHEET.md`'s fill-in table has no rows, and the one recorded run is explicitly not the shipping
   page, not a named head and not `/studio/measure`. Re-tuning the thresholds against that would be inventing data.
6. Rebase #42 onto the new `ci.yml`, and take the "one build, three consumers" change with it.
7. Then the owner decision on the two universes, which unblocks the catalogue, the badge and the seed's future.

## 8. Files this sprint produced

`docs/reports/`: `OVERNIGHT-BASELINE.md`, `DATA-MODEL-AUDIT.md`, `DATA-DICTIONARY.md`, `DATABASE-SEED-AUDIT.md`,
`CI-RELIABILITY-AUDIT.md`, `API-AUDIT.md`, `SECURITY-SURFACE-NOTES.md`, `STUDIO-ARCHITECTURE-AUDIT.md`,
`ASSET-RIGHTS-AUDIT.md`, `FRONTEND-AUDIT.md`, `PERFORMANCE-AUDIT.md`, `OVERNIGHT-WORKLOG.md`, and this report.
`COVERAGE-AUDIT.md` is in that list too.
Code, all on sprint branches: `tools/dataset/quality.py`, `tools/dataset/quality_selftest.py`,
`packages/db/src/test-seed.ts`, `.github/workflows/ci.yml` (dataset steps and the manifest drift check),
`apps/web/scripts/lighthouse-ci.mjs` + `apps/web/lighthouse.config.json` (metric gate, five runs),
`apps/web/src/lib/completeness.ts` (explicit dataset root), `apps/web/src/components/CarsBrowser.tsx` and
`apps/web/src/app/[locale]/cars/page.tsx` (no Suspense boundary on the car list).

## 9. The landing stack and the two recoveries, proven (2026-12-07)

Three branches exist so the morning does not have to take the report's word for any of this.

**`sprint/landing-data` (PR #72, `740d8a5`):** main, then #53, then #51, then #41, merged in that
order with `tools/dataset/export.py` regenerating the export at every step and `data/export/dataset.xlsx`
never hand-merged. 8/8 in run `47729307694`. At that head, locally: `verify.py` **1318 fields checked,
0 without provenance**; `invariants.py` ok (35 models, 82 rows, 1318 values, 0 without a source);
`rowcounts.py --check` parsed=148 named=139 spec_blocks=91 pre_d3=99 final=82, exit 0.

Two resolutions on the way, both named in the PR: merging #51 conflicted only on the xlsx; merging
#41 conflicted on every generated export, so one side was taken and `export.py` regenerated them.
And two fixtures had to follow the data: `data/ROW-COUNT-STAGES.json` through the tool's own
`--write-baseline` (its documented path for model files authored after the pre-D3 ref), and the
`EXPECTED` counts in `tools/dataset/invariants.py` from 32/79 to 35/82, because #41 adds three cars
with one variant each. The second is a count fixture, not a threshold; every substantive check in
that file is untouched.

**`sprint/rec-55` (PR #74, `9197707`):** #55 merged clean, and 8/8 in run `47729354317`. Proving the
guard's test took a second look: #55's test passes with the old hand-built `file://${argv1}` guard on
Linux, because its Windows case asserts a string comparison instead of calling the function. The
branch adds the case that calls it — a path with a space, which `pathToFileURL` encodes as `%20` —
and that case fails on the old implementation (`actual false, expected true`) and passes on the
merged one. Both runs are recorded in the PR.

**`sprint/rec-42` (PR #73, `26a6245`):** #42's merge is clean, but its ci.yml rewrite is a gap rather
than a conflict: it drops the sprint's two dataset-quality steps. Restoring them was not enough —
the first run (`47729334607`) failed with `can't open file 'tools/dataset/quality_selftest.py'`,
because the scripts live on the sprint branch too. `26a6245` brings both scripts, they pass locally
(self-test ok; `quality.py` exit 0 with review items only), and the second run — `47729966325` — is
**9/9 green**, including the dataset job that now runs the quality self-test and the quality gate
inside #42's rewritten workflow.

## 10. The two universes: one line from the owner

**Owner's decision, 7 December 2026, relayed by the reviewer: option B.** The five seeded cars stay and the
curated dataset loads into the same tables. The decision is about where the data lives, not about the data: the four
findings that block approval are unchanged — no price anywhere, 70 rows inside 22 duplicate groups, the same column
measuring different things, and 24 trim names acknowledged as guesses. **The status filter lands before the load:**
the seed writes every model and trim as `draft` and the API ignores `status`, so a load without the filter changes
nothing a visitor sees and a filter without real statuses hides everything.

**Duplicate arithmetic, corrected.** 133 parsed rows, 70 of them inside 22 identical-spec-block groups. Keeping one
row per group removes 48, not 70, and leaves **85 distinct spec blocks**. The earlier "63" came from subtracting 70
from 133, which removes the kept row of every group as well. `data/DUPLICATES.md` carries the group list this is
derived from.

**The question:** which body of car data is the product?

- **The curated dataset**: 29 models in 7 makes (Chery, Chevrolet, Lexus, MG, Mitsubishi, Nissan,
  Toyota), 82 variants after the landing stack, every value carrying its own source. On
  `sprint/landing-data` `verify.py` reports 1318 fields checked, 0 without provenance, and a
  data-quality gate runs in CI.
- **The catalogue**: five cars in Postgres (Toyota GR86, Honda Civic Type R, Mazda MX-5 Miata, Ford
  Mustang, Honda CR-V), seeded from `packages/db/seed/vehicles.json`, with 76 constraint tests and an
  API that serves them.

**Why this needs a decision rather than a patch:** nothing connects them. `grep -rn "data/vehicles"
packages/db/src apps/api/src` returns nothing, so no loader has ever written the curated dataset into
the tables. The public list is SQL over the tables; the completeness badge reads the dataset files at
build time and keys them `make|model` in lower case. The two key sets are disjoint — Toyota is the
only shared make, and the dataset's Toyotas are Land Cruiser 300, Hilux, Camry, Corolla, Land Cruiser
70 pickup, Land Cruiser Prado and RAV4, not the GR86 — which is why the badge renders for 0 of the 5
cars.

**One thing the choice forces either way:** `apps/api/src/vehicles/vehicles.service.ts` filters on
brand slug, production year and effective content level only. Neither `vehicle_models.status` nor
`trims.status` is in the `WHERE` clause, and the seed writes every model and trim as `'draft'`. So
"draft" currently hides nothing, and a status filter plus real statuses has to be added before any of
these options changes what the public sees.

|                           | **A: the curated dataset is the product, the five go**                                                                                                                                                                                                   | **B: the five stay, the curated data loads into the same tables**                                                                                  | **C: both coexist behind an explicit mapping**                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Work**                  | A loader that writes 29 models / 82 variants into brands, models, trims, configurations and specifications with their source rows; the seed retired or reduced to fixtures; the API's content-level SQL mapped to the dataset's `unavailable` vocabulary | The same loader, plus a reconciliation rule for rows that describe the same car under different names, plus a decision on which rows are published | A mapping table (dataset model ↔ catalogue model), both loaders kept, and every cross-universe query routed through the mapping |
| **Unlocks**               | Provenance on every value, the badge for every car, and the CI data gates become the gate on the product                                                                                                                                                 | The same provenance benefit without deleting anything, and the existing seed and its tests keep working                                            | Ships fastest; nothing is deleted; a transition can be reversed                                                                 |
| **The badge**             | Real for every car: one universe, one key                                                                                                                                                                                                                | Real only if the loader keeps `make\|model` keys; otherwise it keeps missing                                                                       | Real only where a mapping exists — and today none could be written, because no dataset model matches any of the five            |
| **The status filter**     | Needs a status per dataset row; `unavailable` must not become `draft` by accident                                                                                                                                                                        | Needs it twice over: the seed's `'draft'` rows would vanish the moment the filter is added                                                         | Needs it in both universes, plus a rule for which side wins when they disagree                                                  |
| **What cannot be undone** | Deleting the five seeded cars: re-seeding restores the seed's values, but anything a person typed into those rows is gone                                                                                                                                | Least destructive: the loader can be switched off, but merged rows are hard to un-merge without a backup taken first                               | Nothing is lost, at the cost of two vocabularies and a mapping to maintain                                                      |

**If the owner wants one line:** A if the sourced data is the product; B if the five cars must survive
the transition; C only as a temporary bridge, and only once someone accepts writing a mapping for cars
that do not exist on the other side.

Nothing in this section is implemented. The branches that exist tonight change neither universe.

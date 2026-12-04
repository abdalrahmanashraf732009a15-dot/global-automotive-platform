# Night-shift reviewer pack

Written overnight, 2026-12-05, on `docs/s04-night-pack` off `main` (tip fca6428).
Every PR and branch line below was read from the GitHub API at 01:08 EET, not from memory.
Every number labelled PROVEN is a local run on this machine, with the command named. Nothing
here is a CI result: the repository is private and every push tonight produced a run with
8 jobs and 0 steps executed (see section 10).

Labels used exactly as defined: PROVEN (ran here, output kept), LOCAL (a local measurement that
is not a device or CI result), UNVERIFIED (not tested), NOT MEASURED (not attempted), PROPOSED
(not done, recommended), EMULATED (a simulated device).

---

## 1. Lead finding: mobile Lighthouse cannot be settled on this machine

Three sets of runs, same head, same script (`apps/web/scripts/lighthouse-ci.mjs`), same
threshold file (`apps/web/lighthouse.config.json`, untouched). The only variable was the box.

| set                                                | route | runs             | median    | spread within the set |
| -------------------------------------------------- | ----- | ---------------- | --------- | --------------------- |
| patched (`e50ba69`, WERKS + perf)                  | /ar   | 0.67, 0.77, 0.94 | **0.770** | 0.27                  |
| patched                                            | /en   | 0.94 (single)    | 0.940     | -                     |
| stashed baseline (same head, perf commits stashed) | /ar   | 0.70, 0.77, 0.88 | **0.770** | 0.18                  |
| earlier, quiet box                                 | /ar   | 0.74, 0.97, 0.98 | **0.970** | 0.24                  |
| earlier, quiet box                                 | /en   | -                | 0.980     | -                     |

Read it plainly:

- **0.9 cannot be settled on this machine.** The same code scored 0.67 and 0.94 within one
  set of three runs. Across all recorded runs the range is 0.67 to 0.98.
- **The perf work is not the difference.** Patched and stashed-baseline medians on /ar are
  identical at 0.770. On this box the noise is larger than any effect the WERKS perf commits
  could show.
- A 0.9 threshold is still 0.9 in the config. It was not lowered, and it was not met on the
  evidence available here.

NOT MEASURED: the full 5-run matrix on all six routes (/ar, /en, /ar/cars, /en/cars,
/ar/studio, /en/studio). Each mobile run takes about 45 s on a 1-vCPU box and the per-run
spread above makes more runs on this machine low-value. The 5-run matrix needs the CI runner
or a quiet machine. This is stated as missing, not estimated.

## 2. The empty commit in #36, undressed

Commit `39f831b` on `design/s04-werks` is titled "ci: trigger a fresh run after an
infrastructure failure" and contains no changes. It is an empty commit. The commits that
actually touched performance predate `aa0f8a4` and are not on this branch.

Commits on `design/s04-werks` after `aa0f8a4` (GitHub compare `aa0f8a4...e50ba69`, 7 commits,
22 files, +351/-37):

```
39f831b  ci: trigger a fresh run after an infrastructure failure        (empty)
b376f2d  perf(web): drop legacy polyfills, and keep three.js out of the studio route's first load
6064f77  feat(web): PLACEHOLDER is visible on the studio model at every width
3f4ed78  chore(format): prettier --write on the two message files the badge added a key to
73b9c55  feat(web): partial completeness in the catalogue, counted against the real schema
e8a2922  test(a11y): axe clean on six pages, and the mobile drawer measured in both locales
e50ba69  feat(api): expose A-B build comparison over compare_builds   (superseded, see 5)
```

So: of the seven, one is empty, one is formatting, and only `b376f2d` is a performance change.
Any claim that #36 "improved Lighthouse" rests on one commit, and section 1 shows it cannot be
measured here.

## 3. Dataset defect: unavailable lists are short of the schema

This is a defect on `main` today, not something the UI introduced, and it must not be read as
part of any design PR.

- `data/vehicles/chery/tiggo-7-pro.json`: 11 filled + 22 unavailable = 33 fields.
- `data/vehicles/chevrolet/tahoe.json`: 4 filled + 28 unavailable = 32 fields.
- The schema in the pipeline defines **34** fields (`FIELDS`).

So at least two files were written before a field existed and were never revisited. The
completeness number those files report ("11/34", "22/34") is therefore wrong for those models
regardless of any UI, because "unavailable" is being counted from a shorter list.

PROPOSED, not done: a separate change that walks every file under `data/vehicles/`, compares
its `unavailable` list against the current `FIELDS` set, and reports or fills the gap per file.
It is deliberately not folded into the WERKS branch and not fixed tonight: it is a data change
across 28+ files, and the owner should see it as its own review.

## 4. #37, the enforcement branch

Branch `feat/s04-enforcement`, head `dd014c9`, 12 commits, 26 files, +1732/-22.

PROVEN locally against local Postgres (migrations 0001 to 0005 on a clean database):

- Constraint suite: **85/85**, with `EXPECTED 85` asserted by the runner. The runner now names
  the exact missing tests on a shortfall instead of only printing a row count.
- Mutation checks, each one disabled at a time, each one proven to fail the suite (exit 1) and
  then restored to 85/85:
  saved_builds generation mismatch, saved_builds production_year mismatch,
  vehicle_slot_options with no verified compatibility record, wheel diameter, wheel width,
  wheel bolt_pattern, wheel offset_mm, removal of the 0005 compatibility trigger.
- Wheel bound cases reject at or below 0 and above 30 (diameter), at or below 0 and above 20
  (width), malformed PCD 5-120, offset below -60 and above 80.
- The two refusal messages are distinguished: "verified for another generation" versus "no
  compatibility record at all".
- `check:bidi` header comment now matches the code (LRI/PDI), with known-good and known-bad
  mixed Arabic/English unit tests.

### 4a. Defect found tonight: #37 fails its own coverage gate, before any of tonight's work

| head                                         | statements | branches  | functions | lines | gate        |
| -------------------------------------------- | ---------- | --------- | --------- | ----- | ----------- |
| `dd014c9` (#37's own head, its own worktree) | 93.01      | **78.71** | -         | 93.72 | FAIL (0.80) |
| `ce05940` (this branch, before the fix)      | 93.38      | **79.37** | 83.97     | 94.10 | FAIL        |
| `5378f72` (this branch, after the fix)       | 95.06      | **81.29** | -         | -     | PASS        |

Command, identical for all three: `pnpm --filter @gap/api exec jest --runInBand --coverage
--testPathIgnorePatterns rate-limit-redis`, against local Postgres on port 54329.

Cause: the throttle store (`src/common/throttle/redis-store.ts` 0% branches,
`store-error.ts` 25%) is covered only by `test/rate-limit-redis.spec.ts`, which needs a live
`redis-server` that this machine does not have. Secondary contributors: `image-processing.ts`
56.75, `env.ts` 63.46, `throttle.guard.ts` 68.75.

Fix applied (option (a), owner's choice): `test/rate-limit-store-unit.spec.ts`, a **unit test
against a stubbed Redis client**. It covers the store's own decisions - the key it builds, the
`[hits, pttl]` to `ThrottlerStorageRecord` mapping, when a block is reported, a store rejection
surfacing, the failure policy (configured wins; closed on `/auth`, open elsewhere), the error
counters, and the fail-fast client options. **It is not an integration test and must not be read
as covering the real Redis path**; that stays with `test/rate-limit-redis.spec.ts` in CI's
`redis:7` container. No threshold, timeout or test was changed or removed.

## 5. Workstream 3: criterion 3, API slice (PR #43)

Criterion 3 was marked NOT MET because `camera_presets` and `compare_builds` existed only as
SQL. Both are created by `packages/db/migrations/0004_s04_enforcement.sql`, which exists only on
`feat/s04-enforcement`, not on `main`. PR #43 is therefore stacked on #37 and is a **draft**;
nothing is merged.

- `GET /studio/models/{modelId}/camera-presets?kind=exterior|interior` - the named views for one
  model (position, target, fov, sort order), plus `interiorCount`. A model id that is not stored
  is a 404 rather than an empty list, because an empty list reads as "this car has no interior".
  An unknown kind is a 400.
- `GET /builds/{id}/compare/{otherId}` - `{buildA, buildB, rows, changedCount}` over
  `compare_builds`, documented 200/400/404.
- `docs/api/openapi.json` regenerated from the code (+277 lines).
- `contract.spec.ts` exercises every documented response for both routes: camera presets
  200/400/404, compare 200/400/404. The compare 200 creates two real `saved_builds` rows whose
  3D model generation matches their configuration generation (so the 0004 trigger accepts them)
  and calls the real function. The test removes everything it creates; verified afterwards:
  0 models, 0 builds, 0 presets.
- `packages/db/src/generated/db-types.ts` regenerated: **no drift**, 64 tables.

PROVEN: `pnpm --filter @gap/api typecheck` clean, eslint clean, prettier clean; API suite
12 suites / 93 tests pass excluding the redis-backed test; camera-presets suite 4/4.

### 5a. The UI half: built and proven against fixtures

The studio and car-detail UI slice is built, on the same branch:

- `StudioPresets.tsx` (server) fetches `/studio/models/{id}/camera-presets` and renders
  `PresetButtons.tsx` (client). A click dispatches one `gap:preset` window event;
  `StudioViewer` listens for it and applies position, target and fov to the same camera its
  keyboard handler already moves. No three.js import reaches the buttons.
- The buttons show localized labels, not database slugs: الزاوية الأمامية / مقعد السائق /
  لوحة القيادة / المقاعد الخلفية in Arabic, Front quarter / Driver / Dashboard / Rear seats in
  English, keyed by preset code in `studio.presets.codes`. An unknown code falls back to the
  slug rather than showing nothing.
- The presets panel renders only when the studio is given `?model=`, because a row of camera
  buttons with no model behind it cannot do anything.
- `BuildCompare.tsx` and `/studio/compare?a=&b=` show the changed slots as **names**: the
  service joins `vehicle_customization_slots.node_name` and `customization_options.name`, so a
  row reads `paint_body · Fixture Red · Fixture Blue`, not two UUIDs. The state is localized
  (مختلف / changed) and sits under the slot name; the build headers are A and B (أ / ب) so they
  render at 390px without clipping. Slot codes are localized through `studio.compare.slots`
  (طلاء الهيكل / Body paint, شعار الفئة / Trim badge) with underscores turned into spaces as the
  fallback and the id only when the slot row is gone.
  **Known limitation:** slot codes are open-ended, so a slot with no label in the message files
  reads as its code with underscores spaced out. One line per new slot in `ar.json` and
  `en.json` is the fix, and it is not automated. When a name is genuinely absent the id is shown as the
  fallback - in the fixture screenshots nothing falls back, so no id is visible.
- `studio.presets.*`, `studio.compare.*` in `ar.json` and `en.json`; `.presets`, `.compare`,
  `.preset-btn`, `.compare-table`, `.compare-state` in `globals.css` on the WERKS palette.
- Arabic corrected: مقارنة بين بناين → مقارنة بين بناءين.

Two process notes worth keeping: a stale `apps/web/.next` served the old strings and the old
table through two rebuilds, and only `rm -rf apps/web/.next` before the build made the fix
visible. Screenshots taken before that are not evidence of the current code.

Evidence, LOCAL, 390px, a production build served locally, in
`docs/evidence/studio-fixtures/`:
`studio-fixture-ar-mobile-390.png`, `studio-fixture-en-mobile-390.png`,
`compare-fixture-ar-mobile-390.png`, `compare-fixture-en-mobile-390.png`.
The DOM reported 4 presets with 3 interior on the studio page, and 1 changed row on the
comparison in both locales. The first compare screenshot had white-on-white table text; that
was fixed and the screenshots above are the corrected ones.

**These render against fixtures, not against seeded cars.** The fixtures were one
`vehicle_3d_models` row, four `camera_presets` (exterior plus `interior_driver`,
`interior_dashboard`, `interior_seats`), one slot and two options, two `saved_builds` with one
configuration each and two selections. They were inserted in the local test database for the
screenshots and removed afterwards; verified after teardown: 0 models, 0 presets, 0 builds,
0 options, 0 fixture users. They will show real cars once Wave 1 rows are seeded.

### 5b. A defect found while building the UI

`compare_builds` takes **build_configuration** ids, and the service was passing **saved_build**
ids straight through. Every comparison would have joined two ids that match no
`build_selections` row and returned an empty result, which reads as "identical" - the most
misleading answer a comparison view can give.

The service now resolves each build's newest `build_configuration` (404 when a build has none)
and passes those to the function; `contract.spec.ts` creates one configuration per fixture build
so its 200 case exercises the real function.

It was found by reading the function body, not by a failing test: the contract test only
asserted 200 and an array. That is a gap in the test, and it is now covered by a real two-build
comparison with one changed and one identical slot.

## 6. #40, the holdback diff proof

PR #40 (`data/s04-holdback`, head `bf0c5f2`, 1 commit, 31 files, +214/-0). PROVEN by a
structural JSON diff of the head against its parent over all 28 model files: every difference
lies inside `.unavailable`; 28 of 28 files; nothing removed; +106/-0 within the data files. No
published value changed.

## 7. #41 and #42, state only

- #41 `data/wave1-c`, head `ed18c29`, base `main`, 1 commit, 12 files, +2761/-202, mergeable
  true, no row-counts file in the diff.
- #42 `ci/cost`, head `24350a4`, base `main`, 2 commits, 1 file, +81/-2.
- Neon: the "YOUR CAR" org (`org-withered-darkness-03650880`, free plan) lists **zero**
  projects. There is nothing to connect and nothing was created.

## 8. WERKS evidence (LOCAL, on `design/s04-werks`)

From `docs/evidence/werks/A11Y-AND-DRAWER.md`:

- axe WCAG 2.2 AA, thresholds untouched: 0 violations on all six pages.
  /ar 26 rules, /en 26, /ar/cars 21, /en/cars 21, /ar/studio 25, /en/studio 25.
- axe on the criterion 3 panels (the gate now covers them: `STUDIO_MODEL_ID`,
  `COMPARE_A`/`COMPARE_B` in `apps/web/scripts/axe.mjs`), 0 violations in both locales:
  /ar/studio?model= 26 rules, /en/studio?model= 26, /ar/studio/compare 20, /en/studio/compare 20.
  Same run re-measured the older pages and /ar now reports 17 rules passed and /en 18, not the
  26 recorded earlier - the home page applies fewer rules than the studio page. No violations
  either way; these are the current numbers and the earlier line above is left as it was
  measured then. Raw output: `docs/evidence/studio-fixtures/AXE-REPORT.txt`.
- Mobile drawer at 390x844, Playwright: opens on a `<summary>` click in both locales; tab order
  after opening, AR: الكاتالوج > الاستوديو > التعديلات > الجراج > EN — التبديل > الكل; EN:
  Catalog > Studio > Modifications > Garage > ع — Switch to > All; closes when a link inside it
  is followed; the AR drawer is right-aligned and reads right-to-left.
- Screenshots (LOCAL, locally served build): `cars-ar-desktop-1440.png`,
  `cars-en-desktop-1440.png`, `drawer-ar-mobile-390.png`, `drawer-en-mobile-390.png`,
  `studio-placeholder-ar-mobile-390.png`, `studio-placeholder-en-mobile-390.png`, all under
  `docs/evidence/werks/`.
- PLACEHOLDER is visible on the studio model at desktop and mobile widths (commit `6064f77`).
- Partial completeness is shown against the real schema (commit `73b9c55`) - and see section 3
  for the defect in the data behind it.

## 9. The seven blobs over 2 MB

| file                | bytes     |
| ------------------- | --------- |
| kloofendal HDR      | 5,451,493 |
| photo_studio HDR    | 6,375,901 |
| coupe.high.glb      | 2,053,300 |
| full_keys_2x.png    | 4,314,934 |
| coupe-lod0-tex3.png | 2,063,336 |
| coupe-lod0-tex4.png | 2,776,158 |
| suv-lod0-tex0.png   | 2,027,312 |

Two are environment maps, one is the studio GLB, four are textures. They are the reason the
studio route's first load is heavy; `b376f2d` keeps three.js out of the first load but does not
shrink these files. PROPOSED: KTX2/Draco with a load budget, separately reviewed.

## 10. Branch and PR state (GitHub API, 01:08 EET)

```
main                        fca6428  (#39 merged under the owner's approval; nothing else merged)
#36 design/s04-werks        e50ba69  18 commits  45 files  +2906/-248  mergeable true  open, draft false
#37 feat/s04-enforcement    dd014c9  12 commits  26 files  +1732/-22   mergeable true  open
#40 data/s04-holdback       bf0c5f2   1 commit   31 files   +214/-0     mergeable null  open
#41 data/wave1-c            ed18c29   1 commit   12 files  +2761/-202   mergeable true  open
#42 ci/cost                 24350a4   2 commits   1 file      +81/-2     mergeable null  open
#43 feat/s04-studio-compare-fitment b739482  7 commits 33 files +1394/-6  mergeable true  open, DRAFT
#44 docs/s04-night-pack      a204633  3 commits   2 files   +311/-0     mergeable null  open, DRAFT
```

`mergeable: null` means GitHub had not finished computing it at read time; it is not a conflict
claim.

CI: every push tonight produced a run with 8 jobs and **0 steps executed**, e.g. run
47444086807 on `ce05940` and run 47443246236 on `e50ba69`, both `conclusion: failure`, every job
`steps=0` in about 4 seconds. This is the private-repository behaviour we have seen all night.
It is labelled, not chased, and **no run tonight is claimed green**.

One untidy item, stated as it is: `design/s04-werks` still carries `e50ba69`, which puts the
compare API on the design branch. It is superseded by #43. It was left in place rather than
force-pushed; #36 is a design-review PR and nothing depends on that commit.

## 11. PROVEN / UNVERIFIED / NOT MEASURED

PROVEN locally:

- Constraint suite 85/85, rollback, and eight mutation checks that each fail when the guard is
  removed and pass when restored (#37).
- Wheel bound rejections and the two distinct fitment messages (#37).
- Bidi unit tests with known-good and known-bad strings (#37).
- API typecheck, eslint, prettier, 93 tests, and coverage 81.29% branches against the 0.80 gate
  (#43 branch).
- camera_presets and compare_builds as documented, contract-covered endpoints (#43).
- db-types: no drift, 64 tables.
- #40: 28/28 files changed only inside `.unavailable`.
- axe: 0 violations on six pages; drawer focus order, close-on-link, RTL mirroring (LOCAL).
- PLACEHOLDER visible on desktop and mobile (LOCAL screenshots).

UNVERIFIED / NOT MEASURED:

- Mobile Lighthouse 0.9 on any route. The machine cannot settle it (section 1).
- The 5-run matrix on six routes (section 1).
- The `rate-limit-redis` integration test: needs the `redis:7` service container.
- The criterion 3 UI against real seeded cars: it is built and proven against fixtures only
  (section 5a).
- Any CI result at all (section 10).
- Workstream 4's catalogue expansion: not started. The BMW X6 spot-check crops exist; the
  generation-by-generation expansion (BMW E46/F30/G20, G80/G82, G30/G60, G05, G06; Mercedes
  W206/W214/W223/W463/W465, CLA, GLE; Audi A3/A4/A6/Q5/Q7/Q8/RS6) needs official sources per
  row and was not attempted tonight. Zero guessed values is the rule, so nothing was filled in.

## 12. What the owner's decision is needed for

1. Whether a stub unit test is acceptable evidence for the throttle store's branches, or whether
   #37 should wait for a real CI run to settle that number. (Applied as option (a); the number
   now passes, and the distinction is stated above.)
2. Whether to seed real `vehicle_3d_models` and `camera_presets` rows so the criterion 3 UI can
   be built and shown, or to keep the UI unbuilt until real models land.
3. Whether the dataset defect fix (section 3) is a separate PR now or waits.
4. Workstream 4's catalogue expansion: which models first, and which official sources are
   acceptable for the Egypt market rows.

No merges, no tags, no visibility change, no spend, no threshold change. Guardrails held.

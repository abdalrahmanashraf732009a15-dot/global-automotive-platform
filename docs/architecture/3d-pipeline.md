# 3D pipeline — licensing, selection, and the reduction target

How a 3D car model gets into VISION: which licences are allowed, how candidates are scored, what
the reduction target actually measures, and which models are excluded from it. The numbers here are
the ones the code uses, quoted from the code.

Where this lives: `scripts/3d/` and `.github/workflows/3d-ci.yml` on the WP7 branch
(`feat/m1-wp7-3d-optimizer`, head `8053074`). At the base of the documentation branch that work is
**not yet merged into `feat/vision-phase-a`**, so the paths below do not exist there yet; they are
recorded here so the pipeline has one written description instead of a set of script comments. The
selection report is `docs/reports/m1-wp7-3d-selection-report.md` on the same branch.

The pipeline has two halves that never touch: **choosing** a model (licence and score) and
**shrinking** one (the reduction target). A model can be chosen and still fail the reduction target;
that is expected, and the two verdicts are recorded separately.

## 1. Licensing — allowed, refused, and why

Source: `scripts/3d/licenses-check.ts`.

| Licence           | Verdict     | Why                                                                                             |
| ----------------- | ----------- | ----------------------------------------------------------------------------------------------- |
| `CC0`             | **allowed** | public domain; no attribution, no conditions                                                    |
| `CC-BY`           | **allowed** | attribution is mandatory and must be rendered; a modification notice is required too            |
| `COMMERCIAL`      | **allowed** | an explicit commercial licence from the source, read and recorded per model                     |
| `CC-BY-SA`        | refused     | share-alike: the LOD reduction is a derivative, so the whole platform would inherit the licence |
| `CC-BY-NC`        | refused     | no commercial use, and the platform is commercial                                               |
| `CC-BY-ND`        | refused     | no derivatives, and the studio modifies geometry                                                |
| view-only         | refused     | cannot be downloaded, so it cannot be shipped                                                   |
| personal-use-only | refused     | free for personal use only, which the platform is not                                           |
| unknown           | refused     | the source does not say, and an unclear licence is a refusal, not a low score                   |

Two consequences worth stating plainly:

- A refused licence is **not** a low score. The candidate is dropped before scoring, so a
  beautifully modelled CC-BY-SA car never appears near the top of a list with a footnote.
- Price above zero is a refusal as well, independent of licence. The whole selection is restricted
  to free downloads, so "free" scores 10 of 100 for every candidate that survives at all — it is a
  confirmation, not a discriminator.

`licenses-check.ts` re-reads every `selected.json` and exits non-zero if a selection carries a
licence outside the allowed list or a price above zero.

## 2. Choosing a model — seven criteria, 100 points, minimum 70

Source: `scripts/3d/compare-models.ts`. The weights come from the order and they add to exactly 100,
so the score is already out of 100 and the minimum is a plain comparison:

| Criterion         |  Weight | How the points are earned                                                                                  |
| ----------------- | ------: | ---------------------------------------------------------------------------------------------------------- |
| `interior`        |      25 | full 25 **only** when the downloaded GLB carries interior node or material names; a metadata claim earns 0 |
| `realism`         |      20 | by polygon count: >100k full, >50k 70%, >20k 40%, ≤20k 0                                                   |
| `license`         |      15 | CC0 15, commercial 15, CC-BY 12 (attribution obligation)                                                   |
| `free`            |      10 | price 0                                                                                                    |
| `materials`       |       5 | the model ships materials                                                                                  |
| `renderQuality`   |      10 | studio render from the preview image 10, clean render 5, nothing else                                      |
| `generationMatch` |      15 | stated model year ≤5 years old 15, 5–10 years 7.5, unknown 0, year only in tags 0                          |
| **Total**         | **100** | `TARGET_SCORE = 70`                                                                                        |

Rules that are gates rather than points, applied before scoring:

- **No preview image, or a placeholder / clay render / watermark / frame too dark to judge → refused.**
  Render quality is read from the image itself (size, brightness, spread, saturation, corner
  uniformity, edge energy, plus OCR over the frame and its bottom band), never from metadata. This
  is the fix for the reviewer's first refusal: three chosen models had Sketchfab's grey placeholder
  and a metadata heuristic still scored it as a render.
- **Older than 10 years → refused** (`MAX_MODEL_AGE_YEARS = 10`): not a current generation.
- **Watermark or mesh defects (snow-covered, damaged, missing UVs) → refused.**
- **A candidate that is not the model being searched for → refused** (title and tags must name it).
- **Mercedes-Benz → refused outright** — see section 5.

Score is `round(raw / 100 × 100)`, i.e. the weighted points normalised to 100. A brand with nothing
that clears 70 gets no selection, and the gap is recorded with the numbers instead of being filled
with a worse model.

Current result, on the nine brands the catalogue carries: **4 usable at 70+** — Honda Civic Type R
2023 (92), Hyundai Tucson Plug-in Hybrid 2025 (92), Lexus RX500h F Sport 2023 (92), Nissan Patrol
VTC 2019 (85) — and 5 brands left to M2 because the free field does not contain a model that clears
the gates.

## 3. The reduction target — achievable savings

Source: `scripts/3d/check_target.py` and `scripts/3d/artifacts_summary.py`. The point of the
formula is that textures may not be touched, so the target is measured only against the geometry
that is left.

In the order's notation:

```
geometry      = file_size - images_size
max_possible  = 0.5 * geometry
target        = 0.9 * max_possible
```

The implementation, with `GEOMETRY_RATIO=0.5` and `ACHIEVABLE_TARGET_PCT=90` from the environment:

```
max_possible      = size_before - images_size - geometry_size * (1 - GEOMETRY_RATIO)
achievable_target = max_possible * ACHIEVABLE_TARGET_PCT / 100
pass              = (size_before - size_after) >= achievable_target
```

These are the same arithmetic: `size_before - images_size` **is** `geometry`, so
`geometry - geometry × 0.5 = 0.5 × geometry`. `check_target.py` recomputes every term from the GLB
files themselves, source and optimised, and never takes the verdict from the run record.

Measured on the four studio vehicles at the default settings (`--ratio 0.5 --draco-level 6`):

| Model            |  Saved | Max possible | Target | Status   |
| ---------------- | -----: | -----------: | -----: | -------- |
| `coupe`          | 31.23% |       20.94% | 18.84% | pass     |
| `suv`            | 30.55% |       19.81% | 17.83% | pass     |
| `test_sport_001` | -7.09% |       50.00% | 45.00% | excluded |
| `test_suv_001`   | -7.36% |       50.00% | 45.00% | excluded |

Why the textured cars can pass and the file barely moves: the images are the larger part of the
file, and they are kept byte-identical. `coupe.high.glb` is 58.1% textures, so its ceiling with
textures untouched is 41.87%; the geometry inside it shrinks by about 76%, and the target is
measured against that geometry, not against the whole file.

## 4. The procedural-model exception

`test_sport_001` and `test_suv_001` are built by a script (`tools/3d/build-test-vehicles.mjs`), not
downloaded. They carry **no embedded images at all**, so `images_size = 0` and `geometry` is the
whole file minus the JSON chunk. Their JSON chunk is 7,812 bytes of 13,944 — **56% of the file** —
so the most any run can save is **44.0%**, against a 45% target. The target is unreachable without
deleting geometry entirely, which would delete the vehicle.

They are therefore **excluded from the reduction target**, with that arithmetic recorded next to
them, and the exclusion is a documented exception rather than a silenced failure. They still run
through the optimiser and still produce artifacts; only the target verdict is waived. The
`Reduction target (per model)` CI job is red while a model misses its target, which on today's
assets means exactly these two.

## 5. Mercedes-Benz: refused, and what the catalogue keeps

`BRAND_3D_REFUSED` in `compare-models.ts` carries the decision and its date:

> Mercedes-Benz 3D is refused (rights refused 2026-12-09); the catalogue keeps the data and the name only.

A Mercedes-Benz candidate is refused before scoring, whatever its licence says. A free CC-BY
Mercedes model does not change this: the refusal is about the marque's rights, not the model
author's. The brand still appears in the catalogue as data, and its name is still used to describe
that data; see [company-licensing.md](company-licensing.md) for the four rights classes and what is
approved in each.

## 6. M2 expansion

The selection covers the nine brands the database carries. The **M2 expansion brands are Mazda,
Subaru and Volvo**; a brand outside those nine is never searched for a selection today, and adding
one is a data decision first (the catalogue has to carry it) and a 3D decision second.

## 7. What the optimiser does, and what it deliberately does not do

Source: `scripts/3d/optimize_glb.py`, `scripts/3d/README.md`.

- Blender, headless, no add-ons, no pip, no network. The script runs on 3.6+, but the repo's assets
  are `EXT_meshopt_compression`, which Blender reads only from 5.2 — the measured numbers are on
  **Blender 5.3.1**, and the 4.2.10 attempt that failed is kept as a log.
- Decimate to `--ratio 0.5`, export with Draco (`--draco-level 6`), then **put every embedded image
  back byte-identical** and re-import the output as a validity check. No image is converted to AVIF
  or WebP, resized or dropped. An image that cannot be matched back exits `4` instead of shipping a
  re-encoded texture.
- The original is never written: the output path must differ from the input, checked before import.
- Node names, materials and the scene graph survive, because `asset_manifest.json` relies on them
  for roles and anchors.
- The output is **Draco-compressed and the web loader has no `DRACOLoader`**, so an optimised file
  cannot be dropped into `apps/web/public/models/` and served as-is. Optimised files are build
  artefacts; adding them to that directory would also fail the asset-manifest and LOD-budget checks.

## 8. Naming

The reduction criterion is described in this document by what it measures — achievable savings
against geometry that excludes textures. It is not named after an order number; the criterion is a
technical definition, and a definition named after the message that carried it is unusable a month
later.

## 9. Where the CC-BY-SA refusal is enforced

Section 1 says CC-BY-SA is refused because the LOD reduction is a derivative and the whole platform
would inherit the licence. That refusal is not only a note in a document: Order 018 (2026-12-14)
made it the rule for every asset, and four places apply it.

1. `apps/api/src/media/media-upload.service.ts` (`ALLOWED_LICENSE_TYPES`): the upload API.
2. `tools/licenses/check-licenses.mjs` (`pnpm check:licenses`): the asset-file gate, which now
   checks the licence type a record names, not only that the file is listed. The 3D records in
   `docs/licenses/3d-models.json` carry `licenseType`, and a `self-made` model is recorded as
   `PROJECT-GENERATED`.
3. Migration `0018_cc_by_sa_rejected.sql`: `license_is_approved()` requires a type the platform can
   honour, and `ck_license_type_refused` refuses a ShareAlike, NC or ND class on `asset_licenses`,
   which is the table `vehicle_3d_models.license_id` and `assets_3d.license_id` point at. A refused
   model therefore cannot be published, whatever its `verification_status` says.
4. `scripts/validate-licenses.ts` (`pnpm validate:licenses`): the sweep over every licence row and
   over what published content sits on.

The 3D half of the policy is `tools/licenses/license-policy-3d.json` (order 068 §4: CC-BY-SA is allowed for model files with credit; the 2D half, `license-policy-2d.json`, still refuses it). The reasoning, the allow-lists and the
fonts exception are written once in [image-licensing.md](image-licensing.md#9-sharealike-is-refused-everywhere-order-018-2026-12-14)
and in [ADR-0018](../adr/ADR-0018-cc-by-sa-refused.md).

`scripts/3d/licenses-check.ts` on the WP7 branch keeps its own allow-list for candidates, and it
already refuses CC-BY-SA (section 1). When that branch merges it should read the policy file instead
of keeping a second copy. Until then the two lists agree on the refused class, and
`tools/licenses/license-check.spec.ts` asserts the same for the image pipeline's validator (WP16), so
neither branch can merge with a policy that contradicts this one.

## Evidence

- `docs/reports/m1-wp7-3d-selection-report.md` — every candidate, its score and its refusal reason,
  with the preview image that decided it.
- `docs/reports/m1-wp7-3d-report.md` — the optimiser run record and the target verdict per model.
- `scripts/3d/optimize-results.json` — per-file bytes before and after, image counts, re-import check.
- `docs/reports/evidence/wp7/` — raw run logs and `sha256-manifest.txt` for every source and output.
- `.github/workflows/3d-ci.yml` — the smoke run, the twelve-file run and the per-model target gate.

## Order 016 — the licence lists, restated

Order 016 (14 December 2026) restates the licence rule for 3D models and applies the same reasoning
to images (§1 above already refuses the same licences, from `scripts/3d/licenses-check.ts`). The
lists, in the order's own terms:

### Allowed Licenses (3D Models)

- CC0
- CC-BY (with attribution)
- commercial (paid)

### Rejected Licenses (3D Models)

- CC-BY-SA (decimation = derivative = SA)
- CC-BY-NC (non-commercial)
- CC-BY-ND (no derivatives)
- view-only
- free-for-personal-use-only
- unknown

### Note on CC-BY-SA

Same reason as images: decimation creates a derivative, and CC-BY-SA requires the derivative to be
licensed under SA. Every model is decimated to a level-of-detail budget before it is served, so a
CC-BY-SA model reaches the whole site through the decimated file and forces the site to be SA.

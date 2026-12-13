# M1 WP7 — 3D asset optimizer

Status: implemented on `feat/m1-wp7-3d-optimizer`, draft pull request #188 against
`feat/vision-phase-a`. No merge, no `main`, no tag, no force push. The source GLBs are only ever
read.

## What is in the branch

| file                                      | what it is                                                                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/3d/optimize_glb.py`              | The optimizer: import, Decimate, Draco export, image passthrough, re-import check.                                                         |
| `scripts/3d/artifacts_summary.py`         | Turns a run's outputs into the record below: sizes, sha256, image share, reduction against what is possible.                               |
| `scripts/3d/check_target.py`              | Reads that record and fails when a model misses the target.                                                                                |
| `docs/reports/wp7-artifacts-summary.json` | The committed record of the run named inside it. The reference for every number in this report.                                            |
| `docs/reports/evidence/wp7/`              | Raw logs: the four default runs, the `--ratio 0.25` run, the Blender 4.2.10 attempt, the `@gltf-transform` re-read, and a sha256 manifest. |
| `.github/workflows/3d-ci.yml`             | Smoke gate, the four-model run, the artifacts and the target gate.                                                                         |
| `scripts/3d/README.md`                    | Usage, options, the rules it enforces, the caveats.                                                                                        |

## The four models: the reviewer's names and the files that exist

The reviewer named `test-coupe`, `test-suv`, `test-sports`, `test-suv-02`. No file or id with
those names exists in this repository — checked on `feat/vision-phase-a` and on `main`, and in the
model registry `apps/web/public/models/asset_manifest.json`. Nothing was invented to match the
names; the four studio vehicles that do exist were used:

| reviewer's name | repository model id | repository files                     |
| --------------- | ------------------- | ------------------------------------ |
| `test-coupe`    | `coupe`             | `coupe.high/medium/low.glb`          |
| `test-suv`      | `suv`               | `suv.high/medium/low.glb`            |
| `test-sports`   | `test_sport_001`    | `test_sport_001.high/medium/low.glb` |
| `test-suv-02`   | `test_suv_001`      | `test_suv_001.high/medium/low.glb`   |

`StudioViewer.tsx` names the same four. There is no `apps/web/src/data/3d/models.json` on either
branch; the registry is `apps/web/public/models/asset_manifest.json`.

## Running it

```bash
blender --background --python scripts/3d/optimize_glb.py -- in.glb out-optimized.glb
```

The numbers below were produced with **Blender 5.3.1** (official tarball, sha256
`32949925325bb85ee4273ea4c05841aa7abad81c5549c1543409f6824bc182fe`, headless). **Blender 4.2.10
LTS fails on these assets**: the import stops with
`Extension EXT_meshopt_compression is not available on this addon version`. The full attempt,
including the traceback and the same command succeeding on 5.3.1, is in
`docs/reports/evidence/wp7/blender-4.2.10-attempt.log`. The script itself runs on Blender 3.6 and
newer; 5.2+ is the first version that can read `EXT_meshopt_compression`.

## The criterion: achievable-savings

The criterion is **achievable-savings**: how much of the reduction that is actually available did
the run take? Per file, with `ACHIEVABLE_TARGET_PCT=90` and `GEOMETRY_RATIO=0.5` set as environment
parameters rather than constants in the code:

- `images_size` = the bytes of the embedded images in the source GLB, which must not be touched
- `json_chunk_size` = the JSON chunk of the source GLB, read from the file and recorded
- `geometry_size = size_before - images_size`
- `max_possible = size_before - images_size - geometry_size * (1 - GEOMETRY_RATIO)`
- `achievable_target = max_possible * ACHIEVABLE_TARGET_PCT / 100`
- `meets_target = (size_before - size_after) >= achievable_target`

`scripts/3d/check_target.py` recomputes every one of those from the GLB files themselves, source and
optimized; it never takes `meets_target` from the record. The record supplies only the model names
and the exclusions below.

| model            | size_before | size_after |  saved | images_size | json_chunk | max possible | target | status   |
| ---------------- | ----------: | ---------: | -----: | ----------: | ---------: | -----------: | -----: | :------- |
| `coupe`          |   2,053,300 |  1,412,032 | 31.23% |   1,193,530 |     32,104 |       20.94% | 18.84% | PASS     |
| `suv`            |     564,408 |    391,956 | 30.55% |     340,788 |      8,396 |       19.81% | 17.83% | PASS     |
| `test_sport_001` |      13,944 |     14,932 | -7.09% |           0 |      7,812 |        50.0% |  45.0% | excluded |
| `test_suv_001`   |      13,904 |     14,928 | -7.36% |           0 |      7,808 |        50.0% |  45.0% | excluded |

`coupe` and `suv` pass with room: 31.23% against a target of 18.84%, and 30.55% against 17.83%. The
order's table reads 18.85% for `coupe` because it rounded the 20.94% possible figure to two decimals
before multiplying by 0.9; this report multiplies the unrounded figure. The verdict is the same.

### The two excluded models

`test_sport_001` and `test_suv_001` are outside the criterion. The order's arithmetic, recomputed
from the files:

- `test_sport_001`: JSON chunk = 7,812 bytes of 13,944 = 56%. Max possible savings = 44.0%.
  Target = 45%. Impossible without removing geometry entirely.
- `test_suv_001`: JSON chunk = 7,808 bytes of 13,904 = 56%. Max possible savings = 43.8%.
  Target = 45%. Impossible without removing geometry entirely.

Both are 10-14 KB files with no textures at all, so the target is 90% of a 50% ceiling, and their
own JSON chunk is already more than half the file. No Blender-based run that keeps the scene graph
intact can reach it. The exclusion is recorded in `wp7-artifacts-summary.json` under each model
(`excluded`, `exclusion_reason`) and printed by the target job, so it is visible rather than silent.

For the two textured vehicles the pictures are the larger part of the file, which is why the
criterion measures against the geometry rather than the whole file:

| file               | texture bytes in source | share of source | ceiling with textures untouched |
| ------------------ | ----------------------: | --------------: | ------------------------------: |
| `coupe.high.glb`   |               1,193,530 |           58.1% |                          41.87% |
| `coupe.medium.glb` |                 362,528 |           45.7% |                          54.35% |
| `coupe.low.glb`    |                 111,462 |           30.9% |                          69.11% |
| `suv.high.glb`     |                 340,788 |           60.4% |                          39.62% |
| `suv.medium.glb`   |                 253,694 |           68.8% |                          31.24% |
| `suv.low.glb`      |                  85,582 |           48.6% |                          51.37% |

## 3D model selection: the nine brands in the database

Order 011 §2 set the target at nine models, one for each brand the database carries, after removing
Mercedes-Benz (its 3D rights were refused): BMW, Audi, Toyota, Honda, Nissan, Hyundai, Kia, Chevrolet,
Lexus. The reviewer then refused the first selection because three chosen models had Sketchfab's grey
placeholder as their preview and a metadata heuristic still scored it as a render. The selection was
rebuilt around the image itself:

- `scripts/3d/check_thumbnails.py` downloads every candidate's preview, opens it, measures it (size,
  brightness, spread, saturation, corner uniformity, edge energy) and runs OCR over the frame and its
  bottom band. Placeholder, watermark, clay render, a frame too dark to judge and a missing image all
  refuse the model.
- Render quality is read from that image only: a studio render earns the full 10, a clean render 5,
  and nothing else scores.
- Interior is only counted when the downloaded GLB carries interior node or material names.
- Generation is a stated model year: five years or newer full, five to ten half, older than ten
  refuses, a year that appears only in a tag scores nothing.

**Result: 4 of 9 usable, 5 need M2 (budget or a commercial licence).**

| Brand   | Model                               | Year | Score | Licence |
| ------- | ----------------------------------- | ---: | ----: | ------- |
| Honda   | 2023 Honda civic type r             | 2023 |    92 | CC-BY   |
| Hyundai | 2025 Hyundai Tucson Plug- In Hybrid | 2025 |    92 | CC-BY   |
| Lexus   | 2023 Lexus RX500h F Sport           | 2023 |    92 | CC-BY   |
| Nissan  | Nissan Patrol VTC 2019              | 2019 |    85 | CC-BY   |

BMW, Audi, Toyota, Kia and Chevrolet have no model that clears every gate once the image is evidence:

| Brand     | Why nothing was selected                                                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BMW       | the only model with a real preview and an interior (BMW 3-series Sedan With HQ Interior) carries a HUM3D plate; the six previews by the same author read "humster" by OCR |
| Audi      | the A6 2019 preview is a flat clay frame (spread 8.2, edge energy 1.5); the 2021 C8 has no interior node                                                                  |
| Toyota    | every Land Cruiser 300 preview is Sketchfab's default placeholder or a clay render                                                                                        |
| Kia       | the Sportage previews are placeholders or clay; the 2026 model has no interior node                                                                                       |
| Chevrolet | the Tahoe previews are too dark to judge (mean brightness 22 of 255) or carry UV defects                                                                                  |

Full tables, with every refused candidate and every candidate that scores under 70, are in
`docs/reports/m1-wp7-3d-selection-report.md`, and the preview image of each is committed under
`docs/reports/evidence/wp7/thumbs/`.

## Numbers, from the logs

Default settings, `--ratio 0.5 --draco-level 6`. Every row is the `optimize_glb:` line the script
printed; the source is `docs/reports/evidence/wp7/optimize-<model>.log`.

| file                        | before (bytes) | after (bytes) | reduction |        triangles |
| --------------------------- | -------------: | ------------: | --------: | ---------------: |
| `coupe.high.glb`            |      2,053,300 |     1,412,004 |    31.23% | 36,178 -> 18,085 |
| `coupe.medium.glb`          |        794,132 |       471,784 |    40.59% |  13,233 -> 6,610 |
| `coupe.low.glb`             |        360,840 |       179,124 |    50.36% |   5,438 -> 2,716 |
| `suv.high.glb`              |        564,408 |       391,940 |    30.56% |   7,950 -> 3,975 |
| `suv.medium.glb`            |        368,960 |       281,204 |    23.78% |   2,921 -> 1,460 |
| `suv.low.glb`               |        176,004 |       108,076 |    38.59% |   2,084 -> 1,041 |
| `test_sport_001.high.glb`   |         13,944 |        14,932 |    -7.09% |     1,940 -> 970 |
| `test_sport_001.medium.glb` |         11,668 |        13,152 |   -12.72% |     1,140 -> 570 |
| `test_sport_001.low.glb`    |         10,360 |        11,900 |   -14.86% |       644 -> 322 |
| `test_suv_001.high.glb`     |         13,904 |        14,928 |    -7.36% |     1,940 -> 970 |
| `test_suv_001.medium.glb`   |         11,656 |        13,056 |   -12.01% |     1,140 -> 570 |
| `test_suv_001.low.glb`      |         10,352 |        11,904 |   -14.99% |       644 -> 322 |

Aggressive run, `--ratio 0.25 --draco-level 7`, from
`docs/reports/evidence/wp7/ratio-0.25.log`:

| file                        | before (bytes) | after (bytes) | reduction |       triangles |
| --------------------------- | -------------: | ------------: | --------: | --------------: |
| `coupe.high.glb`            |      2,053,300 |     1,349,860 |    34.26% | 36,178 -> 9,040 |
| `coupe.medium.glb`          |        794,132 |       440,612 |    44.52% | 13,233 -> 3,301 |
| `coupe.low.glb`             |        360,840 |       161,196 |    55.33% |  5,438 -> 1,357 |
| `suv.high.glb`              |        564,408 |       369,348 |    34.56% |  7,950 -> 1,986 |
| `suv.medium.glb`            |        368,960 |       271,408 |    26.44% |    2,921 -> 730 |
| `suv.low.glb`               |        176,004 |       100,480 |    42.91% |    2,084 -> 520 |
| `test_sport_001.high.glb`   |         13,944 |        12,768 |     8.43% |    1,940 -> 484 |
| `test_sport_001.medium.glb` |         11,668 |        11,896 |    -1.95% |    1,140 -> 284 |
| `test_sport_001.low.glb`    |         10,360 |        11,140 |    -7.53% |      644 -> 160 |
| `test_suv_001.high.glb`     |         13,904 |        12,792 |      8.0% |    1,940 -> 484 |
| `test_suv_001.medium.glb`   |         11,656 |        11,772 |     -1.0% |    1,140 -> 284 |
| `test_suv_001.low.glb`      |         10,352 |        11,112 |    -7.34% |      644 -> 160 |

## Verification status

- **before**: verified. Those are the files in the repository, unmodified; their sha256 is in
  `docs/reports/evidence/wp7/sha256-manifest.txt`.
- **after**: the artifacts. `docs/reports/wp7-artifacts-summary.json` records `sha256_after` for
  every LOD of every model, taken from the artifacts of the run named in its `run_id` and
  `artifacts_url` fields. Download an artifact, run `sha256sum` on a file, and it matches the
  record; the sizes in the record are the artifact sizes, not a local measurement.
- The workflow regenerates that same record on every run, uploads it as the `wp7-artifacts-summary`
  artifact and prints it in the step summary, so a later run's numbers are checkable the same way.

## Images are not touched

Blender's exporter copies a packed original through unchanged in most cases, but a picture that
one material uses as colour and another uses as data is split in two and the copy comes back
re-encoded as PNG — 642,306 bytes instead of the source's 52,006 on `coupe`. The passthrough step
rewrites every image payload with the byte-identical source bytes and re-reads the file to prove
it; if any image cannot be matched the run exits 4 rather than ship a re-encoded texture. Every run
recorded `images_unmapped: 0`, and every output carries only `image/webp`, the same as its source.
No AVIF or WebP conversion, no resize, no dropped texture.

## Independent re-read of the outputs

Outside Blender, with `@gltf-transform/core` 4.5.1 and `draco3dgltf` 1.5.9 on Node 22.24.0: all
twelve files parse, the Draco meshes decode, the textures are `image/webp`, and the triangle counts
match the optimizer's. Log: `docs/reports/evidence/wp7/gltf-transform-check.log`. Three rows differ
by one to three triangles (`coupe.low` 2,703 against 2,716, `coupe.medium` 6,609 against 6,610,
`suv.low` 1,038 against 1,041) because glTF-Transform counts index count / 3 while Blender counts
the triangulated polygons it wrote; the log carries both readings.

## CI

`.github/workflows/3d-ci.yml` runs on `pull_request`, on pushes to `main` and `feat/vision-phase-a`,
and on demand. Every `run:` block starts with `set -euo pipefail`.

- **`Optimizer smoke (coupe)`**: optimizes `coupe.high.glb` with `--min-saving 1`, so the job fails
  unless the output really is smaller than the input. Uploads `glb-optimized-smoke-coupe`.
- **`Optimize the four studio vehicles`**: runs all twelve files. A model that fails stops the step,
  so the job fails; nothing is skipped quietly. Then `artifacts_summary.py` writes the record and
  `--expect docs/reports/wp7-artifacts-summary.json` refuses any output that is missing or larger
  than its recorded size (1% plus 64 bytes of slack for a different CPU). Only then are the four
  artifacts uploaded, each with `if-no-files-found: error`.
- **`Achievable-savings target (per model)`**: downloads the optimized files and the record, then
  runs `check_target.py`, which recomputes the numbers from the GLBs. It is green while every model
  that is not excluded reaches the target; the two excluded models are printed with their
  arithmetic instead of being skipped.

Blender is pinned by sha256 and downloaded from the official site with two mirrors behind it. The
hash is checked on every path, including a cache hit: the cache only ever stores the tarball, and
the verify step runs whether it was just downloaded or restored.

## Deviations

1. **The criterion is achievable-savings, and two models are excluded from it.** The exclusion is
   the order's own, with its arithmetic in the section above and in the record.
2. **The target job is green** on the four models: `coupe` and `suv` pass, the two procedural
   vehicles are excluded and printed with the numbers that justify it.
3. **The reviewer's model names do not exist in the repository.** Mapped, not invented, above.
4. **Blender 5.3.1, not 3.6.** 4.2.10 LTS fails at import on `EXT_meshopt_compression`; the log is
   in the evidence directory.
5. **No optimized GLB is committed to `apps/web/public/models/`.** `gen-asset-manifest.mjs`
   regenerates `asset_manifest.json` from that directory in CI and the LOD budget gate reads it, so
   adding files there would turn the Lint job red. The files travel as CI artifacts.
6. **Draco needs a decoder in the app.** `apps/web/src/lib/glb-loader.ts` builds a plain
   `GLTFLoader` with no `DRACOLoader`, so an optimized file cannot be served as-is until the loader
   registers one.

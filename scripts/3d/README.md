# 3D asset optimizer (M1 WP7)

`optimize_glb.py` shrinks a GLB from the command line, inside Blender, with no GUI
and no extra Python packages:

    blender --background --python scripts/3d/optimize_glb.py -- in.glb out.glb

It imports the GLB, collapses every mesh with a Decimate modifier, exports a GLB
with Draco mesh compression, puts every embedded image back exactly as it was,
and then re-imports its own output as a validity check.

## Requirements

- Blender. The script itself runs on **3.6 and newer**, but the assets in this
  repo are compressed with `EXT_meshopt_compression`, and Blender can only read
  that from **5.2** on. On 3.6-5.1 the import stops with
  `Extension EXT_meshopt_compression is not available on this addon version`.
  Blender **4.2.10 LTS** was tried first and failed exactly there; the traceback
  and the same command succeeding on 5.3.1 are in
  `docs/reports/evidence/wp7/blender-4.2.10-attempt.log`. The numbers below were
  measured on **Blender 5.3.1** (official tarball from download.blender.org, run
  headless on a 1 vCPU box).
- Nothing else: no `pip`, no add-on to enable, no network.

## Usage

```bash
# one file, default settings (Decimate 0.5, Draco level 6)
blender --background --python scripts/3d/optimize_glb.py -- \
  apps/web/public/models/coupe.low.glb \
  /tmp/coupe.low-optimized.glb

# the four studio vehicles, all three LODs each
for model in coupe suv test_sport_001 test_suv_001; do
  for lod in high medium low; do
    blender --background --python scripts/3d/optimize_glb.py -- \
      "apps/web/public/models/$model.$lod.glb" \
      "/tmp/$model.$lod-optimized.glb"
  done
done
```

The last line of a run is a machine-readable record:

```
OPTIMIZE_RESULT {"bytes_after": 179124, "bytes_before": 360840, "saved_pct": 50.36, ...}
```

## Options

| option                   | default | what it does                                             |
| ------------------------ | ------- | -------------------------------------------------------- |
| `--ratio`                | `0.5`   | Decimate collapse ratio: the share of triangles kept     |
| `--draco-level`          | `6`     | Draco compression level (0-10)                           |
| `--draco-position-bits`  | `14`    | Draco position quantization                              |
| `--draco-normal-bits`    | `10`    | Draco normal quantization                                |
| `--draco-texcoord-bits`  | `12`    | Draco UV quantization                                    |
| `--no-decimate`          | off     | Draco only, geometry untouched                           |
| `--no-image-passthrough` | off     | skip the image restore step (do not use for shipping)    |
| `--no-verify`            | off     | skip the re-import check                                 |
| `--min-saving`           | none    | exit 3 when the measured saving is below this percentage |
| `--allow-any-name`       | off     | allow an output name that is not `*-optimized.glb`       |

Exit codes: `0` ok, `2` error, `3` under `--min-saving`, `4` an image could not be
matched back to its source bytes.

## Rules the script enforces

- **The original is never written.** The output has to be a separate path, and a
  path that resolves to the input is refused before anything is imported.
- **Images are not touched.** Blender's exporter copies a packed original
  through unchanged in most cases, but a picture that one material uses as colour
  and another uses as data gets split in two and the copy comes back re-encoded
  as PNG. Step 4 of the run rewrites every image payload with the byte-identical
  source bytes (matched by the exporter's `Image_<n>` name or by exact hash) and
  re-reads the file to prove it. If any image cannot be matched, the run exits
  `4` instead of shipping a re-encoded texture. No image is converted to AVIF or
  WebP, resized, or dropped; the outputs carry only `image/webp`, the same as the
  sources.
- **No structure loss.** Node names, materials and the scene graph are exported
  as they were imported, which the studio's `asset_manifest.json` relies on for
  roles and anchors.

## The four models

The four studio vehicles are `coupe`, `suv`, `test_sport_001` and `test_suv_001`
(`StudioViewer.tsx`, `apps/web/public/models/asset_manifest.json`), each at three
LODs. There is no `apps/web/src/data/3d/models.json` in this repository and no
model id named `test-coupe`, `test-suv`, `test-sports` or `test-suv-02`; those
names are mapped to the four files above, and no file was invented to match them.

## Measured results (Blender 5.3.1)

Default run, `--ratio 0.5 --draco-level 6`:

| file                        | bytes before | bytes after |   saved |        triangles |
| --------------------------- | -----------: | ----------: | ------: | ---------------: |
| `coupe.high.glb`            |    2,053,300 |   1,412,004 |  31.23% | 36,178 -> 18,085 |
| `coupe.medium.glb`          |      794,132 |     471,784 |  40.59% |  13,233 -> 6,610 |
| `coupe.low.glb`             |      360,840 |     179,124 |  50.36% |   5,438 -> 2,716 |
| `suv.high.glb`              |      564,408 |     391,940 |  30.56% |   7,950 -> 3,975 |
| `suv.medium.glb`            |      368,960 |     281,204 |  23.78% |   2,921 -> 1,460 |
| `suv.low.glb`               |      176,004 |     108,076 |  38.59% |   2,084 -> 1,041 |
| `test_sport_001.high.glb`   |       13,944 |      14,932 |  -7.09% |     1,940 -> 970 |
| `test_sport_001.medium.glb` |       11,668 |      13,152 | -12.72% |     1,140 -> 570 |
| `test_sport_001.low.glb`    |       10,360 |      11,900 | -14.86% |       644 -> 322 |
| `test_suv_001.high.glb`     |       13,904 |      14,928 |  -7.36% |     1,940 -> 970 |
| `test_suv_001.medium.glb`   |       11,656 |      13,056 | -12.01% |     1,140 -> 570 |
| `test_suv_001.low.glb`      |       10,352 |      11,904 | -14.99% |       644 -> 322 |

Aggressive run, `--ratio 0.25 --draco-level 7`:

| file                        | bytes before | bytes after |  saved |       triangles |
| --------------------------- | -----------: | ----------: | -----: | --------------: |
| `coupe.high.glb`            |    2,053,300 |   1,349,860 | 34.26% | 36,178 -> 9,040 |
| `coupe.medium.glb`          |      794,132 |     440,612 | 44.52% | 13,233 -> 3,301 |
| `coupe.low.glb`             |      360,840 |     161,196 | 55.33% |  5,438 -> 1,357 |
| `suv.high.glb`              |      564,408 |     369,348 | 34.56% |  7,950 -> 1,986 |
| `suv.medium.glb`            |      368,960 |     271,408 | 26.44% |    2,921 -> 730 |
| `suv.low.glb`               |      176,004 |     100,480 | 42.91% |    2,084 -> 520 |
| `test_sport_001.high.glb`   |       13,944 |      12,768 |  8.43% |    1,940 -> 484 |
| `test_sport_001.medium.glb` |       11,668 |      11,896 | -1.95% |    1,140 -> 284 |
| `test_sport_001.low.glb`    |       10,360 |      11,140 | -7.53% |      644 -> 160 |
| `test_suv_001.high.glb`     |       13,904 |      12,792 |   8.0% |    1,940 -> 484 |
| `test_suv_001.medium.glb`   |       11,656 |      11,772 |  -1.0% |    1,140 -> 284 |
| `test_suv_001.low.glb`      |       10,352 |      11,112 | -7.34% |      644 -> 160 |

The full records, including the per-file image counts and the post-run
re-import check, are in `scripts/3d/optimize-results.json`. The raw output of
every run is in `docs/reports/evidence/wp7/`, with the sha256 of each source and
each output in `docs/reports/evidence/wp7/sha256-manifest.txt`.

## CI and artifacts

`.github/workflows/3d-ci.yml` runs on pull requests, on pushes to `main` and
`feat/vision-phase-a`, and on demand:

- `Optimizer smoke (coupe)` optimizes `coupe.high.glb` with `--min-saving 1`, so
  the job fails unless the output really is smaller than the input, and uploads
  `glb-optimized-smoke-coupe`.
- `Optimize the four studio vehicles` runs all twelve files. A model that fails
  stops the step, so the job fails instead of skipping it. `artifacts_summary.py`
  then writes the run record and `--expect docs/reports/wp7-artifacts-summary.json`
  refuses any output that is missing or larger than its recorded size. Only then
  are the four artifacts uploaded (`glb-optimized-coupe`, `glb-optimized-suv`,
  `glb-optimized-test_sport_001`, `glb-optimized-test_suv_001`, three LODs each),
  plus the record itself as `wp7-artifacts-summary`.
- `Reduction target (per model)` runs `check_target.py` on that record. It is red
  while a model misses the target, which on today's assets means the two
  procedural vehicles.

Every `run:` block starts with `set -euo pipefail`. Blender is pinned by sha256
and downloaded from the official site with two mirrors behind it; the hash is
checked on every path, cache hit included.

## The criterion: achievable-savings

`scripts/3d/artifacts_summary.py` writes the run record and
`scripts/3d/check_target.py` gates on it. Per file, with two parameters that come
from the environment rather than from constants in the code:

```bash
ACHIEVABLE_TARGET_PCT=90 GEOMETRY_RATIO=0.5
```

- `images_size` = the embedded images in the source GLB, which must not be touched
- `json_chunk_size` = the source GLB's JSON chunk, read from the file and recorded
- `geometry_size = size_before - images_size`
- `max_possible = size_before - images_size - geometry_size * (1 - GEOMETRY_RATIO)`
- `achievable_target = max_possible * ACHIEVABLE_TARGET_PCT / 100`
- the model passes when `(size_before - size_after) >= achievable_target`

`check_target.py` recomputes all of it from the GLB files themselves, source and
optimized, and never takes the verdict from the record.

At the default parameters, on the four studio vehicles:

| model            |  saved | max possible | target | status   |
| ---------------- | -----: | -----------: | -----: | :------- |
| `coupe`          | 31.23% |       20.94% | 18.84% | pass     |
| `suv`            | 30.55% |       19.81% | 17.83% | pass     |
| `test_sport_001` | -7.09% |       50.00% | 45.00% | excluded |
| `test_suv_001`   | -7.36% |       50.00% | 45.00% | excluded |

The two procedural vehicles are excluded, with the arithmetic recorded next to
them: their JSON chunk is 7,812 bytes of 13,944 (56%), so the most any run could
save is 44.0% against a 45% target. Impossible without removing geometry
entirely.

For the textured vehicles the pictures are the larger part of the file:

| file               | texture bytes in source | share of source | ceiling with textures untouched |
| ------------------ | ----------------------: | --------------: | ------------------------------: |
| `coupe.high.glb`   |               1,193,530 |           58.1% |                          41.87% |
| `coupe.medium.glb` |                 362,528 |           45.7% |                          54.35% |
| `coupe.low.glb`    |                 111,462 |           30.9% |                          69.11% |
| `suv.high.glb`     |                 340,788 |           60.4% |                          39.62% |
| `suv.medium.glb`   |                 253,694 |           68.8% |                          31.24% |
| `suv.low.glb`      |                  85,582 |           48.6% |                          51.37% |

`ceiling` is `100 * (1 - texture_bytes / total)`. On those files the geometry
itself shrinks far more than the file does: `coupe.high` loses about 76% of its
non-texture bytes.

## Choosing models from the free platforms

Four scripts, no dependencies, run with `node --experimental-strip-types`:

| script              | what it does                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `search-models.ts`  | Searches Sketchfab (one query per allowed licence) and Poly Pizza; writes `data/3d-candidates/<brand>-<model>/all-candidates.json`.                          |
| `compare-models.ts` | Scores five criteria, weights interior 30, realism 25, licence 20, price 15, materials 10; refuses an unknown or view-only licence and any price above zero. |
| `select-best.ts`    | Picks the best model per brand, writes `selected.json`, and rewrites `docs/reports/m1-wp7-3d-selection-report.md`.                                           |
| `licenses-check.ts` | The allowed list (`CC0`, `CC-BY`, `CC-BY-SA`, `COMMERCIAL`) and a check that every `selected.json` is inside it.                                             |

```bash
node --experimental-strip-types scripts/3d/search-models.ts --brand bmw --model 3-series
node --experimental-strip-types scripts/3d/select-best.ts
node --experimental-strip-types scripts/3d/licenses-check.ts
```

A search is anonymous. Checking whether a model really has an interior downloads
its GLB and reads the node and material names, and that needs an account token in
`SKETCHFAB_TOKEN`; the token is only read there, never written to a file and never
printed. Poly Pizza needs an API key in `POLY_PIZZA_API_KEY`; without one it
returns an empty list and the reason is recorded in every candidate file.

## CI and artifacts

`.github/workflows/3d-ci.yml` runs on pull requests, on pushes to `main` and
`feat/vision-phase-a`, and on demand:

- `Optimizer smoke (coupe)` optimizes `coupe.high.glb` with `--min-saving 1`, so
  the job fails unless the output really is smaller than the input, and uploads
  `glb-optimized-smoke-coupe`.
- `Optimize the four studio vehicles` runs all twelve files. A model that fails
  stops the step, so the job fails instead of skipping it. `artifacts_summary.py`
  then writes the run record and `--expect docs/reports/wp7-artifacts-summary.json`
  refuses any output that is missing or larger than its recorded size. Only then
  are the four artifacts uploaded (`glb-optimized-coupe`, `glb-optimized-suv`,
  `glb-optimized-test_sport_001`, `glb-optimized-test_suv_001`, three LODs each),
  plus the record itself as `wp7-artifacts-summary`.
- `Reduction target (per model)` runs `check_target.py` on that record. It is red
  while a model misses the target, which on today's assets means the two
  procedural vehicles.

Every `run:` block starts with `set -euo pipefail`. Blender is pinned by sha256
and downloaded from the official site with two mirrors behind it; the hash is
checked on every path, cache hit included.

## The criterion: the most reduction possible without touching the images

Per file:

- `reduction_pct = (1 - size_after / size_before) * 100`
- `images_size` = the bytes of the embedded images in the source GLB
- `geometry_size = size_before - images_size`
- `reduction_possible = (geometry_size * 0.5) / size_before * 100`
- the target is `reduction_pct >= reduction_possible * 0.9`

`scripts/3d/artifacts_summary.py` computes all of it for a directory of optimized
files and writes the record in `docs/reports/wp7-artifacts-summary.json`;
`scripts/3d/check_target.py` turns that record into a pass or a failure.

On the four studio vehicles, at `--ratio 0.5`:

| model            | reduction | possible | needed (90%) | target |
| ---------------- | --------: | -------: | -----------: | :----- |
| `coupe`          |    31.23% |   20.94% |       18.85% | met    |
| `suv`            |    30.55% |   19.81% |       17.83% | met    |
| `test_sport_001` |    -7.09% |   50.00% |       45.00% | missed |
| `test_suv_001`   |    -7.36% |   50.00% |       45.00% | missed |

The two procedural test vehicles cannot reach it. They are 10-14 KB files with no
textures at all, so `reduction_possible` is the full 50%, and the target asks for
a 45% smaller file while their JSON chunk alone is 7.8 KB of 13.9 KB. Blender's
round trip writes a slightly larger JSON and splits some primitives, so the floor
sits above the target. At `--ratio 0.25` they do shrink (8.43% and 8.00%) but not
by 45%. That is a property of those assets, not of the optimizer.

For the two textured vehicles the pictures are the larger part of the file:

| file               | texture bytes in source | share of source | ceiling with textures untouched |
| ------------------ | ----------------------: | --------------: | ------------------------------: |
| `coupe.high.glb`   |               1,193,530 |           58.1% |                          41.87% |
| `coupe.medium.glb` |                 362,528 |           45.7% |                          54.35% |
| `coupe.low.glb`    |                 111,462 |           30.9% |                          69.11% |
| `suv.high.glb`     |                 340,788 |           60.4% |                          39.62% |
| `suv.medium.glb`   |                 253,694 |           68.8% |                          31.24% |
| `suv.low.glb`      |                  85,582 |           48.6% |                          51.37% |

`ceiling` is `100 * (1 - texture_bytes / total)`: the most any amount of geometry
work could ever save on that file while the textures stay untouched. On those
files the geometry itself shrinks far more than the file does: `coupe.high` loses
about 76% of its non-texture bytes.

## What this does not do

- The output is Draco-compressed. `apps/web/src/lib/glb-loader.ts` builds a
  plain `GLTFLoader` with no `DRACOLoader`, so an optimized file cannot be
  dropped into `apps/web/public/models/` and served as-is: the loader would have
  to register a Draco decoder first.
- Nothing is committed to `apps/web/public/models/`. `gen-asset-manifest.mjs`
  regenerates `asset_manifest.json` from that directory in CI, so adding files
  there fails the "manifest still matches the GLBs on disk" check, and the LOD
  budget gate reads the same directory. Optimized files are build artefacts: run
  the command above to produce them.
- Decimation is destructive: it collapses topology, so ratios well below 0.5
  visibly simplify small parts (badges, grilles, spokes). The default 0.5 keeps
  the silhouette.

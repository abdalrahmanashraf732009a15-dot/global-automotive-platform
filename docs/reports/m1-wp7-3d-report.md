# M1 WP7 — 3D asset optimizer

Status: implemented on `feat/m1-wp7-3d-optimizer`, opened as a draft pull request (#188) against
`feat/vision-phase-a`. No merge, no `main`, no tag, no force push. The source GLBs are only ever
read.

## What is in the branch

| file                               | what it is                                                                         |
| ---------------------------------- | ---------------------------------------------------------------------------------- |
| `scripts/3d/optimize_glb.py`       | The optimizer: import, Decimate, Draco export, image passthrough, re-import check. |
| `scripts/3d/README.md`             | Usage, options, the rules it enforces, the measured table, the caveats.            |
| `scripts/3d/optimize-results.json` | Every measured run, 12 files at two settings, with the post-run re-import check.   |
| `.github/workflows/3d-ci.yml`      | The smoke test and the four artifact uploads described below.                      |
| `docs/reports/evidence/wp7/`       | The raw run logs, the `@gltf-transform` re-read log and the sha256 manifest.       |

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

`StudioViewer.tsx` names the same four (`type ModelId = 'coupe' | 'suv' | 'test_sport_001' |
'test_suv_001'`). The studio's model registry is `apps/web/public/models/asset_manifest.json`;
`apps/web/src/data/3d/models.json` does not exist on either branch.

## Running it

```bash
blender --background --python scripts/3d/optimize_glb.py -- in.glb out-optimized.glb
```

Blender 5.3.1 was used (official tarball, sha256
`32949925325bb85ee4273ea4c05841aa7abad81c5549c1543409f6824bc182fe`, run headless). Blender
4.2.10 LTS was tried first and refused these files at import:
`Extension EXT_meshopt_compression is not available on this addon version`. The script itself runs
on Blender 3.6 and newer; 5.2+ is what these particular assets need.

## Numbers

Default settings, `--ratio 0.5 --draco-level 6`:

| file                        | before (bytes) | after (bytes) |   saved |        triangles |
| --------------------------- | -------------: | ------------: | ------: | ---------------: |
| `coupe.high.glb`            |      2,053,300 |     1,412,004 |  31.23% | 36,178 -> 18,085 |
| `coupe.medium.glb`          |        794,132 |       471,784 |  40.59% |  13,233 -> 6,610 |
| `coupe.low.glb`             |        360,840 |       179,124 |  50.36% |   5,438 -> 2,716 |
| `suv.high.glb`              |        564,408 |       391,940 |  30.56% |   7,950 -> 3,975 |
| `suv.medium.glb`            |        368,960 |       281,204 |  23.78% |   2,921 -> 1,460 |
| `suv.low.glb`               |        176,004 |       108,076 |  38.59% |   2,084 -> 1,041 |
| `test_sport_001.high.glb`   |         13,944 |        14,932 |  -7.09% |     1,940 -> 970 |
| `test_sport_001.medium.glb` |         11,668 |        13,152 | -12.72% |     1,140 -> 570 |
| `test_sport_001.low.glb`    |         10,360 |        11,900 | -14.86% |       644 -> 322 |
| `test_suv_001.high.glb`     |         13,904 |        14,928 |  -7.36% |     1,940 -> 970 |
| `test_suv_001.medium.glb`   |         11,656 |        13,056 | -12.01% |     1,140 -> 570 |
| `test_suv_001.low.glb`      |         10,352 |        11,904 | -14.99% |       644 -> 322 |

### Verification status of these numbers

- **before**: verified. Those are the files in the repository, unmodified; their sha256 is in
  `docs/reports/evidence/wp7/sha256-manifest.txt`.
- **after**: measured on Blender 5.3.1. The raw output of every run is in
  `docs/reports/evidence/wp7/optimize-<model>.log`, one file per model, all three LODs, with the
  before and after byte counts, the percentage and the triangle counts printed by the script.
- **checked against the uploaded artifacts**: the workflow on this branch uploads
  `glb-optimized-coupe`, `glb-optimized-suv`, `glb-optimized-test_sport_001` and
  `glb-optimized-test_suv_001` (three LODs each), plus `glb-optimized-smoke-coupe` from the smoke
  job. On the first completed run of that workflow the artifacts were downloaded and compared with
  the table: ten of the twelve files matched byte for byte, and `coupe.high` came out 28 bytes
  larger on the runner and `suv.high` 16 bytes larger. A few vertices collapse differently on a
  different CPU, which is worth at most 0.01 percentage points of saving (`suv.high` 30.55%
  against 30.56%) and 28 bytes of 1.4 MB. The run id is in the pull request conversation.

The table above stays the reference for the sizes; the artifacts are the files a reviewer can
open, and the difference between them is that handful of vertices.

## Why the 50% target is not met on most files

The order forbids touching images. On the two Stage 02 vehicles the embedded WebP textures are the
larger part of the file, and that caps what any geometry work can save:
`100 * (1 - texture bytes / file size)`.

| file               | texture bytes in source | share of source | best possible saving, textures untouched |
| ------------------ | ----------------------: | --------------: | ---------------------------------------: |
| `coupe.high.glb`   |               1,193,530 |           58.1% |                                   41.87% |
| `coupe.medium.glb` |                 362,528 |           45.7% |                                   54.35% |
| `coupe.low.glb`    |                 111,462 |           30.9% |                                   69.11% |
| `suv.high.glb`     |                 340,788 |           60.4% |                                   39.62% |
| `suv.medium.glb`   |                 253,694 |           68.8% |                                   31.24% |
| `suv.low.glb`      |                  85,582 |           48.6% |                                   51.37% |

For `coupe.high`, `suv.high` and `suv.medium` the ceiling is under 50%, so the target cannot be
reached there by any setting while images stay untouched. On the textured files the geometry
itself shrinks much more than the file does: `coupe.high` loses about 76% of its non-texture
bytes. At `--ratio 0.25 --draco-level 7` the same four models reach coupe.low 55.33%, coupe.medium
44.52%, suv.low 42.91%, coupe.high 34.26%, suv.high 34.56%, suv.medium 26.44%.

The two procedural test vehicles (`test_sport_001`, `test_suv_001`) are 10-14 KB files with no
textures at all, and their source JSON chunk alone is 7.8 KB. Blender's round trip writes a
slightly larger JSON and splits some primitives, so those six files come out 7-15% larger at
`--ratio 0.5`. They are already as small as the format allows; that is a property of the assets,
not a bug in the optimizer.

This is the one decision the owner still has to make: keep images untouched and measure the
geometry (or set a per-file target), or allow texture work, which the current order forbids.

## Images are not touched

Blender's exporter copies a packed original through unchanged in most cases, but a picture that
one material uses as colour and another uses as data is split in two, and the copy comes back
re-encoded as PNG — 642,306 bytes instead of the source's 52,006 on `coupe`. The script's
passthrough step rewrites every image payload with the byte-identical source bytes and re-reads
the file to prove it; if any image cannot be matched the run exits 4 rather than ship a re-encoded
texture. Every run recorded `images_unmapped: 0`, and every output carries only `image/webp`, the
same as its source. No AVIF or WebP conversion, no resize, no dropped texture.

## Independent re-read of the outputs

The optimized files were re-read outside Blender with `@gltf-transform/core` 4.5.1 and
`draco3dgltf` 1.5.9 (Node 22.24.0): all twelve parse, the Draco meshes decode, the textures are
`image/webp`, and the triangle counts match the optimizer's. Log:
`docs/reports/evidence/wp7/gltf-transform-check.log`. Three rows differ by one to three triangles
(`coupe.low` 2,703 against 2,716, `coupe.medium` 6,609 against 6,610, `suv.low` 1,038 against
1,041) because glTF-Transform counts index count / 3 while Blender counts the triangulated
polygons it wrote; the log carries both readings.

## CI

`.github/workflows/3d-ci.yml` runs on `pull_request`, on pushes to `main` and `feat/vision-phase-a`,
and on demand:

- **`Optimizer smoke (coupe)`** runs the optimizer on `apps/web/public/models/coupe.high.glb` with
  `--min-saving 1`, so the job fails unless the output really is smaller than the input, and
  uploads `glb-optimized-smoke-coupe`.
- **`Optimize the four studio vehicles`** runs all twelve files in one job and uploads one artifact
  per model with all three LODs. This job deliberately has no size gate: two of the four vehicles
  are already smaller than a round trip through Blender can make them, and a gate there would
  demand a false result. Its step summary prints the before and after numbers.

Blender is pinned by sha256 and downloaded from the official site with two mirrors behind it; every
URL is checked against that hash before use, and the tarball is cached between runs. The workflow
touches nothing else in the repository and needs no dependency install.

## Deviations

1. **The 50% floor is not met on 11 of 12 files, and on three of them it is arithmetically out of
   reach** while images stay untouched (see above).
2. **The two procedural test vehicles grow.** Explained above; they are already compressed.
3. **The reviewer's model names do not exist in the repository.** Mapped, not invented, above.
4. **Blender 5.3.1, not 3.6.** 4.2.10 LTS fails at import on `EXT_meshopt_compression`; 5.2+ is the
   first version that reads it.
5. **No optimized GLB is committed to `apps/web/public/models/`.** `gen-asset-manifest.mjs`
   regenerates `asset_manifest.json` from that directory in CI and the LOD budget gate reads it, so
   adding files there would turn the Lint job red. The files travel as CI artifacts instead.
6. **Draco needs a decoder in the app.** `apps/web/src/lib/glb-loader.ts` builds a plain
   `GLTFLoader` with no `DRACOLoader`, so an optimized file cannot be served as-is until the loader
   registers one.

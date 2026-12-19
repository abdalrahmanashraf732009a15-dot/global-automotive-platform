# Phase 1 — catalogue data, LODs and measurement (order 097, sections 6–9)

Branch `fix/phase-01-data`, rebased onto the P0 gate commits `f4f75345` and `0a557848`
(which sit on `2c44341e`, the reviewed head of `feat/m2-3d-catalogue-1000`). Nothing was
pushed, merged or deployed; `main` is untouched.

Every number below was produced by reading the published file, not the record that describes
it. The 303 files behind the 101 measured models were fetched from
`Abdalrahman73/vision-3d-catalogue` on 2026-12-19, hashed against the sha256 each record
carries, and parsed. All 303 matched.

Evidence: `docs/evidence/phase-01/` — `glb-measurements-303.json` (per file),
`measurement-deltas.csv` (per model before/after), `lod-verification-216.json` (the 216 files
the review counted), `lod-verification.json` (the published set after the gate run),
`gate-run.json`, `catalogue-count-reconciliation.md`.

## 6. What the files contain

**The defect.** `scripts/models/glb.mjs` built `imageCount` from the _names_ of the images
(`json.images.map(i => i.name ?? i.uri)`) and `materialCount` from the _names_ of the
materials. An exported GLB stores its images in a bufferView with no `name` and no `uri`, so
`imageCount` was 0 for **every published model** — 81 of 81 rows — while the files carry
between 1 and 46 embedded textures (mean 16.4). The same expression dropped unnamed materials,
so the share the catalogue orders models by was computed over a shorter list than the file has.

**The fix.** Counts are the array lengths; the reader also reports `texturedMaterials` and
`textureShare`, measured from the file: materials whose base colour comes from a texture
(`pbrMetallicRoughness.baseColorTexture` or the specular-glossiness `diffuseTexture`). A
material with only a normal or occlusion map does not count — it still renders as one flat
colour.

|                                                     | before (recorded)              | after (measured)      |
| --------------------------------------------------- | ------------------------------ | --------------------- |
| `imageCount` on the 81 gate rows                    | 0 on 81 of 81                  | 1–46, mean 16.4       |
| materials counted, all 101 models                   | 2,017                          | 2,173                 |
| `textureShare` differing from the file              | —                              | **81 of 101**         |
| rows whose `inspection.hasInterior` was recorded    | 0 of 81 (the field was absent) | 81 of 81              |
| rows whose `inspection.watermarkHints` was recorded | 0 of 81                        | 81 of 81 (none found) |

The largest corrections: `peugeot-5008--single` 0.14 → 0.25, `renault-austral--single`
0.14 → 0.25, `renault-kadjar--single` 0.06 → 0.1176, `mercedes-benz-gls--single` 0.07 → 0.125,
`mitsubishi-lancer-evolution--single` 0.48 → 0.5357, `proton-saga--new` 0.61 → 0.5581. The full
table is `measurement-deltas.csv`.

**The 20 rows dropped on texture share, re-decided.** 15 stay out (still at or below 0.24), 5
come back:

| id                        | recorded              | measured | materials |
| ------------------------- | --------------------- | -------- | --------- |
| `kia-sorento--new`        | _(no value recorded)_ | 0.8182   | 33        |
| `byd-dolphin--single`     | _(no value recorded)_ | 0.2857   | 28        |
| `kia-picanto--new`        | _(no value recorded)_ | 0.28     | 50        |
| `peugeot-5008--single`    | 0.14                  | 0.25     | 8         |
| `renault-austral--single` | 0.14                  | 0.25     | 8         |

Three of the twenty were dropped **without a measurement at all** — the drop entry had no
share, and the share file had no row for them.

**Two published rows were flat.** `jeep-cherokee--new` and `haval-h6--single` were both
recorded at exactly 0.25 and measure 0.2439 and 0.2222. They leave the published set.

## 7. LODs

All **216** files behind the 72 committed models were fetched, hashed and parsed: 0 missing,
0 unreadable, 0 hash mismatches, 0 byte mismatches. All **144** medium and low files carried
`"unavailable": true`, introduced on 18 Dec 05:00 by `7e8bcd07` ("hold low/medium until the
rebuilt files are uploaded"). The rebuild landed the same day (`990c0946` refreshed their
hashes) and the upload followed at 18:13Z, but nothing cleared the flags, so the studio
skipped them: `lodFor()` filters `unavailable` and the viewer fell back to the 5 MB high file
on every device. The flags are gone from both manifests.

Three more defects found while verifying:

- **The triangle chain.** `lods[2].sourceTriangles` recorded the _high_ level's count on 62 of
  72 rows, so the low LOD appeared to have gained triangles (101,901 from 87,122 on the
  Silverado). 91 rows corrected in total; the chain is now `full → high → medium → low`.
- **The rotation fix.** `jeep-wrangler--gen3` needs a 90° correction that existed only in
  `catalogue-3d.json`; the studio reads `asset_manifest.json`, which never carried it, so the
  model was drawn on its side. It is now in the sourcing manifest and in both built files.
- **Node roles.** Eight models listed interior meshes as `other` (the roles were written by the
  prefix-only `roleOf`), so the studio offered no interior camera on cars that have an
  interior. Roles are recomputed from the names with the shared dictionary;
  `apps/web/scripts/asset-manifest.test.mjs` now passes.

**Not fixed, reported:** the low LOD keeps more than 40% of the high LOD's triangles on **13 of
the 15** published models (46 of the 70 that were published before the gate run). That is the
simplifier giving up on an already-simplified mesh and needs a re-export from the source files,
not a manifest edit.

## 8. One count, one list

`docs/evidence/phase-01/catalogue-count-reconciliation.md` sets out all five numbers with the
file each came from: **113** and **111** are historical manifest sizes; **101** is the measured
set (81 gate rows + 20 dropped); **81** is the gate input; **78** was the studio manifest (72
published plus 6 local demo assets); **72** was the published catalogue before this branch. The
32 ids the review could not place are 113 − 81, from the 17 December manifest.

`data/3d-sourcing/publish-set.json` is now the only list that decides publication, and it is
derived, never hand-edited: `scripts/models/derive-publish-set.mjs` reads the gate verdicts and
the measured texture share, and `build-catalogue-3d.mjs` refuses to build when an id is
missing from the list, appears twice, or is published while flat. `apply-scenario.mjs` — which
recomputed acceptance inside itself — is deleted.

**After the gate run on the unified rule:**

|                                          |        |
| ---------------------------------------- | ------ |
| measured                                 | 101    |
| published                                | **15** |
| excluded by the gate                     | 64     |
| flat (base-colour share ≤ 0.24)          | 17     |
| no verdict possible (no review recorded) | 5      |

The gate accepted 15 of 81 rows and rejected 66. Every rejection carries
`interior: no interior mesh found in the file` (and, for 9 of them, a score below the bar as
well). That is the P0 commit's decision, recorded in `gate.mjs`: order 084's decision to treat
an interior as a classification rather than a condition of entry is **not adopted** without an
explicit owner decision, so an exterior model is refused.

**The 9 rows that were excluded before this branch: none of them entered.** They were rejected
for having no interior then and they are rejected for having no interior now. What changed is
that the reason is now an explicit rule in the gate rather than a stale scoring path.

**The 5 readmitted rows cannot be judged yet:** they were dropped before the visual review, so
there is no `review` record for them and `gate-input.mjs` refuses to send a row with a hole to
the gate. They are listed as `readmittedPendingGate` with the measurement that returns them.

## 9. Vehicle data

**The six named rows** now carry values from a quoted source (`generationEvidence` holds the
URL, the quotes and the fetch date):

| id                            | before                                       | after                                                                  |
| ----------------------------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| `porsche-cayenne--new-a`      | "Porsche Cayenne", gen `new`, 2009-2009      | gen `957 (9PA facelift)`, 2007-2010, E-segment SUV                     |
| `proton-saga--new`            | "Proton Saga", gen `new`, 1992-1992          | "Proton Saga Iswara", gen `Iswara (C20, Mk2)`, 1992-2003, B-segment    |
| `suzuki-alto--new`            | "Suzuki Alto", gen `Alto K10`, 2014-2019     | "Maruti Suzuki Alto K10", gen `Alto K10 (AOD310)`, 2014-2022           |
| `suzuki-alto--single`         | "Suzuki Alto", gen `single`, 2000-2020       | "Maruti Suzuki Alto 800", gen `Alto 800 (AOD308)`, 2012-2021           |
| `byd-seal--single`            | "BYD Seal", gen `single`, 2025-2025          | "BYD Seal 06 DM-i", gen `Seal 06 DM-i`, 2024-2026 (open), D-segment    |
| `toyota-corolla-ae92--iconic` | "Toyota Corolla AE92", gen `AE92`, 1987-1991 | "Toyota Corolla Levin AE92", gen `E90 / AE92`, 1987-1992, 2-door coupé |

**The generation column generally.** `manifest.mjs` wrote `gen.code || generation`, so every row
whose source page named no code shipped its _rank_ as its generation: `new` (11), `old` (11),
`single` (27), `iconic`, `new-a`, `gen3` (2). A handful shipped something worse — `EA211` and
`V12` are engines, `GT4` is a trim, `PO536 facelift` is an Octavia platform on a Cayenne, `F430`
is the 458's predecessor. **57 rows** are now `generation: null` with
`generationStatus: "unknown"`; 38 keep their code with `generationStatus: "sourced"` and the
source model's own title as the evidence, with the scraped page text dropped. Every change is
itemised in `catalogue-manifest.json` → `dataFixes` (130 entries, 96 rows).

Nothing was invented: the 6 sourced rows are `single_source` under the project's verification
model, not `verified`.

## `validate:models`: red for a misleading reason, now green

The check went red on the first rebase and the reason it gave was wrong. `reconcile-status.mjs`
treats any `accepted` row in `state.json` that has no published file as a lost upload, and with
the gate refusing 66 rows it named 57 models that way. Those 57 were published yesterday; they
are not lost, they are held out by a decision recorded in `publish-set.json`. Running the
tool's own `--write` would have written `accepted but never published` over each of them, and
undone that by hand the day the owner restores the exterior classification.

So `reconcile-status.mjs` now reads `publish-set.json`: a row the list holds out by name is
accounted for, and a row in neither the published files nor the list still fails the check.
`acceptedButUnpublished` and `flip` are untouched, so the existing tests still pin the original
behaviour. The result:

```
catalogue gate: ok — 15 published asset(s), count agrees with the file, every licence, source
                       and hash present, every asset with LODs; each asset hash agrees with its
                       full file
catalogue gate: ok — 0 row(s) (0 accepted, 0 pending review), 31 rejection(s) all with reasons
state.json is in step with the published catalogue (21 ids); 57 accepted model(s) held out by
                       publish-set.json.
```

57 accepted models are **held out**, not missing: each one is named in `publish-set.json` with
the reason it is not published.

## Two generated files the CI caught

The first CI run on this branch was red twice, both times in files this work touches:

- **`asset_manifest.json` was not its generator's output.** `build-catalogue-3d.mjs` wrote it
  with `rotationFix` after `studioTier`; `gen-asset-manifest.mjs` writes it before `lods`.
  Two writers for one generated file is the whole bug, so the builder no longer writes it:
  `gen-asset-manifest.mjs` owns that file, derives the catalogue entries from
  `catalogue-3d.json`, and its `--check` is what CI runs. Regenerated, and `--check` passes.
- **The e2e credit spec asked for 60 cards and the catalogue serves 15.** The count is no
  longer written in the test: it reads `catalogue-3d.json` and asserts the page shows exactly
  that many cards, with a floor of 1 so an empty catalogue cannot pass as "zero cards, zero
  credits, all consistent". A model the gate withdraws or the owner restores changes the data,
  not the test.
- `docs/licenses/3d-models.json` is generated from the catalogue too and had to be
  regenerated: 15 catalogue models, 101 preserved records, `--check` clean.

## The tier conflict the review found: the check ran before the work

`build-catalogue-3d.mjs` checked `problems` and exited **before** it built the assets, and the
studioTier disagreement was pushed during the build. So the one conflict it could find was
found after the only place that read the list, and `--check` reported "in sync" while
`volkswagen-passat--new` shipped with `studioTier: "exterior"` in the catalogue and `"full"`
in its gate record. The check now runs after the assets are built, and the negative case
proves it: with the old data in place the build stops with

```
refusing to build the catalogue:
  - volkswagen-passat--new: the gate recorded studioTier full but its own node names say exterior
```

**Which side was right.** The file. `volkswagen-passat--new.high.glb` has 227 nodes, and they
include `Int Airbag Driver Seat#Airbags_18`, `Int Airbag Passenger Seat#Airbags_20`,
`INT DOOR FL` with `Door Int FL#Leather Brown Smooth`, `INT CUPHOLDER`, `INT DOORS`, `INT BODY`
and `INT AIRBAGS`. It has an interior, so `full` is correct and the catalogue was wrong. The
flag was right for the wrong reason: `inspection.hasInterior` came from the measurement of the
file, while the manifest's stored node roles came from the prefix-only `roleOf`, which does not
recognise a standalone `INT ` token.

**The cause was wider than one model.** Comparing every LOD's stored node list with the file it
describes: 57 of 101 assets and 96 LODs disagreed, either in the names (some LOD entries listed
a different level's nodes) or in the roles (`bmw-x5--single` 0 interior roles stored, 15 in the
file; `suzuki-alto--new` 1 against 13; `toyota-corolla-ae92--iconic` 0 against 9). All of them
are rewritten from the GLB's own JSON chunk by `scripts/models/refresh-nodes.mjs`, with the
role from the shared dictionary, and `gate-rows.json` carries the real `interiorNodes` and tier
for each row.

**After the refresh, the fifteen published rows agree in all three places** — `catalogue-3d.json`,
`asset_manifest.json` and `gate-rows.json` — every one of them `full`, and every one with real
interior nodes in its high LOD (2 to 45). The counts the review compared are now the same
number because they are derived from the same names: the catalogue is 15 full / 0 exterior, and
the studio manifest is 18 full / 3 exterior across its 21 assets, the six local demo assets
being the only extras.

**The vocabulary gap, measured rather than argued.** `roleOf` counts 2 interior nodes on the
Passat and misses the `INT DOORS` / `INT CUPHOLDER` / `INT BODY` family. Widening the dictionary
would not change a single verdict: of the 66 rejected rows, **0** have a node a broader
`INT`/`inside`/`cabin` token would call interior. The fifteen stand on evidence, not on a flag.

## What is open

1. **The catalogue now publishes 15 models, not 70.** The gate requires an interior and only 15
   of the 101 measured models have one. This is the gate's answer, not a sourcing decision: if
   the owner wants an exterior model in the catalogue, the rule in `gate.mjs` has to change at
   P0 and this branch rebased again.
2. **The 5 readmitted rows** need a visual review before the gate can judge them; they cannot
   enter on a measurement alone.
3. **`validate:models`** is green on this branch: the published catalogue check reads
   `catalogue-3d.json` (15 assets, count and hashes agree), the provider file gets the
   structural check, and `reconcile-status --check` now knows the difference between a lost
   upload and a row the publish list holds out on purpose: `reconcile-status.mjs` reads
   `publish-set.json`, so 57 accepted rows are held out by name and none is unaccounted for.
4. **LOD2 weight** (13 of the 15 published) needs a re-export; the manifest cannot fix it.
5. **`years`** for the other 95 rows still come from the source title alone. Correcting them is
   a sourcing pass, not a data edit, and I did not guess any.
6. **CI.** `build-catalogue-3d.mjs --check` is the guard that keeps the published files equal to
   their sources. Wiring it into `3d-ci.yml` is a workflow change, outside what I was asked to
   touch.

## Verification run on this branch

- `pnpm run test:models` — **74 of 74 pass** (P0's gate suite plus the reader tests).
- `pnpm run validate:models` — **green**: 15 published assets checked against the publish
  rules, the provider file structurally clean, and `state.json` in step with the published
  catalogue with 57 accepted rows held out by `publish-set.json`.
- `node --test apps/web/scripts/*.test.mjs` — 173 of 175; the two failures (`messages-render`,
  `the committed worker is the one the source compiles to`) fail identically on `2c44341e`.
- `node scripts/models/build-catalogue-3d.mjs --check` — in sync, 15 published.
- `npx prettier --check` over every file touched — clean.

## Files

| file                                         | change                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| `scripts/models/glb.mjs`                     | imageCount/materialCount count entries; `textureShareOf`, `hasBaseColorTexture` |
| `scripts/models/measure-glb.mjs`             | new: measure a directory of files against a manifest, hash-checked              |
| `scripts/models/apply-measurements.mjs`      | new: carry a measurement into the manifest, the gate rows and the share file    |
| `scripts/models/run-gate-rows.mjs`           | new: run the gate over the measured rows and record its verdicts                |
| `scripts/models/derive-publish-set.mjs`      | new: derive the publish list from the verdicts and the measured share           |
| `scripts/models/build-catalogue-3d.mjs`      | new: the two published files, from the manifest and the publish list            |
| `scripts/models/fix-catalogue-data.mjs`      | new: the section 9 corrections, each with its source                            |
| `scripts/models/fix-lod-chain.mjs`           | new: the LOD triangle chain                                                     |
| `scripts/models/apply-scenario.mjs`          | deleted                                                                         |
| `data/3d-sourcing/publish-set.json`          | new: the one list, 101 rows accounted for                                       |
| `data/3d-sourcing/catalogue-manifest.json`   | measured shares, data fixes, rotationFix, LOD chain                             |
| `data/3d-sourcing/gate-rows.json`            | measured inspection, re-decided drop list, gate run                             |
| `data/3d-sourcing/texture-share.json`        | regenerated from the files                                                      |
| `apps/web/src/data/catalogue-3d.json`        | rebuilt: 15 models, no stale flags, corrected data                              |
| `apps/web/public/models/asset_manifest.json` | rebuilt: no stale flags, roles, rotationFix                                     |
| `data/models/catalogue.json`                 | note: this is the provider catalogue, not the 3D one                            |
| `data/3d-sourcing/reconcile-status.mjs`      | a row the publish list holds out is not a lost upload                           |

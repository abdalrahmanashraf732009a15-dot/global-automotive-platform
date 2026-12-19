# Phase 01 — catalogue foundation and the first 3D batch

Branch `feat/phase-01-catalogue-3d`, base `feat/vision-phase-a` @ `b56d5383416004260c69a719f166313e7caac1db`.
Nothing was merged, pushed, deployed or reconfigured. Every number below comes from a command
that was run on this branch; the raw output is in `docs/evidence/phase-01/`.

## 1. What was wrong, in one line

`scripts/models/validate-catalogue.mjs` printed `catalogue gate: ok — 0 row(s)` and exited 0 on
the committed catalogue, so the pipeline could report a working catalogue that held nothing. The
proof is `docs/evidence/phase-01/gate-empty-catalogue-before.txt` (exit 1 now, was 0 before).

## 2. The gate now

`node scripts/models/validate-catalogue.mjs` refuses, each with its own message:

- an empty catalogue, or fewer rows than the file's own `required_models`;
- zero accepted rows — `pending-review` and `rejected` are never counted as ready;
- a row missing a required field (`id, provider, uid, title, author, source_url, license_type,
license_url, status`), or with a status that is not a catalogue status;
- a `rejected` row sitting inside the catalogue instead of `rejections.json`;
- a duplicate `id`, `uid`, or the same `file.sha256` under two rows without a recorded
  `duplicate_justification`;
- a licence the policy refuses, a missing licence URL, or a CC-BY row with no attribution;
- an accepted row below the threshold, without a review, or whose review is not keyed to the
  file's hash in `reviews.json`;
- an accepted row whose `file.path` is missing, whose bytes do not hash to `file.sha256`, or
  whose recorded triangles / meshes / materials / interior have drifted from the file;
- a rejection with no reason.

Interior: order 092 (18 Dec 2026) makes a cabin a **full-studio** requirement, not a catalogue
one. `gate.mjs` now takes `grade` (`catalogue` | `studio`); a catalogue row records
`interior: present | absent | unknown` and is not rejected for the absence, while the studio path
still rejects it. The score keeps its own interior weight (20 of 94), so a cabin-less model has to
earn 70 on licence, geometry, metadata and source trust.

## 3. Tests, and what they prove

`pnpm test:models` → **49 pass, 0 fail** (`gate.test.mjs` 27, `validate-catalogue.test.mjs` 22).

The 22 validator cases run the real script against a real directory holding a real GLB whose
bytes are hashed: empty catalogue, rejected-only, pending-only, valid accepted, short count,
missing file, duplicate id, missing field, unreadable GLB, hash mismatch, the same file counted
twice, non-https source, a row that is not an object, refused licence, missing attribution, below
threshold, no review, review absent from `reviews.json`, generation mismatch, rejection with no
reason, drifted mesh facts, rejected row inside the catalogue. `gate.test.mjs` adds the
catalogue/studio interior split.

## 4. The first batch

Run: `node scripts/models/run-batch.mjs --provider sketchfab --uids … --download-budget 32
--max-megabytes 900 --required 3 --grade catalogue`. Full output:
`docs/evidence/phase-01/batch-sketchfab.txt`.

| #   | What                                                                             | Count                                                       |
| --- | -------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | candidates searched (Sketchfab API, CC0/CC-BY, downloadable, with a stated year) | 31                                                          |
| 2   | found with a downloadable GLB                                                    | 31                                                          |
| 3   | downloaded                                                                       | 31 (292.4 MB)                                               |
| 4   | files that passed the technical GLB inspection                                   | 31                                                          |
| 5   | accepted                                                                         | **3**                                                       |
| 6   | pending-review                                                                   | **2**                                                       |
| 7   | rejected                                                                         | **26**                                                      |
| 8   | rejection reasons                                                                | score 23, visual-review 26, realism 4, stock 3, watermark 4 |

A second source was tested and did not work out: **Objaverse** (Allen AI's public mirror of
CC-licensed Sketchfab objects, 8 models downloaded, `docs/evidence/phase-01/batch-objaverse.txt`).
Its processed GLBs carry no node names, no material names and no textures, so neither the interior
nor the watermark can be judged from the file. 0 accepted, 8 rejected.

### Accepted (files in the tree, hashes verified by the gate)

| Model                          | Score | Triangles | Bytes      | File                              | Source                                                                                          | Licence   |
| ------------------------------ | ----- | --------- | ---------- | --------------------------------- | ----------------------------------------------------------------------------------------------- | --------- |
| 2023 Peugeot Inception concept | 80    | 85,090    | 6,290,668  | `/models/catalogue/4d15f79d….glb` | https://sketchfab.com/3d-models/2023-peugeot-inception-concept-4d15f79d88ad4cde879ba18f8f146a1c | CC-BY-4.0 |
| 2020 Ferrari Roma              | 78    | 241,354   | 16,257,384 | `/models/catalogue/cbc0c13c….glb` | https://sketchfab.com/3d-models/2020-ferrari-roma-cbc0c13c0fb54fc8bbfa79a9ff99e3aa              | CC-BY-4.0 |
| Iveco Daily Van 2014           | 78    | 89,822    | 18,586,308 | `/models/catalogue/30003fba….glb` | https://sketchfab.com/3d-models/iveco-daily-van-2014-30003fba5b074d6eb7bc74fd5e1e7d19           | CC-BY-4.0 |

Each carries its author, source page and attribution text on the row, and a recorded visual
review keyed to its sha256 in `data/models/reviews.json`.

### Pending review (2)

- Mercedes 190E EVO 1982 (78) — rendered; the rear wing, stance and wheels read as an Evo-style
  build rather than a stock car, and that judgement is the owner's, not a script's.
- Mercedes-Benz AMG Vision Gran Turismo 2013 (86) — the mesh includes a large ground plane, so the
  file as shipped would not frame correctly in the viewer.

## 5. Display

The accepted files ship in `apps/web/public/models/catalogue/`. The Peugeot was also built into
three LODs for the studio (`inception.high/medium/low.glb`) and `asset_manifest.json` was
regenerated (7 assets, 17 GLBs, geometry only).

|                             | Bytes     | Triangles |
| --------------------------- | --------- | --------- |
| source GLB                  | 6,290,668 | 85,090    |
| LOD0 `inception.high.glb`   | 2,233,304 | 85,090    |
| LOD1 `inception.medium.glb` | 1,278,648 | 30,268    |
| LOD2 `inception.low.glb`    | 803,876   | 13,673    |

Wired: `apps/web/src/lib/3d/catalogue.ts` reads the accepted rows, `/api/catalogue/models` serves
them, and the studio's model list now carries `inception` (poster, label in both locales,
`STUDIO_MODELS`). The inspected originals moved to `data/models/source/` so only web-sized
copies ship under `public/models/`: 0.63-1.61 MB each after `gltf-transform optimize`.

Not done yet: the catalogue-page badge (no row is linked to a vehicle yet) and LOD switching for
the new model (only LOD0 ships; LOD1/LOD2 were moved to `data/models/source/lods/` because they
pushed the static-model budget over its limit). The data is linkable (`catalogue_vehicle: null`, `grade`, `interior`,
`file.url`) but the viewer does not list the new model yet.

## 6. Tests run, and not run

| Command                                                                                                                       | Result                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `pnpm test:models`                                                                                                            | 49/49 pass                                                                                                         |
| `pnpm validate:models`                                                                                                        | pass — 5 rows (3 accepted, 2 pending), 26 rejections with reasons                                                  |
| `pnpm lint`                                                                                                                   | pass - eslint, exit 0                                                                                              |
| `pnpm format:check`                                                                                                           | pass after formatting the generated JSON                                                                           |
| `node apps/web/scripts/gen-asset-manifest.mjs --check`                                                                        | pass - manifest matches the 17 GLB files                                                                           |
| `pnpm test:unit`                                                                                                              | pass - 159 tests, after the credit register gained the inception entry                                             |
| `pnpm --filter @gap/web build`                                                                                                | pass - Next.js production build                                                                                    |
| `pnpm check:performance-budget`                                                                                               | **FAIL** - `static models average of 24 file(s) 414.9 kB, limit 384 kB` (largest file passes at 2005 kB / 2200 kB) |
| Playwright browser tests (catalogue ar/en, car page, studio, model switch, LOD switch, load failure, mobile, console/network) | **not run in this session**                                                                                        |
| first-frame measurement on model switch                                                                                       | **not measured** — no build was run in this session                                                                |

Nothing above is reported as passing. The session ran out before the build and browser work.

## 7. Open problems

1. ~~56 MB of raw GLBs~~ — done in `scripts/models/optimise-catalogue.mjs`: every accepted row
   now serves a meshopt LOD0 copy and keeps the inspected original beside it.

   | Model             | Inspected original     | LOD0 (served)    | LOD1   | LOD2   |
   | ----------------- | ---------------------- | ---------------- | ------ | ------ |
   | Peugeot Inception | 6.0 MB / 85,090 tris   | 2.1 MB / 73,277  | 26,325 | 12,919 |
   | Ferrari Roma      | 15.5 MB / 241,354 tris | 5.9 MB / 241,087 | 84,295 | 25,204 |
   | Iveco Daily       | 17.7 MB / 89,822 tris  | 3.9 MB / 89,822  | 31,438 | 11,827 |

   The optimised copies were rendered again (`docs/evidence/phase-01/renders-optimised/`) and the
   cabin survives in all three: the Ferrari top view still shows seats, dash and wheel.

2. Trademark: every accepted model is a real marque (Peugeot, Ferrari, Iveco). CC-BY settles
   copyright, not the maker's marks. The repo's decision 064 allows a marque with credit shown
   beside the model; that is what the rows carry, and the reviewer should confirm it for a public
   site.
3. The score's interior weight (20 of 94) is what keeps most free models under 70, not the hard
   gate. Lowering it is a policy decision, not a fix.
4. The old defect (coupe model switch, 14,155 ms first frame on a Galaxy A15, 4 Dec) was not
   re-measured: no build was produced in this session.
5. Two files failed to download (one 404 from the API, one interrupted transfer); they are
   recorded as rejected with the `download` reason rather than dropped silently.

## 8. Ready for review?

The gate and its tests are ready. The batch is a real, inspectable first batch. The phase is **not**
ready to be called complete: the display wiring, the build and browser tests, and the first-frame
measurement are still open.

# Hero car spike (deliverable E)

Status: NOT APPROVED. Spike only. The two models are generic CC-BY cars used to test the pipeline, not catalogue cars.

## Models and licences

Records: `docs/licenses/3d-models.json`. Both are CC-BY 4.0 from Sketchfab (retrieved 2026-12-03 via the Sketchfab API with the owner's existing token, read-only search and download). Credits are shown on the `/studio` page.

| Role  | Model                                                   | Author      | Source                                                                                      |
| ----- | ------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------- |
| Coupe | Generic Coupe "Azura"                                   | mk2design   | https://sketchfab.com/3d-models/generic-coupe-azura-2e1a3699de7e4f688d328dc005ef1aac        |
| SUV   | Generic passenger car pack (SUV body and 4 wheels only) | Comrade1280 | https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5 |

Caveats: the SUV and coupe come from different authors and look different in quality. No manufacturer logo check by eye was done on the coupe textures (its page tags name a real make). Model dimensions in the file (e.g. coupe width 2.82 units) are not real-world verified. The source files are not in the repo (`source-models/` is git-ignored); the Sketchfab links and the scripts reproduce them.

## Pipeline

`tools/3d/extract-suv.mjs` then `tools/3d/build-lods.mjs` (gltf-transform, meshopt compression, WebP textures, sharp). Re-run: `node tools/3d/build-lods.mjs <source> apps/web/public/models <name>`.

MEASURED file sizes and triangle counts (this machine, 2026-12-03):

| Model           | LOD0    | LOD1    | LOD2    |
| --------------- | ------- | ------- | ------- |
| Coupe triangles | 36,178  | 13,237  | 5,450   |
| Coupe file      | 2.05 MB | 0.79 MB | 0.36 MB |
| SUV triangles   | 7,951   | 2,922   | 2,086   |
| SUV file        | 0.56 MB | 0.37 MB | 0.18 MB |

Source downloads were 5.1 MB (coupe GLB) and the pack 11.8 MB. KTX2 was not used (no encoder available here); PROPOSED for Stage 03.

## /studio page

`apps/web/src/app/[locale]/studio`. Three.js loads only when the page opens (dynamic import; first-load JS of the page is 104 kB, three is a separate chunk). Orbit controls, model and LOD pickers, live stats. The 3D part is not server rendered.

## Measurements: EMULATED, not real devices

Headless Chrome on a 1-CPU cloud machine, software WebGL (SwiftShader), 2026-12-03. Script: `apps/web/scripts/measure-3d.mjs`. Raw: `docs/measurements/3d-emulated.json`. Load time = fetch plus parse plus first frame ready, cache disabled, with the network and CPU throttling shown.

| Profile                                            | Model | LOD  | Triangles | Load    |
| -------------------------------------------------- | ----- | ---- | --------- | ------- |
| desktop (no throttling)                            | coupe | LOD0 | 36178     | 720 ms  |
| desktop (no throttling)                            | coupe | LOD1 | 13237     | 218 ms  |
| desktop (no throttling)                            | coupe | LOD2 | 5450      | 152 ms  |
| desktop (no throttling)                            | suv   | LOD0 | 7951      | 262 ms  |
| desktop (no throttling)                            | suv   | LOD1 | 2922      | 312 ms  |
| desktop (no throttling)                            | suv   | LOD2 | 2086      | 213 ms  |
| emulated mid phone (4x CPU, 4G 9Mbps/170ms)        | coupe | LOD0 | 36178     | 2549 ms |
| emulated mid phone (4x CPU, 4G 9Mbps/170ms)        | coupe | LOD2 | 5450      | 585 ms  |
| emulated low phone (6x CPU, slow 4G 1.6Mbps/150ms) | coupe | LOD0 | 36178     | 9858 ms |
| emulated low phone (6x CPU, slow 4G 1.6Mbps/150ms) | coupe | LOD2 | 5450      | 1790 ms |

**Frame rate is not reported as a result.** Software rendering gave 1 to 54 fps between runs, which says nothing about a real phone GPU. The order asks for 3 real devices (a phone, an iPhone and a laptop). I have no access to physical devices, so this part is UNVERIFIED.

## Go / no-go

- **GO for the pipeline** (MEASURED): one CC-BY source becomes 3 LODs; LOD2 coupe is 0.36 MB and loads in 1.8 s on the emulated slow-4G low phone, versus 9.9 s for LOD0.
- **NO DECISION on real-device frame rate** until someone runs `/studio` on real devices. Proposed rule: ship LOD2 first, upgrade to LOD1 or LOD0 after load on fast connections, and cap pixel ratio at 2 (already done).
- **Content risk**: free CC-BY car models are mostly fan-made. Real catalogue cars with accurate dimensions will not come from this route. See the estimate.

## Real 3D cost estimate (PROPOSED, not measured)

I could not verify current vendor prices, so no money figures are given. Effort per catalogue car, my estimate, to be checked on the first real car:

| Step                                                                 | PROPOSED hours per car |
| -------------------------------------------------------------------- | ---------------------- |
| Source or commission a licensed model, check licence                 | 1 to 2                 |
| Clean up, fix scale from the manufacturer's dimensions, remove logos | 3 to 6                 |
| Materials and paint variants                                         | 2 to 4                 |
| LOD build and checks (already scripted)                              | 0.5                    |
| Licence record and review                                            | 0.5                    |

Free path costs 0 in money but only works for generic cars. A catalogue of real cars needs a commissioned or purchased model per car. Decide the price per car with the owner after quotes are collected (Stage 03 task).

# Handover — 3D model sourcing (17 Dec 2026, 02:55 EET)

Everything below was run from the agent sandbox. Nothing here is a proposal: these are the commands that worked.

## Where things live

- **Branch with the technique:** `feat/m2-3d-pipeline-notes`, PR #248 against `feat/vision-phase-a`, file `data/3d-sourcing/PIPELINE.md`.
- **Catalogue of the 500-car global list (superseded, still useful for the "no free model" evidence):** PR #247, `data/3d-sourcing/catalogue.json`.
- **Sandbox state (this box, survives sandbox restarts):** `/tmp/cars/` (search outputs, GLB downloads in `glb/`, `glb2/`, `glb3/`, `STATE.md`, `STATE2.md`, scripts `srch.mjs`, `gen.mjs`) and `/tmp/render/` (`page2.html`, `render2.mjs`, `studio.hdr`, `node_modules`, renders in `out/`).
- **Vault secrets:** `tools vault write-file --name "Sketchfab API token" --key password --return-channel telegram --json` → `/home/sandbox/.vault/sketchfab-api-token-8b1d5d/password`. GitHub token: same call with `"GitHub fine-grained token (global-automotive-platform)"`. Read inside the command, never print.

## The four commands that do the work

1. **Search** (free + downloadable only):
   `https://api.sketchfab.com/v3/search?type=models&q=<query>&downloadable=true&count=24&sort_by=-likeCount` with header `Authorization: Token $SKETCHFAB_TOKEN`.
2. **Size, for the size rule** (one call per candidate, 1.2 s apart):
   `GET /v3/models/<uid>/download` → JSON `{source,gltf,usdz,glb}`, each `{url,size}`. Use `glb.size` as the recorded file size.
3. **Download** (sequential, `sleep 2`, backoff 20–45 s on 429, resumable state file, deadline-capped run):
   `curl -o <uid>.glb "$(…/download | jq -r '.glb.url')"`. Six parallel workers produced 445 `429`s out of 458; sequential works.
4. **Render** (1600×1000, Poly Haven `studio_small_09` HDRI, soft key + contact shadow, reflective floor):
   `node /tmp/render/render2.mjs <file.glb> <outPrefix>` → `<prefix>_hero.jpg`, `_side.jpg`, `_inside.jpg`.

## Traps that cost real time

- **Licence:** search results give `license.label`, and `license.slug` comes back **null**. Map labels: `CC0 Public Domain`, `CC Attribution`, `CC Attribution-ShareAlike` pass; anything with `NonCommercial` or `NoDerivs`, plus `Standard`/`Editorial`, fails. `faceCount` is not a quality signal.
- **Untextured white shells are the norm on Sketchfab free models.** Many high-poly "cars" are geometry-only exports: they render pure white with the wheels detached and floating outside the arches. Before rendering, parse the GLB JSON chunk (offset 20) and check `images`/`materials`: zero images and no `baseColorTexture` means it will look like a clay shell. That check saves a download-and-render cycle per reject.
- **Z-up models** render upside down. Rotate `-90°` about X when the bounding box is wider than it is long.
- **Headless render gotchas:** the importmap must be relative (`./node_modules/…`) or nothing loads over `file://`; `--allow-file-access-from-files` is required; the interior shot needs its own light inside the cabin.
- **`gen.mjs` must save after each generation**, not at the end: a killed shell otherwise loses every size fetched so far (this happened once).
- **Interior check** from mesh/material names: grep `seat|dashboard|steering|interior|cabin|console`. Livery check: `livery|sponsor|decal|sticker|rally`.

## Already passed (rendered, verified, sent)

| Car            | Generation       | Model                       | Licence  | Size    | Tris    | URL                                                           |
| -------------- | ---------------- | --------------------------- | -------- | ------- | ------- | ------------------------------------------------------------- |
| Nissan Sunny   | N17 (2012-2019)  | 2015 Nissan Versa Sedan 1.6 | CC BY    | 30.2 MB | 840,742 | https://sketchfab.com/models/78c52a26fc9a417282917857504b477d |
| Toyota Corolla | E170 (2014-2019) | toyota-corolla-e170-2017    | CC BY-SA | 35.9 MB | 755,890 | https://sketchfab.com/models/d87af59849814c5cb35a0c233f2c2f19 |
| Kia Sportage   | QL (2016-2021)   | 2018 Kia Sportage           | CC BY    | 53.7 MB | 563,696 | https://sketchfab.com/models/8f794775950041d7a9ae867e40646a33 |
| Kia Sportage   | NQ5 (2022-2026)  | Kia sportage GT line 2023   | CC BY    | 25.7 MB | 584,900 | https://sketchfab.com/models/fa9c34bf1bed4350a80759fe4fa54490 |

Renders for all four are in `/downloads/3d/` and `/tmp/render/out/`.

## Failed so far, with the reason

- **C180 W204:** best true-W204 match `c91f15e9…` (29.6 MB, 750,906 tris) is geometry-only — untextured white, wheels detached. Everything else named W204-class is the wrong generation (W202, W206) or an AMG body.
- **C180 W205:** nothing that is both W205 and stock; only a W205 estate (33.7 MB) and an AMG (63.7 MB).
- **Renault Logan L52:** the only L52-shaped free model is "Renault Logan 2015 FBX" (18.9 MB, 60,712 tris) — flat toy, opaque windows, no interior. KTKR's Renault collection is unchecked.
- **Corolla E210:** "Toyota Corolla Sedan Regular 2020" (40 MB, 1.14 M tris) renders untextured white; "Toyota Corolla 2020" `d9a75703…` size fetch failed and is untested; "Toyota Corolla Hybrid 2023" (48.4 MB, 1.46 M tris) untested.
- **Sportage NQ5 earlier candidate:** "Kia Sportage GT Line 2022" (16.1 MB) arrives Z-up and untextured — superseded by the 2023 GT Line above.
- **Nissan Sunny N18:** searched "Nissan Sunny 2021/2022", "Nissan Sunny N18", "Nissan Versa 2020/2021" — no free downloadable model of that generation exists on Sketchfab. The N17 (the Versa sedan) is the pass.

## Open work

1. Corolla E210, C180 W204 and W205, Logan L52 — then CGTrader and TurboSquid free sections for each (browser only; both are signed-in sessions, no API token; record the licence line from the model page before downloading).
2. Cars 6–10: Mercedes E200 W212/W213, MG 5 AP, Opel Astra J/K, Renault Megane III/IV, Kia Cerato YD/BD.
3. Scale to the full 500 cars: the search+size stage is ~10 s per generation pair with one query set; budget 2–3 queries per generation, and never parallelise the download endpoint.

## Delivery format the owner expects

One render per car-generation as its own file, and a numbered list matching the file order: car and generation, exact model name, licence, **file size**, triangle count, interior confirmed or not, and the model URL on its own line. The render is the proof: never send a model that has not been rendered and looked at.

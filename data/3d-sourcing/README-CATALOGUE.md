# 3D catalogue — how to read this folder

Everything here is produced by the sourcing pipeline in `tools/` and is meant to be read by the studio.

## The files

| file                              | what it is                                                                                                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalogue-manifest.json`         | The deliverable. One entry per accepted model: car, make, tier, generation, years, licence, attribution, source URL, sha256, render paths, and three LOD files with their own sha256, triangle counts, mesh node roles, bounds and anchors. |
| `renders/<id>_hero.jpg`           | The studio render of the actual downloaded GLB (1600x1000, Poly Haven studio HDRI, contact shadow, reflective floor). This is the image the grid shows.                                                                                     |
| `renders/<id>_inside.jpg`         | The cabin shot through the glass, the proof for the interior rule.                                                                                                                                                                          |
| `not-found.json` / `not-found.md` | Every car or generation that produced no compliant model, with the reason and the model pages reviewed.                                                                                                                                     |
| `stats.json`                      | Counts: cars, slots, candidates screened, pass rate, seconds per model.                                                                                                                                                                     |
| `report.json`                     | Accepted and rejected per marque, rejection reasons, licence table.                                                                                                                                                                         |
| `throttle-observations.md`        | What the Sketchfab download endpoint does under load, with the evidence.                                                                                                                                                                    |
| `state.json`                      | The resumable state: every car, every generation slot, every candidate, every rejection.                                                                                                                                                    |
| `cars.json`                       | The target list: 500 cars plus the pre-2010 enthusiast tier, with the Egypt demand rank where one exists.                                                                                                                                   |
| `tools/`                          | The pipeline: `pipeline.mjs` (search, download, verify, render), `lods.mjs`, `fixscale.mjs`, `manifest.mjs`, `render/`.                                                                                                                     |

## The contract the studio reads

- `baseUrl` plus per-LOD `url`: every file resolves to an absolute URL; `file` alone resolves under `baseUrl`.
- Per-LOD `nodes` (name + role), `bounds` (min/max/size in metres) and `anchors` come from the studio's own
  `apps/web/scripts/gen-asset-manifest.mjs`, run over these files, so there is one contract and not a second one.
- Models are 4.5 m long on their longest side, base at y=0, length along +Z, in metres.
- Every file carries `sha256`, so a mismatch is detectable after hosting.

## The rules each model passed

1. Stock: no livery, body kit, aftermarket wheels or sponsor marks (name and mesh-name gates, then the render).
2. Realistic: judged from a render of the downloaded GLB, not from metadata, with a floor of 80,000 triangles.
3. Interior present: seats, dashboard and steering wheel visible through the glass.
4. Free: CC0, CC BY, or CC BY-SA only when nothing better passed (recorded as share-alike per model), attribution recorded.

Selection inside those rules: the largest file wins, stepping down to the next largest when a candidate fails a rule.

## Weight caps (order 064)

Raw file at most 60 MB; every shipped GLB at most 8 MB after compression. A model that cannot be brought under
8 MB at the lowest quality setting is rejected for weight, and the reason is recorded in `not-found.json`.

## Regenerating

```
node pipeline.mjs --stage A --deadline 90   # search cars, build generation slots
node pipeline.mjs --stage B --deadline 90   # download, verify, render, accept or step down
node lods.mjs --deadline 90                 # three LODs per accepted model, in metres, +Z forward
node stage/scripts/gen-asset-manifest.mjs   # studio geometry over models/ copied into stage/public/models
node fixscale.mjs                           # correct any LOD whose longest side is not 4.5 m
node manifest.mjs && node report.mjs && node notfound.mjs && node stats.mjs
node validate-manifest.mjs                  # order-064 and studio-contract check
```

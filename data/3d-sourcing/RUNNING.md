# 3D catalogue — run notes (live)

Working dir: `/home/sandbox/work/3d` (workspace box). Repo clone: `/home/sandbox/repo`, branch
`feat/m2-3d-catalogue-1000`, pushed with `./push.sh "msg"`.

## Loop

    cd /home/sandbox/work/3d && ./cycle.sh        # ~95s: stage A (search cars) then stage B (download/render models)

- `state.json` is written after every model (atomic rename). `cars.json` is the target list (500 main + 35 enthusiast).
- Stage A: 3 Sketchfab queries per car, licence + name gate, GLB sizes for the top 10 by face count,
  then one or two generation buckets (split at the largest year gap >= 3 with >= 2 candidates on each side).
- Stage B: candidates sorted by (not a performance variant, then size desc), so the largest file wins among
  the cars that are the model people actually drive. Download, GLB JSON check (textures, livery names),
  render (1600x1000 studio hero + interior view), pixel gates, accept or step down.

## Rules encoded

- Licences: CC0, CC Attribution, CC Attribution-ShareAlike only.
- Geometry-only exports (0 textures) are rejected before any render.
- Performance variants (AMG, GR, M, Type R, Nismo, TRD, Z71, Trail Boss, Raptor, STI...) sort last.
- Model years 2010-2027 for the main tier; undated models stay eligible.
- Enthusiast tier (pre-2010) is single-generation, ordered by scene strength.

## Known issues / next

- A cycle sometimes overruns its 92s budget (a render that starts late runs to its own timeout). State is
  always saved, so nothing is lost; the next cycle resumes. Do not chase this before throughput matters.
- Not built yet: LOD builder (gltf-transform), manifest builder (id, licence, attribution, tier, render,
  baseUrl/URL, sha256), HF Hub upload, studio wiring.
- Hosting decision: Hugging Face public dataset repo; manifest supports a configured baseUrl or absolute URL
  plus sha256 per file. Full meshes stay local. Needs a HF write token (requested from the owner).

## LODs and manifest

    node lods.mjs --deadline 80        # builds <id>.high/.medium/.low.glb into models/ for accepted models
    node manifest.mjs                  # writes catalogue-manifest.json (licence, attribution, renders, sha256)

- LODs are meshopt-compressed, centred with the wheels on y=0, textures as WebP (2048/1024/512).
- Verified: toyota-camry--new.low.glb (17.7k tris, 1.0 MB) still renders as a correct Camry with interior.
- Hosting: Hugging Face public dataset repo; CATALOGUE_BASE_URL env var sets the manifest baseUrl.

## Order 064 constraints (applied)

- Licence order: CC0, then CC BY, then CC BY-SA only when nothing better passes; share-alike recorded per model.
- Caps: 60 MB raw per file, 8 MB per shipped GLB after compression; over-cap = weight rejection (reason recorded).
- Every accepted record: license_type, license_url, attribution, source_url, sha256 (of the source GLB), plus per-file sha256.
- report.mjs -> report.json: accepted/rejected per marque, rejection reasons, licence table.
- Hugging Face: upload.mjs pushes models/ + renders/ to a public dataset repo over git; needs the write token.
- Known limit: some meshes resist meshoptimizer simplification (e.g. the Sportage QL, the RAV4 new). Their LOD0 stays
  above 8 MB and they are weight-rejected, even though they passed the four rules. Recorded as weight rejections.

## Studio wiring (done)

- LODs are built in metres (longest side 4.5 m) and centred with the base at y=0, matching the studio's manifest contract.
- manifest.mjs runs the studio's own apps/web/scripts/gen-asset-manifest.mjs over the LOD files in stage/public/models/
  and merges that geometry (nodes, bounds, anchors, primitives) with the catalogue metadata, so there is one contract,
  not a second invented one. Per-LOD absolute url + sha256 are included, plus top-level baseUrl.
- Verify: toyota-rav4--old bounds min [-1.05,0,-2.25] max [1.05,1.85,2.25] size [2.1,1.85,4.5].

## LOD scaling (solved 04:54)

- Scale to metres and +Z forward by multiplying NODE translation/scale only, never the accessors:
  the studio's generator resolves world bounds through node matrices, and mutating accessor arrays
  leaves min/max stale (that is what produced 0.0 and 200 m bounds earlier).
- All 12 accepted models verified at 4.0-5.0 m on their longest side; toyota-corolla--single still
  needs the rotation pass (added 04:55) - rebuild it with the rest.

## Where the queue stands (05:28)

- Car list fully searched: 533 cars, 461 with model slots, 72 with nothing that passes the licence/texture/size screens.
- 548 model slots: 527 pending, 12 accepted with files+hashes+LODs+renders, 9 rejected with reasons.
- 2937 candidate assets queued behind the download throttle. Two-generation split triggered on ~87 cars only,
  because after the texture and size screens most pools hold 3-6 usable models spanning few years.
  Revisit generation coverage after the queue drains, with generation-code queries per car.
- Download endpoint: ladder at the 2-hour step. run.sh refuses to probe before state.throttle.nextProbeAt.

## Queue order and reporting (05:30)

- Egypt first: prioritise.mjs maps each car onto data/models/egypt-demand-500.json (236 ranked models, from
  branch feat/m2-egypt-demand-500). 113 of 533 cars match; they carry egyptRank and are processed first.
- notfound.mjs -> not-found.json / not-found.md: every car or generation with no compliant model, its reason,
  and the model pages reviewed.
- stats.mjs -> stats.json: cars, slots, candidates screened (including those screened out before download),
  pass rate, average seconds per model from the decision log.

## LOD scale correction (06:27)

- lods.mjs scales through node transforms; a few models measure stale matrices, so after the generator runs,
  `node fixscale.mjs` wraps any LOD whose longest side is not 4.5 m in one node carrying the correction.
- Order of a full rebuild: node lods.mjs -> copy models/*.glb into stage/public/models -> node stage/scripts/gen-asset-manifest.mjs
  -> node fixscale.mjs -> regenerate the generator manifest -> node manifest.mjs -> report/notfound/stats.

## Open item: duplicate generation within one car (next run)

6 cars now carry 2+ accepted slots. Two are legitimate (Chevrolet Silverado GMT900 vs T1; Skoda Octavia 2009 vs 2019). Four are the same generation twice and one of each pair must be reopened:

- toyota-fortuner--old (AN50/AN60 2013) vs toyota-fortuner--old-a (SW4 2015) - SW4 is the same body.
- porsche-cayenne--new (2022 Turbo GT) vs porsche-cayenne--gen3 (2022 Turbo GT) - same model, different uid.
- porsche-macan--single (Macan I facelift 2022 GTS) vs porsche-macan--single-a (2020 Macan) - same generation.
- mitsubishi-eclipse-cross--single (GK facelift) vs --single-a (2024 GLX) - same generation.
  Rule to apply: for one carId, keep the slot whose source states the more specific generation (chassis code in title/desc) and reopen the other with the reason "duplicate generation: same generation as <kept slot>".

## Next lever: candidate supply (run this before more drain cycles)

The drain has hit diminishing returns: with the generation gate live, most remaining candidates in the
pre-gate pools close as "no compliant model" (30 slots so far) and the accept rate fell to about one per
three cycles. The pool itself is now the bottleneck, not the download budget.

Expansion pass (owner-authorised after the current slots close):

1. Build an alias/code table for every car with no accepted model: chassis codes (AE92, AE101, W201, E30,
   B13, 8V, 4L, PO536...), alternate marque spellings (Mercedes/Mercedes-Benz, VW/Volkswagen,
   Chevy/Chevrolet), local Egyptian names (SW4, Elantra HD, Sunny N16/N17, Verna, Lancer EX).
2. For each closed or no_candidate car, add 2-3 queries built from that table plus the row's year, then
   re-open the car (status pending, candidates cleared) so stage A searches again.
3. Keep the same gates: any candidate whose own page does not state the model year or a generation code is
   rejected before a download call.

## Standing rule: render audit every batch

The name, generation and geometry gates cannot see a rally wing, a livery, green aftermarket wheels or a
mesh that renders as a box. Every batch of new accepts gets a contact sheet of the hero renders and a
visual pass before the manifest is pushed; anything that is not a stock car is rejected with the reason
in rejectLog and the slot reopened. Observed rate: roughly one in three new accepts fails this pass.

## Gates now live (all before a download call except the render audit)

name mismatch for numeric model names (Peugeot 2008 vs "2008 Peugeot 307"); modification/game-rip words
in the source text (tuned, widebody, livery, forza, gta...); generation gate (chassis code in the row must
appear on the source page, or the source year must sit inside the slot window, no slack for windows <= 3
years); long-wheelbase bodies; duplicate generation within one car (source years within 4 years of an
accepted slot); rigged/animated models; flat scene / non-car-shaped bounding box; component names.
After download: texture count, triangle floor, livery names in the mesh, render stats, 8 MB shipped cap.
After render: the contact-sheet audit.

## Gotchas (learned 2026-12-17)

- `fixscale.mjs` edits the LODs in `models/`, NOT the copies in `stage/public/models/`. Order that works:
  copy models -> gen-asset-manifest -> fixscale (once) -> copy models again -> gen-asset-manifest -> manifest -> validate.
  Running fixscale twice in a row double-scales the same model (7.91 m -> 1.46 m). If a model is already over-corrected,
  rebuild its LODs with `node lods.mjs --only <slot>` before scaling again.
- `visual-audit-once.mjs.bak` holds a hardcoded rejection list from the 11:36 render audit. It is a one-off; do not
  re-run it, it will re-reject slots that have since been re-sourced.
- `lods.mjs` weight-rejects a slot (over the 8 MB compressed cap at the lowest quality) by setting status `rejected`
  and pushing to `m.rejected`, without a rejectLog entry. Counts stay consistent; rejectLog is not the full picture.

## 2026-12-17 20:32 — Sketchfab API outage

- /v3/search and /v3/models/<uid> both return 504, including for a model already downloaded, so this is the
  service, not the models. Downloads and searches are impossible until it recovers.
- pipeline.mjs now treats 5xx/timeout download-info and download errors as transient: the candidate is kept
  (m.transientMiss, 4 strikes across cycles before it is called gone) and the slot is skipped for 15 minutes
  instead of the run ending. `node reopen-transient.mjs` reopens slots closed by an earlier 5xx.

## Open issue 2026-12-17 21:32 — slot year windows can sit in the wrong generation

- porsche-911--old had years "2019-2020" (the 992 era) so a 2019 992 passed the generation gate. Rejected by hand.
- The splitter cuts at the largest year gap between candidates; for rows whose two generations are both present in the
  same decade this can hand the newer generation to the older slot. Before the catalogue ships, re-check every
  two-slot row's `years` against the real generation, the same way the 48-model table was checked.
- porsche-911: the splitter put 2019-2020 in the `old` slot and 2023-2024 in `new`, i.e. both inside the 992 generation.
  Windows corrected by hand to old 2012-2018 (991) / new 2019-2025 (992). `porsche-911--new` still needs a stage-A
  re-search under the corrected window (`node pipeline.mjs --stage A --only porsche-911` after resetting the car status).

# Phase 8 — 3D asset and image rights audit (read-only)

Baseline: `main` = `8525b8b`. Read: `docs/licenses/3d-models.json`, `docs/licenses/images.json` (index only),
`docs/licenses/IMAGE-LOG.md`, `docs/licenses/fonts.json`, `tools/licenses/check-licenses.mjs`,
`apps/web/public/models/asset_manifest.json`, `apps/web/src/app/[locale]/studio/page.tsx`, `lib/asset-approval.ts`.
No file was downloaded, no licence page was fetched, and nothing here re-verifies an upstream licence: the audit is of
what the repo records and what the site shows.

## The gate, first, because it is the reason this audit is short

`pnpm check:licenses` runs in the `quality` CI job and fails if any asset file under `apps/web/public` or
`packages/ui` (`.glb .gltf .bin .hdr .exr .png .jpg .jpeg .webp .svg .gif .avif .woff .woff2 .ttf .otf .mp4 .webm`) is
not listed in a `docs/licenses/*.json` table. That is a real gate: an asset cannot ship without a record. It is also
why this phase found no unlicensed file rather than a pile of them.

## What the records actually say

| Asset                            | Licence                | Author                                            | Commercial | Recorded changes                                                                      | Logo check                                                                   |
| -------------------------------- | ---------------------- | ------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `coupe`                          | CC-BY-4.0              | mk2design (Sketchfab)                             | yes        | re-export to glTF, merged meshes, centred, LOD simplification, WebP textures, meshopt | VERIFIED 2026-12-03: every texture of the highest LOD exported and inspected |
| `suv`                            | CC-BY-4.0              | Comrade1280 (Sketchfab)                           | yes        | same pipeline                                                                         | same                                                                         |
| `wheel-aero`, `wheel-spoke`      | self-made              | project script `tools/3d/build-wheels.mjs`        | n/a        | n/a                                                                                   | n/a                                                                          |
| `test_sport_001`, `test_suv_001` | self-made              | project script `tools/3d/build-test-vehicles.mjs` | n/a        | n/a                                                                                   | n/a                                                                          |
| HDRI (2)                         | CC0-1.0                | Poly Haven                                        | yes        | —                                                                                     | —                                                                            |
| Fonts                            | OFL-1.1                | Inter / Barlow / Noto Kufi / IBM Plex Mono        | yes        | subset with `pyftsubset`, permitted by OFL                                            | —                                                                            |
| Images (hero, cards)             | owner's own production | the owner                                         | —          | converted to AVIF/WebP/JPEG, mirrored for Arabic                                      | brand marks UNKNOWN                                                          |

Three things in this table are better than the industry norm:

1. **`approvalStatus: "spike only, NOT approved for production use"`** on every 3D model, and the studio page derives
   its placeholder badge from that field through `isApprovedForProduction()`, not from a constant. The comment says
   why: "It is not a lock anyone can forget to remove." That is the correct design.
2. **`IMAGE-LOG.md` states the limit of its own evidence**: the hero is the owner's own work "per his statement in
   chat", and then, in the same paragraph, "It is his statement, not a proven licence: nothing here is independently
   verified, there is no legal review and no external document, and licence and commercial use stay UNKNOWN. Presence
   in the repo is not proof of rights." That sentence is exactly the standard the owner's rule demands.
3. **The logo check is a method, not a claim**: every texture of the highest-resolution LOD was exported and inspected,
   and the lower LODs are downscales of the same sheets, so inspecting the top one is sufficient. That reasoning is
   written down.

## Findings

### R1 — the credits show the attribution but not the modification (severity: medium, CC-BY-4.0 §3(a)(1)(B); **fixed in `7dfc683`, carried by `sprint/vision-docs-corrections` (PR #76)**)

CC-BY-4.0 requires that, when a work is modified, the credit indicate that it was. The record has a `changes` field
that says exactly that ("Re-exported to glTF binary; merged meshes; centered; mesh simplified for LOD1 and LOD2;
textures resized and converted to WebP; meshopt compression"). The rendered `attributionText` does not include it: the
studio credits print "This work is based on … by … licensed under CC-BY-4.0". "Based on" signals derivation, which is
arguably enough, but the licence asks for an indication of changes and the repo already knows what they were. `7dfc683` appends one sentence to `attributionText` for both CC-BY assets, worded from the record's own `changes` field.
That commit is on `sprint/vision-data-quality`; the commit on `sprint/vision-docs-corrections` (PR #76) that re-applies
the same text is `3b258a9`. A branch that takes `docs/` from `main` has neither, so check the file, not the PR title.

### R2 — the upstream licence text is not stored, while the font licences are (severity: medium, provability)

`docs/licenses/` holds the OFL text for every font, so a font's terms can be read offline and years later. For the two
CC-BY models there is a `licenseUrl` and a `retrievedAt` date and a sentence saying the licence came from the
`license.txt` inside the download and the Sketchfab API field — but no copy of that file. If Sketchfab's page changes,
or the model is taken down, the record cannot prove what the terms were on 2026-12-03. Store the `license.txt` per
model the way the OFL files are stored; it is a few kilobytes and it converts "we checked" into "here it is".

### R3 — the attribution text has nested unescaped quotes (severity: low, cosmetic, but it is what a visitor reads)

`"This work is based on \"Generic Coupe \"Azura\"\" …"` renders as `This work is based on "Generic Coupe "Azura""`.
A visitor reading the credits sees broken quoting on a licence notice, which is the one place where looking sloppy is
expensive. Use the model title once, or single quotes inside.

### R4 — "no brand marks" is verified for textures, not for geometry (severity: low, and it is a real limitation of the method)

The logo check inspected textures. A brand mark can also live in geometry (an embossed badge mesh) or in a node name
that a texture never shows. The record also says mesh, material and node names were inspected and "all gene[ric]",
which covers naming but not a mesh-shaped logo. Given the owner's Dec 5 instruction not to expose Audi/BMW/Mercedes
material publicly, the standard to hold here is: a rendered screenshot of each LOD0 asset at two angles, kept in
`docs/evidence/`, for the two Sketchfab models. That is the same standard the repo already applies to Lighthouse and
axe evidence.

### R5 — the images' rights basis is the owner's statement, and that is correctly recorded as UNKNOWN (severity: none,

finding recorded for the record)

`images.json` / `IMAGE-LOG.md` say the hero and card pictures are the owner's own production, confirmed in chat, with
commercial use and brand-mark review both UNKNOWN. Nothing to fix: this is the honest state, and it is the one item on
this page that only the owner can close, by saying what he wants to do about the brand marks in his own images.

## What this phase could not do

- Verify any upstream licence against Sketchfab or Poly Haven. That needs the network and, for Sketchfab, an account;
  the records cite what was read on 2026-12-03 and this audit did not re-read it.
- Look at a rendered model. There is no GPU here, so R4's screenshot recommendation is a recommendation, not a check.
- Audit `docs/licenses/images.json` entry by entry; the index and the log were read, the per-file table was not.

# Image licensing — what an image needs before it can ship

An image on VISION is either backed by a licence record that a person verified, or it is not
shown. There is no third state, and there is no "probably fine".

## 1. The gate

`pnpm check:licenses` (`tools/licenses/check-licenses.mjs`) runs in the `quality` CI job and fails
the build when any asset file under `apps/web/public` or `packages/ui` — `.glb .gltf .bin .hdr .exr
.png .jpg .jpeg .webp .svg .gif .avif .woff .woff2 .ttf .otf .mp4 .webm` — is not listed in one of
the tables under `docs/licenses/` (`images.json`, `3d-models.json`, `fonts.json`). It also fails in
the other direction: a path listed in a table but missing on disk is an error.

That gate is why this document can talk about a policy instead of a clean-up: an image cannot reach
the public directory without a record, and the record is reviewed in the same pull request as the
file.

## 2. Sources — allowed and refused

| Source                                                                      | Verdict                        | Conditions                                                                                                                                                                                |
| --------------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The owner's own production                                                  | allowed                        | his statement is recorded with its date and quoted in the record; the record says plainly that a statement is not a proven licence and commercial use stays UNKNOWN until he closes it    |
| A render generated for this project                                         | allowed                        | only for original, fictional cars, and only with the illustrative label on every page that shows it; never presented as a photograph or as a real model                                   |
| An explicit licence on a file (CC0, CC-BY, or a written commercial licence) | allowed                        | the licence, the author, the source URL and the retrieval date are recorded per file; CC-BY needs attribution rendered and the modification noted                                         |
| A press kit with a written licence per image                                | allowed                        | the written terms are recorded like any other licence, per image, not per site                                                                                                            |
| Public-domain data and maps (Natural Earth, U.S. Government works)          | allowed                        | recorded with the retrieval date, as `map-world-ne-110m` is                                                                                                                               |
| **Google Images**                                                           | **refused**                    | no licence, no author, no terms; a search result is not a source                                                                                                                          |
| **Pinterest**                                                               | **refused**                    | same, and the pin is usually a re-upload of someone else's work                                                                                                                           |
| Anything without a licence                                                  | **refused**                    | an unclear licence is a refusal, not a low-confidence acceptance                                                                                                                          |
| CC BY-SA photographs in the published version                               | **refused**                    | share-alike would spread to the platform; such records were removed from the preview and the originals kept outside the public path                                                       |
| AI-generated images of a real brand's model                                 | **refused**                    | a generated picture that resembles a real car may not stand in for it, even labelled illustrative; real-brand cards without a licensed, rights-reviewed photo get the neutral placeholder |
| Logos and trademarks                                                        | **refused without permission** | no marque mark is used on a card, a page or a render unless the permission is recorded                                                                                                    |

`scripts/ingestion/README.md` states the same rule for the ingestion side: _Google Images, Pinterest
and anything without a licence are out of scope._ No image is copied into the database by the
pipeline at all, because an image needs an `asset_licenses` row that a person verified.

## 3. The fields every image record must carry

The order lists five required fields per image. The schema stores them in two places — the licence
record and the asset row that points at it — and one of the five has no home on the licence table.
This is the real mapping, column by column:

| Required field | Where it lives                                                                                                                                                       | Type and rule                                                                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source_url`   | `asset_licenses.source_url` (also `sourceUrl` in `docs/licenses/*.json`)                                                                                             | `varchar(500)`, **NOT NULL** — a licence with no URL cannot be checked                                                                                                       |
| `license_type` | `asset_licenses.license_type`                                                                                                                                        | `varchar(60)`, **NOT NULL** — the licence's own name, e.g. `CC-BY-4.0`, `public-domain-us-government`                                                                        |
| `attribution`  | `asset_licenses.attribution_required` + `attribution_text`                                                                                                           | `attribution_text` is required whenever `attribution_required` is true (`ck_license_attribution_text`); the rendered credit is the text the page shows                       |
| `retrieved_at` | **not on `asset_licenses`** — `data_sources.retrieved_at` (`date`), and `retrievedAt` in the JSON tables                                                             | the date the licence and the file were read. The licence table has no such column, so a licence recorded outside a `data_sources` row keeps its date only in the JSON record |
| `license_id`   | the FK on the asset row: `vehicle_images.license_id`, `media_assets.license_id`, `product_images.license_id`, `assets_3d.license_id`, `vehicle_3d_models.license_id` | `uuid`, nullable — and a **published** row is refused unless it resolves to an approved licence (see §5)                                                                     |

Two more fields are mandatory in practice even though the order does not list them:

- `commercial_use_allowed` — `boolean NOT NULL`. Every licence record has to say yes or no; there is
  no default and no "unknown" value. Unknown rights are stored as `NULL` on the optional columns,
  never guessed.
- `evidence_media_asset_id` — the stored copy of the licence page or the permission. It is part of
  what makes a licence _approved_, below.

The JSON tables under `docs/licenses/` carry the same fields plus what a reviewer needs to see:
`author`, `changes`, `logoCheck`, `approvalStatus`, `files`, and for generated images the `prompt`.
`approvalStatus` is not decoration: the studio page derives its placeholder badge from
`isApprovedForProduction()`, so a model or an image marked "spike only, NOT approved" cannot be
presented as production content by forgetting to flip a constant.

## 4. What "approved" means for a licence

`license_is_approved(lid)` returns true only when **all** of these hold on the `asset_licenses` row:

```
verification_status = 'verified'
commercial_use_allowed IS TRUE
verified_by IS NOT NULL
verified_at IS NOT NULL
evidence_media_asset_id IS NOT NULL
```

So a licence row with the right `license_type` and a plausible `source_url` is still not approved
until a person has verified it, attached the evidence and recorded who and when. This is the same
verification flow as the catalogue: see [verification-flow.md](verification-flow.md).

## 5. What blocks an image in the database

| Trigger                                                                                                                             | Rule                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trg_media_license_guard`, `trg_vimg_license_guard`, `trg_pimg_license_guard`, `trg_asset3d_license_guard`, `trg_v3d_license_guard` | a row with `status = 'published'` is refused unless `license_is_approved(license_id)`                                                                                                                                             |
| `trg_license_revocation_guard`                                                                                                      | an approved licence cannot lose approval while published content still uses it; unpublish the content first                                                                                                                       |
| `trg_vcfg_level_guard`                                                                                                              | `content_level >= 2` needs at least one published `vehicle_images` row with an approved licence for the trim or its production year; `content_level >= 3` also needs a published `vehicle_3d_models` row with an approved licence |

The practical consequence: deleting or downgrading a licence is not a quiet edit. It is refused
while anything published depends on it, which is the correct order of operations for a rights
problem.

## 6. Where the records live

- `docs/licenses/images.json` — the machine-readable record for every image under
  `apps/web/public/images` and `apps/web/public/cars`, one entry per asset, with the fields above.
- `docs/licenses/IMAGE-LOG.md` — the human log: the file, its size, where it is used, its rights
  status. It also records what was deleted and why, so a removal is auditable.
- `docs/licenses/3d-models.json` and `docs/licenses/fonts.json` — the same shape for models and
  fonts, with the OFL text stored for every font.
- The database: `asset_licenses` rows for licences that back database content, and `license_id` on
  the asset rows that use them.

## 7. Current state, honestly

- The 54 catalogue images in `apps/web/public/cars` are **generated illustrations** supplied with a
  catalogue pass, recorded as such (`cars-pass-images`, `kind: generated-image`) with the note that
  the page must not present them as photographs. A car with no file gets the neutral placeholder
  tile; `car-photos.ts` returns `null` rather than inventing a picture.
- The home hero is an owner-supplied render, recorded with the date, the file names and the
  modifications, with `logoCheck` stated per version.
- The earlier hero photograph and the rejected generated candidates are recorded as
  superseded/rejected, not deleted from the record, so the decision cannot be repeated by accident.
- Brand marks in the owner's own images are recorded as **UNKNOWN, not reviewed**. That is the one
  open item only he can close: either he confirms the marks are his to show, or the images need
  re-cropping.

## 8. Gaps this document records rather than hides

1. **`retrieved_at` has no column on `asset_licenses`.** The date a licence was read is kept in the
   JSON record (and on `data_sources.retrieved_at` when a source row exists). A licence recorded
   straight into the database without a `data_sources` row loses that date. Adding the column is a
   migration, not a documentation fix.
2. **The upstream licence text is not stored** for the two CC-BY models: the record has the URL, the
   date and a sentence about where the terms came from, but no copy of the `license.txt`. If the
   source page changes or the model is taken down, the record cannot prove what the terms were. The
   fonts already do this properly (the OFL text is stored per font); the images should follow.
3. **`brand_logo_rights` is never set to true** on any licence row. Until a permission is recorded
   there, the answer for a marque mark is no, which is the intended default.

## 9. The display gate and the inventory (order 018, 2026-12-14)

A picture is displayed only under **CC0, CC-BY, Pexels License or Unsplash License**, or — for a
picture made for this project — **OWNER-GENERATED** or **PROJECT-GENERATED**, or as
**PUBLIC-DOMAIN** (owner instruction, 2026-12-14), on a licence that `license_is_approved()`
accepts, with `display_verified_by`, `display_verified_at` and a `display_reason` that names the
licence and the evidence behind it. AI-generated pictures are not on the list: they wait for the
owner's decision. Everything else is `not_displayed`, and
`not_displayed` is the column default: a row that says nothing is not shown.

The rule is enforced in three places, so the page, the row and the record cannot drift apart
without a check failing:

| Where                                                                                                                              | What it does                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `media_assets.display_status` (migration 0019)                                                                                     | `ck_media_display_status`, `ck_media_display_evidence` and `trg_media_display_guard` refuse a row marked `displayed` without the licence, the approver, the date and a reason naming the licence. `image_licence_family()` maps `CC0-1.0` and `CC-BY-4.0` to their families and returns NULL for `CC-BY-SA` and the NC variants.                                       |
| `apps/web/src/lib/image-display-db.ts` + `apps/web/src/lib/image-display.ts`                                                       | The page reads the state from `media_assets` (one query per request) and fails closed: an id with no row is not displayed, and a row needs all of the same evidence before `isDisplayed()` returns true. `VehiclePhoto`, `car-photos.ts`, `vehicle-photos.ts`, `FeaturedVehicles`, `CompareBoard`, the car pages, the studio page and the home hero all go through it. |
| `scripts/check-license-compliance.ts` (`pnpm check:image-licences`) and `scripts/images/audit-licenses.ts` (`pnpm audit:licenses`) | The first compares the registry with the records; the second inventories the database and the repository, reports orphans in both directions, and exits 1 on any displayed picture outside the seven. Its full output is `docs/reports/image-inventory.json`.                                                                                                          |

### Order 027 — the database holds the state (2026-12-15)

Until order 027 the rule above was enforced on the page by a JSON file, and the
`media_assets` table had no row for the hero, the studio pictures or the AI
renders: migration 0019 changed the display columns on a table that held nothing
to change, so its `UPDATE` statements ran on zero rows.

The split now is:

- **The database is the source of truth for the state.** `media_assets` holds one
  row per asset record in the registry — the hero versions, the section cards, the
  design-reference crops, the AI renders, the studio stage and wheels, the 54
  catalogue pictures and the map — keyed by the record's id, carrying
  `display_status`, the licence behind it, who verified it, when and why. The row's
  `byte_size` is the total of the record's files and its `checksum_sha256` is the
  SHA-256 of their digests in path order, so a changed file changes the row.
- **`apps/web/src/data/image-display.json` is the configuration.** It says which
  records exist and what the owner decided; the seed writes the rows from it and
  re-asserts it on every run.
- **The page reads the database, never the JSON.** `image-display-db.ts` selects
  the rows once per request and the pages pass the state down; a build with no
  database shows no picture rather than guessing.
- **A check keeps them equal.** `pnpm validate:image-registry` (and
  `packages/db/src/test-image-registry.ts`, which builds a scratch database from
  `migrate` + `seed` first) fails when
  `SELECT count(*) FROM media_assets` is not the registry's asset count, when a
  record's row disagrees with it, or when a row marked `displayed` lacks its
  approved licence, verifier, date or a reason that names the licence. A row the
  registry does not record is named, not rounded away.

One consequence to know about: `license_is_approved()` needs a `users.id` for the
verifier, and the site has no accounts yet (registration is closed until stage 1).
The recorded verifications are therefore attributed to one inert actor row —
`system-bootstrap@vision.internal`, status `pending`, no password, cannot sign in
(ADR-0022) —
and each licence row repeats the owner's own words in its notes. When real
accounts land, a licence can point at the owner's own row and that actor can be
deleted.

### What happened to each asset

| Asset record                         | Files                    | Licence on record                                                                       | Action (0019)                                                                                                                            |
| ------------------------------------ | ------------------------ | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `img-home-hero-render-v1` … `-v6`    | 12 each (the hero pair)  | owner statement, not a licence                                                          | `archived`, `not_displayed`                                                                                                              |
| `img-home-hero-render-v7`            | 12                       | OWNER-GENERATED — owner-authored per owner statement 2026-12-06                         | **displayed** (2026-12-14)                                                                                                               |
| `img-home-hero`                      | 12                       | owner statement, not a licence                                                          | `not_displayed`; same note                                                                                                               |
| `img-home-section-cards`             | 5                        | owner statement, not a licence                                                          | `archived`, `not_displayed`                                                                                                              |
| `img-home-hero-generated-candidates` | 0                        | rejected by the owner                                                                   | `archived`, `not_displayed`                                                                                                              |
| `img-design-reference-crops`         | 0 (20 deleted)           | crops of the owner's reference PDF                                                      | `archived`, `not_displayed`; the files were deleted on 2026-12-14 (no consumer in `apps/` or `packages/`), the record kept               |
| `studio-stage-hero`                  | 1                        | PROJECT-GENERATED — prompt recorded in `docs/licenses/images.json`, produced 2026-12-10 | **displayed** (2026-12-14)                                                                                                               |
| `studio-wheel-images`                | 4                        | PROJECT-GENERATED — prompt recorded, produced 2026-12-10                                | **displayed** (2026-12-14)                                                                                                               |
| `cars-pass-images`                   | 54                       | **none — source unknown**                                                               | `not_displayed`, reason "source unknown, pending owner confirmation"; see [the investigation](../reports/54-car-images-investigation.md) |
| `img-vehicle-ai-renders`             | 0 (5 deleted 2026-12-16) | AI-generated — **forbidden** (owner decision 2026-12-16, order 058 WP59)                | `archived`, `not_displayed`; the files are deleted and migration 0029 refuses the display of an AI key                                   |
| `map-world-ne-110m`                  | 1                        | PUBLIC-DOMAIN — Natural Earth 110m                                                      | `not_displayed` — withheld from the page by order 028 (2026-12-15)                                                                       |

Result: **no catalogue picture is displayed.** Every car card and every car page draws its own
placeholder, and the 54 files wait for a source and a licence. Displayed today (order 028,
2026-12-15): three records — the hero frame (OWNER-GENERATED), the studio stage and the three wheel
cards (PROJECT-GENERATED). The five AI renders are withheld until the owner decides, and the Natural
Earth map is withheld from the page by the same order. The
rollback (`-- Down Migration` in 0019) drops the columns and the guard and restores each archived
row to the status it held before, which it records in the note it wrote.

## 9b. Real photographs only (order 058 WP59, 2026-12-16)

The owner's decision on 2026-12-16 closes the AI question: a picture is a photograph from a source
the order names — an official dealer with written permission, Wikimedia Commons under CC0 or CC-BY,
or manufacturer press material — with its licence URL and, for CC-BY, its author credit on record.
A generated picture is not a photograph of the car and is never displayed.

- `scripts/images/real-image-pipeline.ts` sources and records them. It refuses AI markers, Google
  Images and Pinterest, CC BY-SA/NC/ND, any candidate with no licence URL, a CC-BY picture with no
  author, a dealer photograph with no recorded permission, and any picture that is not the
  catalogue's own model year or generation.
- Migration `0029` takes every AI asset off the page, archives it, and refuses `displayed` on an AI
  storage key in `trg_media_display_guard`. `media_asset_is_ai_generated(key)` is the one definition
  of that key set.
- A new photograph lands `not_displayed`: the licence is recorded, and the display decision needs a
  verifier, a date and a reason naming the licence, which a script may not claim.
- A CC-BY credit is rendered under the picture — as text inside a card (the slot sits in the card's
  own link) and as a link on the car page.

## 10. ShareAlike is refused everywhere (Order 018, 2026-12-14)

CC-BY-SA is refused for images and for 3D models, and the refusal is not a scoring penalty: a
CC-BY-SA work is not used at all, anywhere.

The reason is the derivative, not the attribution. Every step this project takes on an asset makes
one: the upload pipeline re-encodes to WebP at three widths, the studio crops and recolours, the 3D
optimiser decimates to half the triangles and re-imports the result to check it. ShareAlike requires
the derivative to be licensed under the same terms, so one CC-BY-SA image would put the whole
platform under ShareAlike, and a commercial platform cannot be. Attribution is what CC-BY asks for
and it is honoured (section 4); CC-BY-SA asks for more than a credit line, and the answer is no.
The non-commercial (NC) and no-derivative (ND) classes, and their combinations, are refused for the
same reason: the platform is commercial, and the studio and the pipeline modify the work.

### The policy, in one file

`tools/licenses/license-policy-2d.json` holds the 2D allow-lists and the refused classes (order 068 §4 split the policy; the 3D half is `license-policy-3d.json` and allows CC-BY-SA for model files).
`tools/licenses/license-policy.mjs` normalizes a type (`project_generated` and `PROJECT-GENERATED`
are one type) and returns the verdict with the reason.

| Scope   | Allowed                                                                                               | Refused                                                      |
| ------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `media` | `CC0-1.0`, `CC-BY-4.0`, `Pexels`, `Unsplash`, `PROJECT-GENERATED`, `OWNER-GENERATED`, `PUBLIC-DOMAIN` | ShareAlike, non-commercial, no-derivative, and anything else |
| `fonts` | `OFL-1.1`                                                                                             | the same three classes                                       |

The `fonts` scope exists because the repo self-hosts OFL fonts (`docs/licenses/fonts.json`) and
Order 018's list is about images and 3D. OFL is not share-alike for the pages that render the font,
and a font never becomes a `media_assets` row, which is why the database allow-list below covers the
media scope only. Widening or narrowing the fonts scope is the owner's call.

### The three places it is enforced

1. **The upload API**: `apps/api/src/media/media-upload.service.ts`, `ALLOWED_LICENSE_TYPES`. A
   refused type is a `400 UNKNOWN_LICENSE_TYPE` before the image is decoded or stored. The API's
   `LicensesService.isApproved()` asks the same question when it decides what to serve, so a legacy
   row cannot slip through on its status columns alone.
2. **The asset-file gate**: `tools/licenses/check-licenses.mjs` (`pnpm check:licenses`). It used to
   ask only "is this file listed in a table". It now also asks "does the record name a type its
   scope allows", and fails the build when a record is missing its type, carries a refused class or
   names something unknown.
3. **The database**: migration `0018_cc_by_sa_rejected.sql`. `license_is_approved()` now requires a
   type on the allow-list, so a refused licence can never be approved and its content can never be
   published; `ck_license_type_refused` refuses a refused class at INSERT and UPDATE. The
   constraint is a refusal and not a closed list because `asset_licenses` also carries licences that
   are not media licences (`proprietary-source` for the seed's manufacturer documents, `per-file`
   for the Wikimedia API, `project_generated` for the 54 catalogue images). See
   [ADR-0018](../adr/ADR-0018-cc-by-sa-refused.md).
4. **The sweep**: `scripts/validate-licenses.ts` (`pnpm validate:licenses`). Without a database it
   checks every record in `docs/licenses/*.json`; with `--database` it reports every
   `asset_licenses` type in use, how many rows are approved, and what published content sits on a
   licence the platform cannot honour. It runs in the `quality` and `database` CI jobs.

The image sourcing pipeline (WP16, `scripts/images/license-validator.ts` on
`feat/m2-wp16-image-pipeline`, now on `feat/vision-phase-a`) allows CC0, CC-BY, Pexels, Unsplash and
public domain, and refuses CC-BY-SA for the same reason. `tools/licenses/license-check.spec.ts`
asserts the two lists cannot disagree, about a refused class or about public domain, so the two
policies stay one policy.

## Evidence

- `tools/licenses/check-licenses.mjs` — the gate, and its output format.
- `docs/licenses/images.json` — every image record, including the rejected and superseded ones.
- `docs/reports/ASSET-RIGHTS-AUDIT.md` — the read-only audit that found gaps 1–3 and the logo-check
  limitation (textures inspected, geometry not).
- `apps/api/src/licenses/licenses.service.ts` — the API read of licence state.
- `tools/licenses/license-policy-2d.json`, `tools/licenses/license-policy-3d.json`, `tools/licenses/license-policy.mjs` — the allow-lists, the
  refused classes, and the verdict function the gate and the sweep share.
- `packages/db/migrations/0018_cc_by_sa_rejected.sql` — `license_is_approved()`,
  `ck_license_type_refused`, and the down migration.
- `packages/db/tests/license_is_approved.test.ts` — the database half, including the case where the
  CHECK constraint is taken away and the function still refuses.
- [ADR-0018](../adr/ADR-0018-cc-by-sa-refused.md) — the decision and why the constraint is a
  refusal rather than a closed list.

## Order 016 — the licence allow-list for sourced images

Order 016 (14 December 2026) fixes the allow-list for images found by the sourcing pipeline. The
code is `scripts/images/license-validator.ts`; its tests are
`scripts/images/tests/license-validator.test.ts` and run in the `quality` CI job as
`pnpm test:images`.

### Allowed Licenses (Images)

| License          | Commercial | Modification | Attribution      |
| ---------------- | ---------- | ------------ | ---------------- |
| CC0              | ✅         | ✅           | ❌               |
| CC-BY            | ✅         | ✅           | ✅ (footer)      |
| Pexels License   | ✅         | ✅           | ❌ (recommended) |
| Unsplash License | ✅         | ✅           | ❌ (recommended) |
| Public domain    | ✅         | ✅           | ❌               |

Public domain is its own row, not a spelling of CC0 (Order 022): a work whose copyright expired or
never existed is a different fact from a work that carries a CC0 waiver, so the pipeline records
which one it is and never folds one into the other.

### Rejected Licenses (Images)

| License   | Reason                                              |
| --------- | --------------------------------------------------- |
| CC-BY-SA  | Crop/resize/compress = derivative = SA (impossible) |
| CC-BY-NC  | Non-commercial only                                 |
| CC-BY-ND  | No derivatives                                      |
| unknown   | Unknown terms                                       |
| copyright | Protected                                           |

`CC-BY-NC-SA` and `CC-BY-NC-ND` are refused on the two grounds their names state.

### Why CC-BY-SA is rejected

Any modification (crop, resize, compression) creates a derivative.
CC-BY-SA requires derivatives to be licensed under SA.
This forces the entire site to be SA, which is impossible for a commercial project.

A car photograph on a listing page is served at several widths, and every one of them is a
derivative, so a CC-BY-SA image cannot be accepted at all. §2 of this page already refused CC-BY-SA
photographs in the published version; Order 016 makes that a rule of the pipeline rather than a
clean-up of the preview.

### What the gate adds to §2

- Public domain is **not** on the allow-list. It is a copyright status rather than a licence, and
  widening the list is the owner's decision. Commons results marked "Public domain" are refused
  today (11 of 675 in the WP16 sample).
- The source's licence name is resolved to a key before the lookup (`CC BY 4.0` → `cc-by`,
  `CC BY-SA 4.0` → `cc-by-sa`), and anything it cannot resolve is `unknown`, which is refused.
- The filter runs on the search metadata, before any file is fetched, so a refused image is never
  downloaded.
- `attributionLine()` produces the footer credit for a CC-BY image and returns null for the
  licences that ask for none.

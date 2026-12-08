# Vehicle image rights: the structure, and why there are no images

Owner's decision, 2026-12-08: no real vehicle photographs in this phase. Clear placeholders
in the interface, and the technical structure ready for later. This note records where each
field he listed lives, so the next phase does not have to rediscover it.

## Where each field lives

| What he asked for                     | Column                                                        |
| ------------------------------------- | ------------------------------------------------------------- |
| the vehicle image                     | `vehicle_images.media_asset_id` → `media_assets.storage_key`  |
| the image type                        | `vehicle_images.view_type` (`exterior`, `interior`, `detail`) |
| the source                            | `asset_licenses.source_name`                                  |
| the source link                       | `asset_licenses.source_url`                                   |
| the rights holder or licensor         | `asset_licenses.rights_holder` (added in 0010)                |
| the licence type                      | `asset_licenses.license_type`                                 |
| the permitted scope                   | `asset_licenses.permitted_scope` (added in 0010)              |
| the date the permission was obtained  | `asset_licenses.obtained_at` (added in 0010)                  |
| the licence expiry, when there is one | `asset_licenses.expires_at` (added in 0010)                   |
| the verification state of the rights  | `asset_licenses.verification_status`                          |

Attribution and commercial use already existed (`attribution_required`, `attribution_text`,
`commercial_use_allowed`, `modification_allowed`, `redistribution_allowed`,
`brand_logo_rights`), and `pnpm check:licenses` refuses any asset file in the web app that is
not listed in `docs/licenses/*.json`.

## What the database now refuses

`vehicle_images` had `media_asset_id NOT NULL`, so a car could not be represented with a
placeholder at all. Migration 0010 makes that column nullable, adds `is_placeholder`, and
adds one constraint over the pair:

- a placeholder: no file, no licence;
- a real image: a file is required (the existing rule that a _published_ image also needs a
  licence is unchanged).

There is no third state, so a script or an import cannot attach a photograph to a car without
also recording a licence row, and cannot mark a real photograph as a placeholder to skip the
question.

## What this phase does not do

- No image is downloaded, and no licence is purchased. `vehicle_images` holds no rows.
- A press-kit photograph is not treated as reusable because it appeared on an official site;
  that is the rule the owner set, and it is also what the repository's own asset audit
  concluded about its earlier images.
- Removing a watermark or rights metadata is not done anywhere in this work.

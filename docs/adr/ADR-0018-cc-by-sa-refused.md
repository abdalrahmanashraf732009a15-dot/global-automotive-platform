# ADR-0018: CC-BY-SA is refused everywhere

Status: ACCEPTED by the project manager's Order 018 (2026-12-14). Date: 2026-12-14.

## Context

An asset under a ShareAlike licence (CC-BY-SA and the other `-SA` variants) may be used only if every
derivative carries the same licence. This project makes a derivative of every asset it takes in:

- the upload endpoint re-encodes an image to WebP at 320, 768 and 1280 pixels and strips its
  metadata (`apps/api/src/media/media-upload.service.ts`);
- the studio crops, recolours and re-lights the car;
- the 3D optimiser decimates a model to half its triangles, exports with Draco and re-imports the
  result to check it (`scripts/3d/optimize_glb.py`, documented in `3d-pipeline.md`).

One CC-BY-SA image or model would therefore place the whole platform under ShareAlike. A commercial
platform cannot be ShareAlike, so the licence cannot be used at all, not "only on a card", not
"with a longer credit line". The same reasoning refuses the non-commercial (NC) and no-derivative
(ND) classes and their combinations: the platform is commercial, and the studio and the pipeline
modify the work.

Before this decision the rule was written down in four places with four different answers. The media
upload endpoint accepted `CC-BY-SA-4.0` and `OFL-1.1` and `MIT`. The asset-file gate
(`tools/licenses/check-licenses.mjs`) asked only whether a file was listed in a licence table, never
what its licence said. The database approved a licence on its verification columns alone, so a
CC-BY-SA row that a person had verified and given evidence to became publishable. The image pipeline
(WP16) and the 3D candidate checker each had their own list.

## Decision

1. One policy file, `tools/licenses/license-policy-2d.json`, with two scopes (amended by order 068: the 3D half is now `license-policy-3d.json`, see the amendment below). The `media` scope allows
   `CC0-1.0`, `CC-BY-4.0`, `Pexels`, `Unsplash`, `PROJECT-GENERATED`, `OWNER-GENERATED`,
   `PUBLIC-DOMAIN`. The `fonts` scope allows `OFL-1.1`. ShareAlike, non-commercial and
   no-derivative classes are refused in both scopes, and so is anything unrecognised or missing.
2. The upload endpoint's `ALLOWED_LICENSE_TYPES` is exactly the media scope, and a refused type is a
   `400 UNKNOWN_LICENSE_TYPE` before the image is decoded. A spec fails if the constant and the
   policy file drift apart.
3. The asset-file gate checks the type the record names, in the record's scope, and fails the build
   otherwise. Every record in `docs/licenses/*.json` now carries `licenseType`.
4. Migration `0018_cc_by_sa_rejected.sql` makes the database agree:
   `license_is_approved()` requires a type on the allow-list, and `ck_license_type_refused` refuses
   a refused class on `asset_licenses` at INSERT and UPDATE.
5. `scripts/validate-licenses.ts` reports what is in the tables and in the database, and runs in CI.

## Why the CHECK constraint is a refusal and not a closed list

`asset_licenses` is not only a media table. It also carries:

| Type in use today    | Rows                                                               | What it is                                                    |
| -------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------- |
| `proprietary-source` | 7 in the seed                                                      | the manufacturer documents every catalogue fact is cited from |
| `project_generated`  | one per catalogue image, staged by `import-cars-pass.mjs`          | the 54 generated illustrations                                |
| `per-file`           | the Wikimedia API record in `scripts/ingestion/source-registry.ts` | a per-file reading that is resolved when a file is used       |

A closed allow-list would refuse the seed and the catalogue on the next migration. The ban is
therefore expressed as a refusal of the three classes the platform cannot honour, and the positive
allow-list lives in `license_is_approved()`, which is the question publishing asks. A type that is
neither allowed nor refused (a data source's own licence) can be stored but can never be approved
as a media licence, which is the correct outcome for a document that grants no reuse.

## The fonts exception, stated plainly

Order 018's list has no font licence. The repo self-hosts OFL fonts and `docs/licenses/fonts.json`
records them as `OFL-1.1`; OFL is not share-alike for the pages that render the font, and a font
never becomes a `media_assets` row. The `fonts` scope therefore exists in the policy file and in the
asset-file gate, and the database allow-list covers the media scope only. This is a deviation from
the order's literal list, taken because the alternative was to delete the self-hosted fonts, and it
is the owner's to confirm or reject.

## Amendment: order 068 §4 (2026-12-18) allows CC-BY-SA for 3D

The decision above stands for 2D: an image the platform crops or re-encodes cannot promise the
ShareAlike licence on the page that carries its own terms. Order 068 §4 separates the case of a 3D
model the platform republishes: the credit, the licence name and the licence URL are rendered beside
the model in the viewer, and the file the studio serves is that derivative under the same licence, so
ShareAlike is met rather than dodged. CC-BY-SA is therefore allowed for model files
(`tools/licenses/license-policy-3d.json`) and stays refused for images, video and fonts
(`license-policy-2d.json`). NC and ND stay refused in both halves. The database carries the split as
`asset_licenses.license_scope` (migration 0028), and `license_guard()` refuses a licence whose scope
does not match the table it is attached to, so a 3D licence cannot back a 2D image.

## Consequences

- A CC-BY-SA image or model cannot enter the repository, the database, or a published page, and the
  refusal is reported with the reason rather than as a low score.
- A licence row that predates this migration and carries a refused class stops the migration with a
  message naming the rows, instead of being silently rewritten. A verified row whose type is not on
  the allow-list does the same, because approving it would silently hide the content it backs.
- Content published under a refused licence cannot be created; existing rows are refused by the
  pre-checks until an operator decides them.
- The list of allowed types is now a file that a reviewer can read in one screen, and changing it
  means changing four places that a test binds together.
- No new dependency was added, and no image is converted.

## Evidence

- `tools/licenses/license-policy-2d.json`, `tools/licenses/license-policy-3d.json`, `tools/licenses/license-policy.mjs` — the policy and the
  verdict function.
- `tools/licenses/license-check.spec.ts` — the gate's tests, including the WP16 compatibility check.
- `apps/api/src/media/media-upload.service.spec.ts` — the endpoint's list bound to the policy file,
  and each refused class.
- `packages/db/migrations/0018_cc_by_sa_rejected.sql` — up and down.
- `packages/db/tests/license_is_approved.test.ts` — the function and the constraint, including the
  case where the constraint is dropped and the function still refuses.
- `scripts/validate-licenses.ts` — the sweep, in both modes.

## How to reverse it

Run the migration's `-- Down Migration` section (it restores the 0001 definitions of
`license_is_approved()` and `license_revocation_guard()` and drops the constraint and the three
helpers), then revert the policy file, the gate, the sweep, the endpoint's list and the tests in one
commit. Nothing else reads the allow-list.

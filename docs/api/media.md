# Media upload API (Stage 03, J4)

Upload a vehicle image together with its licence evidence. Everything here uses
synthetic fixtures only; no real car photos or logos exist in this repo.

## Endpoints

| Method | Path                      | Roles            | Purpose                                  |
| ------ | ------------------------- | ---------------- | ---------------------------------------- |
| POST   | /media                    | admin, moderator | Upload image + licence evidence          |
| GET    | /media/:id/licence        | admin, moderator | Read the licence attached to an asset    |
| PATCH  | /media/:id/licence/revoke | admin, moderator | Revoke the licence; the image disappears |

## POST /media

Multipart form (`file` = image, `evidence` = licence evidence PDF or image):

```bash
curl -X POST http://localhost:4000/api/v1/media \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@car.png" \
  -F "evidence=@licence.pdf" \
  -F "vehicleConfigurationId=<uuid>" \
  -F "viewType=exterior" \
  -F "licenseType=CC-BY-4.0" \
  -F "sourceUrl=https://example.test/licence-page" \
  -F "sourceName=Example licence" \
  -F "commercialUseAllowed=true"
```

Response `201`:

```json
{ "mediaAssetId": "<uuid>", "licenseId": "<uuid>" }
```

What happens server-side, in one transaction:

1. The image is sniffed by magic bytes (jpeg/png/webp/avif only), decoded with a
   40-megapixel ceiling (PROPOSED), stripped of all EXIF/metadata, and re-encoded
   to WebP plus responsive sizes 320/768/1280 (PROPOSED widths).
2. The evidence file becomes a `media_assets` row (`evidence/...` storage key).
3. An `asset_licenses` row is created with `verification_status = 'unverified'`
   pointing at the evidence asset.
4. The image becomes a `media_assets` row (`status = 'draft'`) and a
   `vehicle_images` row (`status = 'draft'`) for the configuration's trim.
5. An `audit_logs` row `media.upload` records both hashes and `ip_sha256`
   (the uploader IP is never stored raw; `audit_logs.ip_address` is `inet` and
   no migration may change that in this stage, so the hash goes into `changes`).

The image is NOT public yet. It appears on `/vehicles/:id` only after an admin
verifies the licence and publishes the rows (SQL below), because the public read
path drops anything whose licence is not `license_is_approved()`.

## Publishing an uploaded image (authorized admin, via SQL)

Review the evidence and supply a recorded confidence score from 90 to 100, the
reviewer's user UUID, and the reason. `public.fn_approve_verified` is the only
supported write path to `verified`. It rejects missing or insufficient confidence;
a direct write to `verification_status = 'verified'` is not an approval path.
In `psql`, bind the variables below to the reviewed values and IDs before running
this transaction. `ON_ERROR_STOP` makes the script stop if approval fails.

```sql
\set ON_ERROR_STOP on
BEGIN;
SELECT public.fn_approve_verified(
  'asset_licenses', :'license_id'::uuid, :'confidence'::integer,
  :'reviewer_id'::uuid, :'reason'
);
UPDATE media_assets SET status = 'published'
  WHERE id = :'media_asset_id'::uuid AND license_id = :'license_id'::uuid;
UPDATE vehicle_images SET status = 'published'
  WHERE media_asset_id = :'media_asset_id'::uuid AND license_id = :'license_id'::uuid;
COMMIT;
```

The vehicle's effective `contentLevel` then rises to 2 automatically (the API
caps the stored level by licence evidence; see vehicles.service).

## PATCH /media/:id/licence/revoke

```bash
curl -X PATCH http://localhost:4000/api/v1/media/<mediaAssetId>/licence/revoke \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

Unpublishes the image rows first, then marks the licence `deprecated` (the DB
`license_guard` triggers refuse to deprecate a licence that still backs a
published image). The image vanishes from `/vehicles/:id` and the effective
level falls back to 1. An `audit_logs` row `media.licence.revoke` is written.

## Guard matrix

| Caller    | POST /media | GET licence | PATCH revoke |
| --------- | ----------- | ----------- | ------------ |
| anonymous | 401         | 401         | 401          |
| user      | 403         | 403         | 403          |
| moderator | 201         | 200         | 200          |
| admin     | 201         | 200         | 200          |

## Rejection cases

| Case                                               | Status | Code                 |
| -------------------------------------------------- | ------ | -------------------- |
| No evidence file                                   | 400    | VALIDATION           |
| Unknown or refused `licenseType`                   | 400    | UNKNOWN_LICENSE_TYPE |
| Magic bytes OK but body is not an image (polyglot) | 400    | UNREADABLE_IMAGE     |
| Pixel count above the 40 MP ceiling                | 400    | UNREADABLE_IMAGE     |
| File above MEDIA_MAX_BYTES (10 MB, PROPOSED)       | 413    | -                    |
| Unknown vehicleConfigurationId                     | 404    | VEHICLE_NOT_FOUND    |

## Licence types

Order 018 (2026-12-14) refuses CC-BY-SA everywhere. Any change to a CC-BY-SA work (a crop, a
resize, the WebP re-encode this endpoint does) is a derivative, and ShareAlike requires the
derivative to carry the same licence, which a commercial platform cannot accept. The
non-commercial and no-derivative classes are refused for the same reason.

| Verdict     | Types                                                                                                 | Why                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| accepted    | `CC0-1.0`, `CC-BY-4.0`, `Pexels`, `Unsplash`, `PROJECT-GENERATED`, `OWNER-GENERATED`, `PUBLIC-DOMAIN` | the terms can be honoured; CC-BY needs the attribution rendered        |
| **refused** | `CC-BY-SA-4.0` and every other ShareAlike type                                                        | the derivative would carry the same licence; the platform cannot be SA |
| **refused** | `CC-BY-NC-4.0`, `CC-BY-NC-SA-4.0`, `CC-BY-NC-ND-4.0`                                                  | the platform is commercial                                             |
| **refused** | `CC-BY-ND-4.0`                                                                                        | this endpoint re-encodes and resizes, which ND forbids                 |
| **refused** | anything else, including a missing type                                                               | an unrecognised licence is a refusal, not a low-confidence acceptance  |

`PUBLIC-DOMAIN` is a type of its own, not a spelling of `CC0-1.0`: a work whose copyright has
expired or never existed is recorded as `PUBLIC-DOMAIN`, and a work that carries a CC0 waiver is
recorded as `CC0-1.0`. The two are never merged, because the record has to say which one it is.

The list is the media scope of `tools/licenses/license-policy-2d.json`, and
`apps/api/src/media/media-upload.service.spec.ts` fails if the two drift apart. The spelling is
normalized before the comparison, so `project_generated` is the same type as
`PROJECT-GENERATED` and `public domain` is the same type as `PUBLIC-DOMAIN`. A refused type is
rejected with `400 UNKNOWN_LICENSE_TYPE` before the image is decoded or anything is written.

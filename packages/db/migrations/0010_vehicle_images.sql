-- Up Migration
-- ---------------------------------------------------------------------------
-- 0010: the structure for vehicle images, with no images in it.
--
-- The owner's decision (2026-12-08): no real vehicle photographs in this phase. Clear
-- placeholders in the interface, and the technical structure ready for later. The fields he
-- listed are the ones below: the image, its type, its source and source link, the rights
-- holder or licensor, the licence type, the permitted scope, the date the permission was
-- obtained, an expiry when there is one, and the verification state of the rights.
--
-- The catalogue already had a vehicle_images table (0001) and an asset_licenses table. The
-- table could hold a picture but not the absence of one: media_asset_id was NOT NULL, so a
-- car with a placeholder could not be represented at all. That column becomes nullable and
-- a new is_placeholder flag says which of the two a row is, with a constraint that refuses
-- the middle ground: a placeholder carrying a file, or a real image with no file behind it.
-- The existing rule (a published image needs a licence) is untouched.
--
-- asset_licenses could not say who holds the rights, what scope the permission covers, when
-- it was obtained or when it ends, so those four are added, with a check that an expiry is
-- not earlier than the date the permission was obtained.
--
-- Nothing is downloaded here and no licence is bought. The table starts with no rows.
-- ---------------------------------------------------------------------------

ALTER TABLE "vehicle_images" ALTER COLUMN "media_asset_id" DROP NOT NULL;
ALTER TABLE "vehicle_images" ADD COLUMN "is_placeholder" boolean NOT NULL DEFAULT false;

ALTER TABLE "vehicle_images" ADD CONSTRAINT ck_vimg_placeholder_rights
  CHECK (
    ("is_placeholder" AND "media_asset_id" IS NULL AND "license_id" IS NULL)
    OR (NOT "is_placeholder" AND "media_asset_id" IS NOT NULL)
  );

ALTER TABLE "asset_licenses" ADD COLUMN "rights_holder" varchar(200);
ALTER TABLE "asset_licenses" ADD COLUMN "permitted_scope" text;
ALTER TABLE "asset_licenses" ADD COLUMN "obtained_at" date;
ALTER TABLE "asset_licenses" ADD COLUMN "expires_at" date;

ALTER TABLE "asset_licenses" ADD CONSTRAINT ck_licence_expiry_after_obtained
  CHECK (
    "obtained_at" IS NULL
    OR "expires_at" IS NULL
    OR "expires_at" >= "obtained_at"
  );

-- Down Migration
ALTER TABLE "asset_licenses" DROP CONSTRAINT IF EXISTS ck_licence_expiry_after_obtained;
ALTER TABLE "asset_licenses" DROP COLUMN IF EXISTS "expires_at";
ALTER TABLE "asset_licenses" DROP COLUMN IF EXISTS "obtained_at";
ALTER TABLE "asset_licenses" DROP COLUMN IF EXISTS "permitted_scope";
ALTER TABLE "asset_licenses" DROP COLUMN IF EXISTS "rights_holder";
ALTER TABLE "vehicle_images" DROP CONSTRAINT IF EXISTS ck_vimg_placeholder_rights;
-- A placeholder row cannot survive the NOT NULL that comes back, because its whole point is
-- that there is no file. The down path removes those rows and says so, rather than leaving a
-- schema that cannot be restored.
DELETE FROM "vehicle_images" WHERE "is_placeholder";
ALTER TABLE "vehicle_images" ALTER COLUMN "media_asset_id" SET NOT NULL;
ALTER TABLE "vehicle_images" DROP COLUMN IF EXISTS "is_placeholder";

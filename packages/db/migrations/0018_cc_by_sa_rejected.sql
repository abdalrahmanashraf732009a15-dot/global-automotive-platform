-- Up Migration
-- ---------------------------------------------------------------------------
-- 0018 - CC-BY-SA is refused everywhere (Order 018, 2026-12-14).
--
-- Why: any change to a CC-BY-SA work - a crop, a resize, the WebP re-encode the
-- media pipeline does, a LOD reduction in the 3D optimiser - produces a
-- derivative, and ShareAlike requires that derivative to carry the same licence.
-- A commercial platform cannot be ShareAlike, so a CC-BY-SA image or model
-- cannot be used at all: not with attribution, not "only on a card". The same
-- reasoning refuses the non-commercial (NC) and no-derivative (ND) classes.
--
-- The rule is enforced in four places and this migration is the third of them:
--   1. apps/api/src/media/media-upload.service.ts   ALLOWED_LICENSE_TYPES
--   2. tools/licenses/check-licenses.mjs            the asset-file gate
--   3. this migration                              license_is_approved() + ck_license_type_refused
--   4. scripts/validate-licenses.ts                a sweep over every licence row
--
-- Why the CHECK is a refusal and not a closed allow-list:
-- asset_licenses also carries licences that are not media licences at all -
-- 'proprietary-source' (the seven manufacturer documents in the seed, required by
-- Order 010 §0.6), 'per-file' (the Wikimedia API's per-file reading) and
-- 'project_generated' (the 54 catalogue images staged by import-cars-pass.mjs).
-- A closed list would refuse the seed and the catalogue. The positive allow-list
-- therefore lives in license_is_approved(), which is what publishing asks.
-- ---------------------------------------------------------------------------

-- Normalize before comparing: 'project_generated', 'Project-Generated' and
-- 'PROJECT-GENERATED' are one type, and 'CC-BY-SA-4.0' is the same class as
-- 'CC BY SA 4.0'. Dots become hyphens too ('CC-BY-4.0' -> 'CC-BY-4-0'), on both
-- sides of every comparison, so the lists below stay readable.
--
-- Every call between these helpers is schema-qualified and each one pins
-- search_path, because pg_restore runs with an empty search_path. An unqualified
-- call here made the restore of asset_licenses fail with "function
-- license_type_key(text) does not exist" during the COPY: the CHECK constraint is
-- written into the table definition, so it is in force before the data loads.
CREATE FUNCTION license_type_key(t text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT upper(regexp_replace(btrim(coalesce(t, '')), '[^a-zA-Z0-9]+', '-', 'g'))
$$;

-- The refused classes. A token is a whole segment of the normalized key, so
-- 'proprietary-source' (tokens: PROPRIETARY, SOURCE) is not caught by 'SA'.
CREATE FUNCTION license_type_is_refused(t text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT EXISTS (
           SELECT 1 FROM unnest(string_to_array(public.license_type_key(t), '-')) tok
           WHERE tok IN ('SA', 'NC', 'ND')
         )
      OR public.license_type_key(t) LIKE '%SHARE-ALIKE%'
      OR public.license_type_key(t) LIKE '%NON-COMMERCIAL%'
      OR public.license_type_key(t) LIKE '%NONCOMMERCIAL%'
      OR public.license_type_key(t) LIKE '%NO-DERIVATIVES%'
$$;

-- The media allow-list: Order 018's seven types, and nothing else.
CREATE FUNCTION license_type_is_allowed(t text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT public.license_type_key(t) IN (
    'CC0-1-0',
    'CC-BY-4-0',
    'PEXELS',
    'UNSPLASH',
    'PROJECT-GENERATED',
    'OWNER-GENERATED',
    'PUBLIC-DOMAIN'
  )
$$;

-- Pre-check A: refuse to apply while a row already carries a refused type. The
-- operator decides each row (deprecate it, or unpublish what uses it, then
-- delete it) instead of the migration guessing or silently rewriting a licence.
DO $$
DECLARE bad integer;
BEGIN
  SELECT count(*) INTO bad FROM asset_licenses WHERE public.license_type_is_refused(license_type);
  IF bad > 0 THEN
    RAISE EXCEPTION 'asset_licenses: % row(s) carry a ShareAlike, non-commercial or no-derivative licence type; decide each row (deprecate it and unpublish what uses it) before this migration can apply', bad
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

-- Pre-check B: an approved licence whose type is not on the allow-list would stop
-- being approved the moment license_is_approved() changes, and any content it backs
-- would silently disappear from the API. Refuse to apply instead of hiding content.
DO $$
DECLARE bad integer;
BEGIN
  SELECT count(*) INTO bad
    FROM asset_licenses
   WHERE verification_status = 'verified' AND NOT public.license_type_is_allowed(license_type);
  IF bad > 0 THEN
    RAISE EXCEPTION 'asset_licenses: % verified row(s) name a licence type that is not on the allow-list (CC0-1.0, CC-BY-4.0, Pexels, Unsplash, PROJECT-GENERATED, OWNER-GENERATED, PUBLIC-DOMAIN); record the right type or withdraw the approval before this migration can apply', bad
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

ALTER TABLE asset_licenses ADD CONSTRAINT ck_license_type_refused
  CHECK (NOT public.license_type_is_refused(license_type));

COMMENT ON CONSTRAINT ck_license_type_refused ON asset_licenses IS
  'Order 018: ShareAlike (CC-BY-SA), non-commercial (NC) and no-derivative (ND) licences are refused everywhere. The positive allow-list is license_type_is_allowed(), used by license_is_approved().';

-- Approval now also requires a type the platform can honour. Everything the 0001
-- definition asked for stays; one condition is added.
CREATE OR REPLACE FUNCTION license_is_approved(lid uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM asset_licenses l
    WHERE l.id = lid
      AND l.verification_status = 'verified'
      AND l.commercial_use_allowed IS TRUE
      AND l.verified_by IS NOT NULL
      AND l.verified_at IS NOT NULL
      AND l.evidence_media_asset_id IS NOT NULL
      AND public.license_type_is_allowed(l.license_type))
$$;

-- The revocation guard asks the same question of the NEW row, so a licence that
-- changes type to something unapproved counts as losing approval.
CREATE OR REPLACE FUNCTION license_revocation_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE in_use boolean;
BEGIN
  IF public.license_is_approved(OLD.id) AND NOT (
       NEW.verification_status = 'verified' AND NEW.commercial_use_allowed IS TRUE
       AND NEW.verified_by IS NOT NULL AND NEW.verified_at IS NOT NULL AND NEW.evidence_media_asset_id IS NOT NULL
       AND public.license_type_is_allowed(NEW.license_type)) THEN
    SELECT EXISTS (SELECT 1 FROM media_assets      WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM assets_3d         WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM vehicle_3d_models WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM vehicle_images    WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM product_images    WHERE license_id = OLD.id AND status = 'published')
      INTO in_use;
    IF in_use THEN
      RAISE EXCEPTION 'licence % is used by published content: unpublish the content first', OLD.id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- Down Migration
-- Restores the 0001 definitions, then removes the constraint and the helpers.
CREATE OR REPLACE FUNCTION license_is_approved(lid uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM asset_licenses l
    WHERE l.id = lid
      AND l.verification_status = 'verified'
      AND l.commercial_use_allowed IS TRUE
      AND l.verified_by IS NOT NULL
      AND l.verified_at IS NOT NULL
      AND l.evidence_media_asset_id IS NOT NULL)
$$;

CREATE OR REPLACE FUNCTION license_revocation_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE in_use boolean;
BEGIN
  IF license_is_approved(OLD.id) AND NOT (
       NEW.verification_status = 'verified' AND NEW.commercial_use_allowed IS TRUE
       AND NEW.verified_by IS NOT NULL AND NEW.verified_at IS NOT NULL AND NEW.evidence_media_asset_id IS NOT NULL) THEN
    SELECT EXISTS (SELECT 1 FROM media_assets      WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM assets_3d         WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM vehicle_3d_models WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM vehicle_images    WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM product_images    WHERE license_id = OLD.id AND status = 'published')
      INTO in_use;
    IF in_use THEN
      RAISE EXCEPTION 'licence % is used by published content: unpublish the content first', OLD.id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

ALTER TABLE asset_licenses DROP CONSTRAINT ck_license_type_refused;
DROP FUNCTION license_type_is_allowed(text);
DROP FUNCTION license_type_is_refused(text);
DROP FUNCTION license_type_key(text);

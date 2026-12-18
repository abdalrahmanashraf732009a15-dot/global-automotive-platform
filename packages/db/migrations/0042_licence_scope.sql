-- Up Migration
-- ---------------------------------------------------------------------------
-- Order 068 §4 (18 Dec 2026): the licence allow-list differentiates by asset kind.
--
-- Order 018 refused CC-BY-SA everywhere, on the reasoning that any change to a
-- ShareAlike work produces a derivative that must carry the same licence. That
-- reasoning holds for a photograph the platform crops and re-encodes. Order 068
-- separates the two cases: a 3D model's ShareAlike obligation is satisfiable (the
-- platform publishes the credit and the licence next to the model, and the model
-- file it serves is the derivative), so CC-BY-SA is allowed for 3D assets, while
-- the 2D rule stays exactly as it was. NC and ND stay refused for both kinds,
-- because neither can be satisfied by any amount of attribution.
--
-- How the kind is known: asset_licenses has no link to a single asset (one licence
-- row can back many), so the kind is a property of the licence row itself. This
-- migration adds `license_scope` ('2d' | '3d', default '2d'), so every existing
-- row keeps the verdict it had, and makes the allow-list read it.
--
-- Plan (order 016/034: a plan before the migration runs, a rollback that is tested):
--   1. add license_scope, defaulting to '2d'
--   2. mark '3d' the licences already referenced by a 3D asset (derived from the
--      data, not guessed: a licence used by a 3D asset is a 3D licence)
--   3. scope-aware allow-list and refusal functions
--   4. pre-check: refuse to apply while any row carries a type refused for its scope
--   5. license_is_approved(), license_revocation_guard() and license_guard() read the scope
--   6. the CHECK constraint refuses by scope, and license_guard() refuses a licence
--      whose scope does not match the table it is attached to
-- The down section restores 0018 exactly and is exercised by `pnpm db:rollback:test`,
-- which migrates up, down, up again and compares the schema fingerprint.
-- ---------------------------------------------------------------------------

ALTER TABLE asset_licenses ADD COLUMN license_scope text NOT NULL DEFAULT '2d';
ALTER TABLE asset_licenses ADD CONSTRAINT ck_license_scope
  CHECK (license_scope IN ('2d', '3d'));

COMMENT ON COLUMN asset_licenses.license_scope IS
  'Order 068: which allow-list this licence is judged by. 2d refuses CC-BY-SA (order 018); 3d allows it, because the platform publishes the credit and the licence beside the model. Default 2d keeps every pre-068 row on the verdict it already had.';

-- A licence that already backs a 3D asset is a 3D licence.
UPDATE asset_licenses l
   SET license_scope = '3d'
 WHERE l.license_scope = '2d'
   AND (
     EXISTS (SELECT 1 FROM public.assets_3d a         WHERE a.license_id = l.id)
     OR EXISTS (SELECT 1 FROM public.vehicle_3d_models v WHERE v.license_id = l.id)
   );

-- The allow-list, per scope. 3d adds the ShareAlike class; nothing else changes.
CREATE FUNCTION license_type_is_allowed(t text, scope text) RETURNS boolean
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
  OR (
    coalesce(scope, '2d') = '3d'
    AND public.license_type_key(t) IN ('CC-BY-SA-4-0', 'CC-BY-SA-3-0', 'CC-BY-SA-2-0')
  )
$$;

-- The refusal classes, per scope: NC and ND always, ShareAlike only outside 3d.
CREATE FUNCTION license_type_is_refused_for(t text, scope text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM unnest(string_to_array(public.license_type_key(t), '-')) tok
    WHERE tok IN ('NC', 'ND') OR (tok = 'SA' AND coalesce(scope, '2d') <> '3d')
  )
$$;

-- Pre-check: refuse to apply while a row carries a type its own scope refuses.
-- Nothing can reach this today (0018's constraint refused SA everywhere), but the
-- migration states the invariant instead of assuming it.
DO $$
DECLARE bad integer;
BEGIN
  SELECT count(*) INTO bad
    FROM public.asset_licenses
   WHERE public.license_type_is_refused_for(license_type, license_scope);
  IF bad > 0 THEN
    RAISE EXCEPTION 'asset_licenses: % row(s) carry a licence type their scope refuses; decide each row before this migration can apply', bad
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

ALTER TABLE asset_licenses DROP CONSTRAINT ck_license_type_refused;

-- Approval reads the row's own scope.
CREATE OR REPLACE FUNCTION license_is_approved(lid uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.asset_licenses l
    WHERE l.id = lid
      AND l.verification_status = 'verified'
      AND l.commercial_use_allowed IS TRUE
      AND l.verified_by IS NOT NULL
      AND l.verified_at IS NOT NULL
      AND l.evidence_media_asset_id IS NOT NULL
      AND public.license_type_is_allowed(l.license_type, l.license_scope))
$$;

-- The revocation guard asks the same question of the NEW row.
CREATE OR REPLACE FUNCTION license_revocation_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE in_use boolean;
BEGIN
  IF public.license_is_approved(OLD.id) AND NOT (
       NEW.verification_status = 'verified' AND NEW.commercial_use_allowed IS TRUE
       AND NEW.verified_by IS NOT NULL AND NEW.verified_at IS NOT NULL AND NEW.evidence_media_asset_id IS NOT NULL
       AND public.license_type_is_allowed(NEW.license_type, NEW.license_scope)) THEN
    SELECT EXISTS (SELECT 1 FROM public.media_assets      WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM public.assets_3d         WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM public.vehicle_3d_models WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM public.vehicle_images    WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM public.product_images    WHERE license_id = OLD.id AND status = 'published')
      INTO in_use;
    IF in_use THEN
      RAISE EXCEPTION 'licence % is used by published content: unpublish the content first', OLD.id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- The guard on the asset tables also refuses a licence attached to the wrong kind.
-- This is what makes the differentiation an execution rather than a column: a 2d
-- licence cannot back a 3D asset, so a ShareAlike licence cannot reach a 2D image
-- by being marked '3d'.
CREATE OR REPLACE FUNCTION license_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE required text;
BEGIN
  required := CASE TG_TABLE_NAME
                WHEN 'assets_3d' THEN '3d'
                WHEN 'vehicle_3d_models' THEN '3d'
                ELSE '2d'
              END;
  IF NEW.license_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.asset_licenses WHERE id = NEW.license_id AND license_scope = required) THEN
    RAISE EXCEPTION '% row needs a % licence, but licence % is not one', TG_TABLE_NAME, required, NEW.license_id
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status = 'published' AND NOT public.license_is_approved(NEW.license_id) THEN
    RAISE EXCEPTION '% row cannot be published: licence % is missing or not approved', TG_TABLE_NAME, NEW.license_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- The single-argument helpers stay, as the 2D rule: an unqualified call means "judge this
-- type the way an image is judged", which is what every caller of the 0018 pair means and
-- what the licence sweep in packages/db/tests compares against the policy module. They are
-- wrappers over the scope-aware functions, so there is still one place that decides.
CREATE OR REPLACE FUNCTION license_type_is_allowed(t text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT public.license_type_is_allowed(t, '2d')
$$;

CREATE OR REPLACE FUNCTION license_type_is_refused(t text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT public.license_type_is_refused_for(t, '2d')
$$;

ALTER TABLE asset_licenses ADD CONSTRAINT ck_license_type_refused
  CHECK (NOT public.license_type_is_refused_for(license_type, license_scope));

COMMENT ON CONSTRAINT ck_license_type_refused ON asset_licenses IS
  'Order 018 as amended by order 068: NC and ND refused for every asset; CC-BY-SA refused for 2d and allowed for 3d. The positive allow-list is license_type_is_allowed(type, scope), used by license_is_approved().';

-- Down Migration
-- Restores migration 0018's behaviour exactly: one allow-list, CC-BY-SA refused
-- everywhere, and the asset guard without the scope check. The column is dropped,
-- so the scopes assigned in step 2 go with it; the licence types themselves are
-- unchanged, which is why the down direction cannot lose a decision.

CREATE OR REPLACE FUNCTION license_type_is_allowed(t text) RETURNS boolean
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

CREATE OR REPLACE FUNCTION license_type_is_refused(t text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT EXISTS (
           SELECT 1 FROM unnest(string_to_array(public.license_type_key(t), '-')) tok
           WHERE tok IN ('SA', 'NC', 'ND')
         )
$$;

ALTER TABLE asset_licenses DROP CONSTRAINT ck_license_type_refused;
ALTER TABLE asset_licenses ADD CONSTRAINT ck_license_type_refused
  CHECK (NOT public.license_type_is_refused(license_type));

COMMENT ON CONSTRAINT ck_license_type_refused ON asset_licenses IS
  'Order 018: ShareAlike (CC-BY-SA), non-commercial (NC) and no-derivative (ND) licences are refused everywhere. The positive allow-list is license_type_is_allowed(), used by license_is_approved().';


CREATE OR REPLACE FUNCTION license_is_approved(lid uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.asset_licenses l
    WHERE l.id = lid
      AND l.verification_status = 'verified'
      AND l.commercial_use_allowed IS TRUE
      AND l.verified_by IS NOT NULL
      AND l.verified_at IS NOT NULL
      AND l.evidence_media_asset_id IS NOT NULL
      AND public.license_type_is_allowed(l.license_type))
$$;

CREATE OR REPLACE FUNCTION license_revocation_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE in_use boolean;
BEGIN
  IF public.license_is_approved(OLD.id) AND NOT (
       NEW.verification_status = 'verified' AND NEW.commercial_use_allowed IS TRUE
       AND NEW.verified_by IS NOT NULL AND NEW.verified_at IS NOT NULL AND NEW.evidence_media_asset_id IS NOT NULL
       AND public.license_type_is_allowed(NEW.license_type)) THEN
    SELECT EXISTS (SELECT 1 FROM public.media_assets      WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM public.assets_3d         WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM public.vehicle_3d_models WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM public.vehicle_images    WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM public.product_images    WHERE license_id = OLD.id AND status = 'published')
      INTO in_use;
    IF in_use THEN
      RAISE EXCEPTION 'licence % is used by published content: unpublish the content first', OLD.id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION license_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NEW.status = 'published' AND NOT public.license_is_approved(NEW.license_id) THEN
    RAISE EXCEPTION '% row cannot be published: licence % is missing or not approved', TG_TABLE_NAME, NEW.license_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- Nothing depends on the scope-aware pair any more: both approval functions and the
-- constraint above call the single-argument versions again.
DROP FUNCTION license_type_is_refused_for(text, text);
DROP FUNCTION license_type_is_allowed(text, text);

ALTER TABLE asset_licenses DROP CONSTRAINT ck_license_scope;
ALTER TABLE asset_licenses DROP COLUMN license_scope;

-- Up Migration
-- ---------------------------------------------------------------------------
-- 0029 — AI-generated pictures are not displayed (order 058 WP59; owner
-- decision 2026-12-16: "الصور: حقيقية فقط ممنوع AI، ممنوع عشوائي").
--
-- The rule this migration writes into the schema: a picture on VISION is a
-- photograph the project holds a licence for, from a source the order names —
-- an official dealer that gave written permission, Wikimedia Commons under CC0
-- or CC-BY, or a manufacturer's press material. A picture a model generated is
-- never one of those. It may not stand in for a car, may not be stored as if it
-- were that car's photograph, and may not be displayed.
--
-- 0019 and 022 already withheld the five AI renders of the catalogue cars: the
-- record said not_displayed and no page asked for them. That was a decision
-- about those rows. This migration is the rule, in three parts:
--
--   1. every AI-generated picture asset is taken off the page and archived, so
--      it cannot be published;
--   2. the display guard refuses any AI asset from being marked `displayed`
--      again — including one added later, by any path;
--   3. a check at the end refuses to leave a database in which one is still
--      displayed.
--
-- How an AI asset is recognised: the storage keys the renders were stored under
-- — `img-vehicle-ai-renders` and its per-file form, and the public directory
-- `/images/vehicles/ai/`. The discriminator is the key and not the licence type,
-- because PROJECT-GENERATED is a legitimate family for a picture this project
-- made that is not a model of a real car: the studio stage and the wheel cards
-- hold it, and they stay displayed.
--
-- The order's draft of this file wrote `display_status_reason`. The column 0019
-- added is `display_reason`, with `display_note` carrying the free-text history;
-- the schema has no display_status_reason column, so this migration uses the two
-- that exist.
-- ---------------------------------------------------------------------------

-- ---------- one definition of "this asset is AI-generated" ----------
CREATE FUNCTION public.media_asset_is_ai_generated(p_storage_key text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT coalesce(
    p_storage_key = 'img-vehicle-ai-renders'
    OR p_storage_key LIKE 'img-vehicle-ai-renders/%'
    OR p_storage_key LIKE '%/images/vehicles/ai/%'
    OR p_storage_key LIKE 'images/vehicles/ai/%',
    false)
$$;

COMMENT ON FUNCTION public.media_asset_is_ai_generated(text) IS
  'Order 058 WP59: the storage keys an AI-generated picture was stored under. The display guard refuses these keys, so a generated picture cannot be marked displayed by any path.';

-- ---------- 1. take them off the page ----------
-- The rows keep their identity and their record; they stop being displayable and
-- stop being publishable. `display_verified_by` and `display_verified_at` are
-- cleared because no person verified a generated picture as a photograph, and a
-- stale verifier on an archived row is exactly the evidence a later reader would
-- take at face value.
UPDATE media_assets
SET status = 'archived',
    display_status = 'not_displayed',
    display_verified_by = NULL,
    display_verified_at = NULL,
    display_reason = 'AI-GENERATED: forbidden by the owner''s decision of 2026-12-16 (order 058 WP59). No generated picture stands in for a real car, and the display guard refuses this asset from being marked displayed.',
    display_note = 'order-0029: AI-generated asset taken off the page and archived. Previous display note: '
      || coalesce(display_note, 'none'),
    updated_at = now()
WHERE public.media_asset_is_ai_generated(storage_key);

-- ---------- 2. the guard ----------
-- 0019's function, with the AI refusal in front of the licence checks. Everything
-- 0019 asked for stays: a displayed row still needs an approved licence, a named
-- verifier, a date and a reason that names the licence family.
CREATE OR REPLACE FUNCTION public.media_display_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_type text;
  v_family text;
BEGIN
  IF NEW.display_status IS DISTINCT FROM 'displayed' THEN
    RETURN NEW;
  END IF;

  IF public.media_asset_is_ai_generated(NEW.storage_key) THEN
    RAISE EXCEPTION 'media asset %: an AI-generated picture cannot be displayed (owner decision 2026-12-16, order 058 WP59)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.display_verified_by IS NULL OR NEW.display_verified_at IS NULL
     OR NEW.display_reason IS NULL OR btrim(NEW.display_reason) = '' THEN
    RAISE EXCEPTION 'media asset %: display_status displayed needs display_verified_by, display_verified_at and display_reason', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.license_id IS NULL THEN
    RAISE EXCEPTION 'media asset %: display_status displayed needs a licence', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT license_type INTO v_type FROM public.asset_licenses WHERE id = NEW.license_id;
  IF v_type IS NULL THEN
    RAISE EXCEPTION 'media asset %: licence % does not exist', NEW.id, NEW.license_id
      USING ERRCODE = 'check_violation';
  END IF;

  v_family := public.image_licence_family(v_type);
  IF v_family IS NULL THEN
    RAISE EXCEPTION 'media asset %: licence type % is not CC0, CC-BY, Pexels License, Unsplash License, OWNER-GENERATED, PROJECT-GENERATED or PUBLIC-DOMAIN', NEW.id, v_type
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT public.license_is_approved(NEW.license_id) THEN
    RAISE EXCEPTION 'media asset %: licence % is not approved (verified_by, verified_at, evidence and commercial use are all required)', NEW.id, NEW.license_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF position(lower(v_family) in lower(NEW.display_reason)) = 0 THEN
    RAISE EXCEPTION 'media asset %: display_reason must name the licence (%)', NEW.id, v_family
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END $$;

-- ---------- 3. the check ----------
-- A database that still shows a generated picture does not get this migration
-- applied: the operator sees the asset and decides, rather than the migration
-- reporting success over a page that contradicts it.
DO $$
DECLARE
  v_bad integer;
  v_keys text;
BEGIN
  SELECT count(*), string_agg(storage_key, ', ' ORDER BY storage_key)
    INTO v_bad, v_keys
    FROM media_assets
   WHERE display_status = 'displayed'
     AND public.media_asset_is_ai_generated(storage_key);

  IF v_bad > 0 THEN
    RAISE EXCEPTION 'media_assets: % AI-generated asset(s) are still displayed (%); this migration refuses to apply over them', v_bad, v_keys
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

-- Down Migration
-- The guard goes back to 0019's definition, the helper is dropped, and the rows
-- return to the state order 022 left them in: draft, not displayed, with the note
-- that recorded the pending decision. The registry
-- (apps/web/src/data/image-display.json) is the configuration the seed writes
-- from, so it is the registry that has to agree with this state afterwards.
CREATE OR REPLACE FUNCTION public.media_display_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_type text;
  v_family text;
BEGIN
  IF NEW.display_status IS DISTINCT FROM 'displayed' THEN
    RETURN NEW;
  END IF;

  IF NEW.display_verified_by IS NULL OR NEW.display_verified_at IS NULL
     OR NEW.display_reason IS NULL OR btrim(NEW.display_reason) = '' THEN
    RAISE EXCEPTION 'media asset %: display_status displayed needs display_verified_by, display_verified_at and display_reason', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.license_id IS NULL THEN
    RAISE EXCEPTION 'media asset %: display_status displayed needs a licence', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT license_type INTO v_type FROM public.asset_licenses WHERE id = NEW.license_id;
  IF v_type IS NULL THEN
    RAISE EXCEPTION 'media asset %: licence % does not exist', NEW.id, NEW.license_id
      USING ERRCODE = 'check_violation';
  END IF;

  v_family := public.image_licence_family(v_type);
  IF v_family IS NULL THEN
    RAISE EXCEPTION 'media asset %: licence type % is not CC0, CC-BY, Pexels License, Unsplash License, OWNER-GENERATED, PROJECT-GENERATED or PUBLIC-DOMAIN', NEW.id, v_type
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT public.license_is_approved(NEW.license_id) THEN
    RAISE EXCEPTION 'media asset %: licence % is not approved (verified_by, verified_at, evidence and commercial use are all required)', NEW.id, NEW.license_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF position(lower(v_family) in lower(NEW.display_reason)) = 0 THEN
    RAISE EXCEPTION 'media asset %: display_reason must name the licence (%)', NEW.id, v_family
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END $$;

UPDATE media_assets
SET status = 'draft',
    display_status = 'not_displayed',
    display_verified_by = NULL,
    display_verified_at = NULL,
    display_reason = 'AI-generated, pending owner decision (8 decisions)',
    display_note = 'AI-generated, pending owner decision (8 decisions)',
    updated_at = now()
WHERE public.media_asset_is_ai_generated(storage_key);

DROP FUNCTION IF EXISTS public.media_asset_is_ai_generated(text);

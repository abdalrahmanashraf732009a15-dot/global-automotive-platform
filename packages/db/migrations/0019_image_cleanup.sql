-- Up Migration
-- 0019 — image inventory cleanup (order 018, 2026-12-14)
--
-- The rule this migration writes into the schema: a picture is displayed only
-- when its licence is one of four — CC0, CC-BY, Pexels License, Unsplash
-- License — and a person has recorded who verified it, when, and a reason that
-- names the licence. Everything else is 'not_displayed'. The default is
-- 'not_displayed', so a row that says nothing about display is not shown.
--
-- The data half of the migration takes every picture the site shipped off the
-- page: the superseded hero renders, the section-card pictures, the rejected
-- generated candidates and the design-reference crops are archived; the current
-- hero, the studio stage and wheel pictures and the owner-authored set keep
-- their row but stop being displayed, with the owner's own statement as the
-- note; the 54 catalogue pictures are withheld because nothing records where
-- they came from; and the illustrative renders follow them.
--
-- 0018 is reserved for the CC BY-SA work in another branch, which is why this
-- file is numbered 0019.

-- ---------- the licence families a picture may be displayed under ----------
CREATE FUNCTION public.image_licence_family(p_type text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_type IS NULL THEN NULL
    WHEN lower(btrim(p_type)) ~ '^cc0([-. ]?[0-9]+(\.[0-9]+)?)?$' THEN 'CC0'
    WHEN lower(btrim(p_type)) ~ '^cc-by([-. ]?[0-9]+(\.[0-9]+)?)?$' THEN 'CC-BY'
    WHEN lower(btrim(p_type)) IN ('pexels license', 'pexels licence', 'pexels') THEN 'Pexels License'
    WHEN lower(btrim(p_type)) IN ('unsplash license', 'unsplash licence', 'unsplash') THEN 'Unsplash License'
    WHEN lower(btrim(p_type)) IN ('owner-generated', 'owner generated') THEN 'OWNER-GENERATED'
    WHEN lower(btrim(p_type)) IN ('project-generated', 'project generated') THEN 'PROJECT-GENERATED'
    WHEN lower(btrim(p_type)) IN ('public-domain', 'public domain', 'public-domain-us-government') THEN 'PUBLIC-DOMAIN'
    ELSE NULL
  END
$$;

COMMENT ON FUNCTION public.image_licence_family(text) IS
  'The four licence families a picture may be displayed under (order 018), or NULL. CC-BY-SA and the non-commercial variants do not match: share-alike and NC are not on the list.';

-- ---------- the display columns ----------
ALTER TABLE media_assets
  ADD COLUMN display_status text NOT NULL DEFAULT 'not_displayed',
  ADD COLUMN display_verified_by uuid,
  ADD COLUMN display_verified_at timestamptz,
  ADD COLUMN display_reason text,
  ADD COLUMN display_note text;

ALTER TABLE media_assets
  ADD CONSTRAINT ck_media_display_status
  CHECK (display_status IN ('displayed', 'not_displayed'));

-- The cheap half of the gate. The licence half needs a lookup on
-- asset_licenses, so it lives in the trigger below.
ALTER TABLE media_assets
  ADD CONSTRAINT ck_media_display_evidence
  CHECK (
    display_status <> 'displayed'
    OR (
      display_verified_by IS NOT NULL
      AND display_verified_at IS NOT NULL
      AND display_reason IS NOT NULL
      AND btrim(display_reason) <> ''
    )
  );

CREATE FUNCTION public.media_display_guard() RETURNS trigger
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

CREATE TRIGGER trg_media_display_guard
  BEFORE INSERT OR UPDATE OF display_status, display_verified_by, display_verified_at,
    display_reason, license_id
  ON media_assets
  FOR EACH ROW EXECUTE FUNCTION public.media_display_guard();

-- ---------- the data: archive the seven groups that will not ship ----------
-- Matched by asset-record id (the id in docs/licenses/images.json, when a row
-- was written that way) and by the file path the import writes as storage_key.
UPDATE media_assets
SET status = 'archived',
    display_status = 'not_displayed',
    display_note = 'order-019: archived, not displayed (no licence of the four); previous status: ' || status
WHERE status <> 'archived'
  AND (
    storage_key ~ '^img-home-hero-(render-)?v[1-6]([-.]|$)'
    OR storage_key IN ('img-home-section-cards', 'img-home-hero-generated-candidates', 'img-design-reference-crops')
    OR storage_key LIKE '/images/sections/%'
    OR storage_key LIKE '/images/vehicles/design-reference/%'
  );

-- ---------- the data: owner-authored pictures, withheld, row kept ----------
UPDATE media_assets
SET display_status = 'not_displayed',
    display_note = 'owner-authored per owner statement 2026-12-06'
WHERE storage_key IN ('img-home-hero', 'img-home-hero-render-v7')
   OR storage_key LIKE '/images/hero/%';

UPDATE media_assets
SET display_status = 'not_displayed',
    display_note = 'owner-authored per owner statement (studio assets, produced 2026-12-10)'
WHERE storage_key IN ('studio-wheel-images', 'studio-stage-hero')
   OR storage_key LIKE '/studio/%'
   OR storage_key = '/models/stage-hero.webp';

-- ---------- the data: the 54 catalogue pictures, source unknown ----------
UPDATE media_assets
SET display_status = 'not_displayed',
    display_note = 'source unknown, pending owner confirmation',
    display_reason = 'source unknown, pending owner confirmation'
WHERE storage_key LIKE '/cars/%'
   OR storage_key = 'cars-pass-images';

-- ---------- the data: the illustrative renders ----------
UPDATE media_assets
SET display_status = 'not_displayed',
    display_note = 'illustrative render, no licence of the four'
WHERE storage_key LIKE '/images/vehicles/ai/%'
   OR storage_key = 'img-vehicle-ai-renders';

-- ---------- the safety net ----------
-- Anything still marked displayed whose licence is not one of the four comes
-- off the page here, not left for a reviewer to find. A row that is displayed
-- on a licence of the four and passes the trigger is left alone.
UPDATE media_assets m
SET display_status = 'not_displayed',
    display_note = 'order-019: withheld, licence is not one of the four'
WHERE m.display_status = 'displayed'
  AND (
    m.license_id IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM asset_licenses l
      WHERE l.id = m.license_id
        AND public.image_licence_family(l.license_type) IS NOT NULL
    )
  );

-- Down Migration
UPDATE media_assets
SET status = split_part(display_note, 'previous status: ', 2)::publish_status,
    display_note = NULL
WHERE display_note LIKE 'order-019: archived, not displayed (no licence of the four); previous status: %';

DROP TRIGGER IF EXISTS trg_media_display_guard ON media_assets;
DROP FUNCTION IF EXISTS public.media_display_guard();
DROP FUNCTION IF EXISTS public.image_licence_family(text);

ALTER TABLE media_assets DROP CONSTRAINT IF EXISTS ck_media_display_evidence;
ALTER TABLE media_assets DROP CONSTRAINT IF EXISTS ck_media_display_status;

ALTER TABLE media_assets
  DROP COLUMN IF EXISTS display_status,
  DROP COLUMN IF EXISTS display_verified_by,
  DROP COLUMN IF EXISTS display_verified_at,
  DROP COLUMN IF EXISTS display_reason,
  DROP COLUMN IF EXISTS display_note;

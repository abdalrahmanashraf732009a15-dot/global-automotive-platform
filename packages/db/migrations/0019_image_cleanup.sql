-- Up Migration
-- 0019 — image inventory cleanup (order 018, 2026-12-14)
--
-- The rule this migration writes into the schema: a picture is displayed only
-- when its licence is one of seven — CC0, CC-BY, Pexels License, Unsplash
-- License, OWNER-GENERATED, PROJECT-GENERATED, PUBLIC-DOMAIN — and a person has
-- recorded who verified it, when, and a reason that names the licence. Everything else is 'not_displayed'. The default is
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
    WHEN replace(lower(btrim(p_type)), '_', '-') ~ '^cc0([-. ]?[0-9]+(\.[0-9]+)?)?$' THEN 'CC0'
    WHEN replace(lower(btrim(p_type)), '_', '-') ~ '^cc-by([-. ]?[0-9]+(\.[0-9]+)?)?$' THEN 'CC-BY'
    WHEN replace(lower(btrim(p_type)), '_', '-') IN ('pexels license', 'pexels licence', 'pexels') THEN 'Pexels License'
    WHEN replace(lower(btrim(p_type)), '_', '-') IN ('unsplash license', 'unsplash licence', 'unsplash') THEN 'Unsplash License'
    WHEN replace(lower(btrim(p_type)), '_', '-') IN ('owner-generated', 'owner generated') THEN 'OWNER-GENERATED'
    WHEN replace(lower(btrim(p_type)), '_', '-') IN ('project-generated', 'project generated') THEN 'PROJECT-GENERATED'
    WHEN replace(lower(btrim(p_type)), '_', '-') IN ('public-domain', 'public domain', 'public-domain-us-government') THEN 'PUBLIC-DOMAIN'
    ELSE NULL
  END
$$;

COMMENT ON FUNCTION public.image_licence_family(text) IS
  'The seven licence families a picture may be displayed under (order 018, extended 2026-12-14 and by order 022), or NULL. CC-BY-SA and the non-commercial variants do not match: share-alike and NC are not on the list.';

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

-- ---------- the file rows: what the catalogue import staged ----------
-- A file row is one picture file. The decisions below are order 018's for the
-- files the site used to ship, kept because a database that already ran the
-- import holds these rows. A file row is never displayed: the page asks about an
-- asset record, and the record's own row is written further down.
UPDATE media_assets
SET status = 'archived',
    display_status = 'not_displayed',
    display_note = 'order-019: archived, not displayed (no licence of the seven); previous status: ' || status
WHERE status <> 'archived'
  AND (
    storage_key LIKE '/images/sections/%'
    OR storage_key LIKE '/images/vehicles/design-reference/%'
  );

UPDATE media_assets
SET display_status = 'not_displayed',
    display_note = 'owner-authored per owner statement 2026-12-06'
WHERE storage_key LIKE '/images/hero/%';

UPDATE media_assets
SET display_status = 'not_displayed',
    display_note = 'owner-authored per owner statement (studio assets, produced 2026-12-10)'
WHERE storage_key LIKE '/studio/%'
   OR storage_key = '/models/stage-hero.webp';

UPDATE media_assets
SET display_status = 'not_displayed',
    display_note = 'source unknown, pending owner confirmation',
    display_reason = 'source unknown, pending owner confirmation'
WHERE storage_key LIKE '/cars/%';

UPDATE media_assets
SET display_status = 'not_displayed',
    display_note = 'illustrative render, no licence of the seven'
WHERE storage_key LIKE '/images/vehicles/ai/%';

-- ---------- the verifier ----------
-- `license_is_approved()` needs a `users.id` for the person who verified a
-- licence. The site has no accounts yet (registration is closed until stage 1),
-- so the owner's recorded decisions are attributed to one inert actor: status
-- `system-bootstrap@vision.internal`, status `pending`, no password, and it
-- cannot sign in. ADR-0022 records why it exists and that it is temporary; when
-- real accounts land a licence can point at the owner's own row and it can go.
INSERT INTO users (email) VALUES ('system-bootstrap@vision.internal')
ON CONFLICT (email) DO NOTHING;

-- ---------- one row per asset record, carrying its decision ----------
-- Order 027 (2026-12-15). The hero, the studio pictures, the AI renders and the
-- catalogue pictures had no `media_assets` row at all, so the UPDATE statements
-- above acted on nothing and the display rule lived only in a JSON file. Every
-- asset record in `apps/web/src/data/image-display.json` gets a row here, keyed
-- by the record's id, and the row carries the record's decision.
--
-- `byte_size` is the total of the record's files and `checksum_sha256` is the
-- SHA-256 of their digests in path order, measured on 2026-12-15. A record whose
-- files were all deleted keeps no bytes and the digest of nothing (the digest of
-- the empty input), rather than a row claiming a file it does not have.
--
-- These are the registry's decisions on that date. The seed re-measures the
-- files and re-asserts the registry on every run, and
-- `pnpm validate:image-registry` fails when the rows and the registry disagree,
-- so a decision that changes later changes in one place and is checked.
DO $$
DECLARE
  v_verifier uuid;
  v_asset record;
  v_media uuid;
  v_licence uuid;
BEGIN
  SELECT id INTO v_verifier FROM users WHERE email = 'system-bootstrap@vision.internal';
  FOR v_asset IN
    SELECT * FROM (VALUES
      ('img-home-hero-render-v3', 'image/jpeg', 597110, 'e51fc0a4f3bb6e16d2eadaf28ff23f1df6c54267937d9e0e3dadc30baebb861e', NULL, 'archived', 'not_displayed', 'superseded render, not shipped', NULL::timestamptz),
      ('img-home-hero-render-v2-superseded', 'image/jpeg', 597110, 'e51fc0a4f3bb6e16d2eadaf28ff23f1df6c54267937d9e0e3dadc30baebb861e', NULL, 'archived', 'not_displayed', 'superseded render, not shipped', NULL::timestamptz),
      ('img-home-hero-render-v1', 'image/jpeg', 597110, 'e51fc0a4f3bb6e16d2eadaf28ff23f1df6c54267937d9e0e3dadc30baebb861e', NULL, 'archived', 'not_displayed', 'superseded render, not shipped', NULL::timestamptz),
      ('img-home-hero', 'image/jpeg', 597110, 'e51fc0a4f3bb6e16d2eadaf28ff23f1df6c54267937d9e0e3dadc30baebb861e', NULL, 'draft', 'not_displayed', 'owner-authored per owner statement 2026-12-06', NULL::timestamptz),
      ('img-home-section-cards', 'image/jpeg', 89584, '98d82482c3d14d3e5d6569c817ed1ea12b22ed76c45427ea4d51e0e0ef8ee9cf', NULL, 'archived', 'not_displayed', 'owner-authored per owner statement 2026-12-06', NULL::timestamptz),
      ('img-home-hero-generated-candidates', 'application/octet-stream', 0, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', NULL, 'archived', 'not_displayed', 'rejected by the owner, never shipped', NULL::timestamptz),
      ('img-design-reference-crops', 'application/octet-stream', 0, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', NULL, 'archived', 'not_displayed', 'design reference, never shipped', NULL::timestamptz),
      ('img-vehicle-ai-renders', 'image/jpeg', 585871, 'f3c0afd3a68cd348ab75a1dd7ae56499cd5f56589f52343781bdfc2a109e2827', NULL, 'draft', 'not_displayed', 'AI-generated, pending owner decision (8 decisions)', NULL::timestamptz),
      ('studio-stage-hero', 'image/webp', 196270, '5394ae4af2a68019a28802259909a3d25f111f522cc8c91d23e4fbcc2ffffc69', 'project_generated', 'draft', 'displayed', 'PROJECT-GENERATED: the prompt that produced it is recorded in docs/licenses/images.json (asset studio-stage-hero, producedAt 2026-12-10); no third-party image, no marque.', '2026-12-14'::timestamptz),
      ('cars-pass-images', 'image/jpeg', 13260694, '84e9ec2669f813686949e4d6fa5c302854c2939118e3d6aeb33bed0b1da5557a', NULL, 'draft', 'not_displayed', 'source unknown, pending owner confirmation', NULL::timestamptz),
      ('studio-wheel-images', 'image/webp', 89450, '8fc0bdddb7837ff039ac6967cb113903e8d826f826fcba2ca58ac6898801e518', 'project_generated', 'draft', 'displayed', 'PROJECT-GENERATED: the prompt that produced the three wheel cards and the avatar is recorded in docs/licenses/images.json (asset studio-wheel-images, producedAt 2026-12-10).', '2026-12-14'::timestamptz),
      ('img-home-hero-render-v4', 'image/jpeg', 597110, 'e51fc0a4f3bb6e16d2eadaf28ff23f1df6c54267937d9e0e3dadc30baebb861e', NULL, 'archived', 'not_displayed', 'superseded render, not shipped', NULL::timestamptz),
      ('img-home-hero-render-v5', 'image/jpeg', 597110, 'e51fc0a4f3bb6e16d2eadaf28ff23f1df6c54267937d9e0e3dadc30baebb861e', NULL, 'archived', 'not_displayed', 'superseded render, not shipped', NULL::timestamptz),
      ('img-home-hero-render-v6', 'image/jpeg', 597110, 'e51fc0a4f3bb6e16d2eadaf28ff23f1df6c54267937d9e0e3dadc30baebb861e', NULL, 'archived', 'not_displayed', 'superseded render, not shipped', NULL::timestamptz),
      ('img-home-hero-render-v7', 'image/jpeg', 597110, 'e51fc0a4f3bb6e16d2eadaf28ff23f1df6c54267937d9e0e3dadc30baebb861e', 'owner_generated', 'draft', 'displayed', 'OWNER-GENERATED: owner-authored per owner statement 2026-12-06 (the hero images are the owner''s own production; frame supplied 2026-12-10 02:46 Cairo)', '2026-12-14'::timestamptz),
      ('map-world-ne-110m', 'image/svg+xml', 126657, 'a0ba62ea2d1488fdde3325992ed426dda2a60bdc707874c237b0c6ac7d7d3ee0', 'public-domain', 'draft', 'not_displayed', 'PUBLIC-DOMAIN: Natural Earth 110m, public domain (docs/licenses/images.json). Withheld from the page by order 028 (2026-12-15): the three displayed records are the hero frame, the studio stage and the studio wheels.', '2026-12-14'::timestamptz)
    ) AS t(asset_id, mime, bytes, digest, licence_type, status, display_status, reason, verified_at)
  LOOP
    INSERT INTO media_assets (storage_key, mime_type, byte_size, checksum_sha256, status, display_note)
    VALUES (v_asset.asset_id, v_asset.mime, v_asset.bytes, v_asset.digest,
            v_asset.status::publish_status, v_asset.reason)
    ON CONFLICT (storage_key) DO NOTHING;

    SELECT id INTO v_media FROM media_assets WHERE storage_key = v_asset.asset_id;

    v_licence := NULL;
    IF v_asset.licence_type IS NOT NULL THEN
      SELECT id INTO v_licence FROM asset_licenses
       WHERE source_name = 'image-registry:' || v_asset.asset_id LIMIT 1;
      IF v_licence IS NULL THEN
        INSERT INTO asset_licenses
          (license_type, source_url, source_name, commercial_use_allowed,
           modification_allowed, attribution_required, evidence_media_asset_id, notes)
        VALUES (v_asset.licence_type, 'repo:docs/licenses/images.json',
                'image-registry:' || v_asset.asset_id, true, true, false, v_media, v_asset.reason)
        RETURNING id INTO v_licence;
        -- The approval goes through the one door the schema allows (0012): a
        -- write of verification_status = 'verified' straight into the row is
        -- refused, and the approval needs a named actor and a confidence. The
        -- actor is the inert verifier above; the confidence is 100 because the
        -- licence is the owner's own decision about his own or the project's own
        -- picture, or a public-domain fact, not a judgement about someone else's
        -- terms.
        PERFORM public.fn_approve_verified('asset_licenses', v_licence, 100, v_verifier, v_asset.reason);
      END IF;
    END IF;

    UPDATE media_assets
       SET license_id = v_licence,
           display_status = v_asset.display_status,
           display_reason = v_asset.reason,
           display_verified_by = CASE WHEN v_asset.display_status = 'displayed' THEN v_verifier END,
           display_verified_at = CASE WHEN v_asset.display_status = 'displayed' THEN v_asset.verified_at END,
           display_note = v_asset.reason,
           updated_at = now()
     WHERE id = v_media;
  END LOOP;
END $$;

-- ---------- the safety net ----------
-- Anything still marked displayed whose licence is not one of the seven comes
-- off the page here, not left for a reviewer to find. A row that is displayed
-- on a licence of the seven and passes the trigger is left alone.
UPDATE media_assets m
SET display_status = 'not_displayed',
    display_note = 'order-019: withheld, licence is not one of the seven'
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
-- The rows, the licences and the actor this migration created go back with it.
-- The display columns are cleared first: the guard refuses a row that is still
-- displayed while its licence is being removed.
UPDATE media_assets
SET display_status = 'not_displayed',
    display_verified_by = NULL,
    display_verified_at = NULL
WHERE storage_key IN (
    'img-home-hero-render-v3',
    'img-home-hero-render-v2-superseded',
    'img-home-hero-render-v1',
    'img-home-hero',
    'img-home-section-cards',
    'img-home-hero-generated-candidates',
    'img-design-reference-crops',
    'img-vehicle-ai-renders',
    'studio-stage-hero',
    'cars-pass-images',
    'studio-wheel-images',
    'img-home-hero-render-v4',
    'img-home-hero-render-v5',
    'img-home-hero-render-v6',
    'img-home-hero-render-v7',
    'map-world-ne-110m');
UPDATE media_assets SET license_id = NULL WHERE storage_key IN (
    'img-home-hero-render-v3',
    'img-home-hero-render-v2-superseded',
    'img-home-hero-render-v1',
    'img-home-hero',
    'img-home-section-cards',
    'img-home-hero-generated-candidates',
    'img-design-reference-crops',
    'img-vehicle-ai-renders',
    'studio-stage-hero',
    'cars-pass-images',
    'studio-wheel-images',
    'img-home-hero-render-v4',
    'img-home-hero-render-v5',
    'img-home-hero-render-v6',
    'img-home-hero-render-v7',
    'map-world-ne-110m');
DELETE FROM asset_licenses WHERE source_name LIKE 'image-registry:%';
DELETE FROM media_assets WHERE storage_key IN (
    'img-home-hero-render-v3',
    'img-home-hero-render-v2-superseded',
    'img-home-hero-render-v1',
    'img-home-hero',
    'img-home-section-cards',
    'img-home-hero-generated-candidates',
    'img-design-reference-crops',
    'img-vehicle-ai-renders',
    'studio-stage-hero',
    'cars-pass-images',
    'studio-wheel-images',
    'img-home-hero-render-v4',
    'img-home-hero-render-v5',
    'img-home-hero-render-v6',
    'img-home-hero-render-v7',
    'map-world-ne-110m');
DELETE FROM users
 WHERE email = 'system-bootstrap@vision.internal'
   AND NOT EXISTS (SELECT 1 FROM asset_licenses WHERE verified_by = users.id);

UPDATE media_assets
SET status = split_part(display_note, 'previous status: ', 2)::publish_status,
    display_note = NULL
WHERE display_note LIKE 'order-019: archived, not displayed (no licence of the seven); previous status: %';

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

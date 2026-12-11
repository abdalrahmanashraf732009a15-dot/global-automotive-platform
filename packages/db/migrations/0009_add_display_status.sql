-- Up Migration
-- ---------------------------------------------------------------------------
-- Whether a picture may be shown is a different question from what its licence
-- allows, and until now one column answered both. A picture appeared when its
-- row said published and its licence said approved, so the only way to keep a
-- picture off the page was to unpublish it or to withdraw the licence record.
-- The owner's order of 11 December 2026 splits the two: the licence record keeps
-- saying what the file is and what it may be used for, and a new display status
-- says whether the catalogue shows it today.
--
-- Three states, because "off the page" has two reasons that must stay apart:
--   not_displayed  nobody has decided yet (the default: no picture shows)
--   displayed      the catalogue shows it
--   withheld       someone decided against showing it
--
-- `displayed` has to say why, in words, so a later reader can see who decided
-- and on what grounds; every other state may leave the reason empty. The rule is
-- a CHECK, not a convention, because a display decision without a stated reason
-- is exactly what this column exists to prevent.
--
-- Every row takes the default, so nothing changes on the page and no picture is
-- shown through this column yet. No row is backfilled, no licence record and no
-- media file is touched, and no existing status is reinterpreted.
-- ---------------------------------------------------------------------------
CREATE TYPE image_display_status AS ENUM ('not_displayed', 'displayed', 'withheld');

ALTER TABLE vehicle_images
  ADD COLUMN display_status image_display_status NOT NULL DEFAULT 'not_displayed',
  ADD COLUMN display_status_reason text,
  ADD COLUMN display_status_updated_at timestamptz NOT NULL DEFAULT (now()),
  ADD COLUMN display_status_updated_by text;

ALTER TABLE vehicle_images
  ADD CONSTRAINT ck_vehicle_images_displayed_reason CHECK (
    display_status <> 'displayed'
    OR (display_status_reason IS NOT NULL AND btrim(display_status_reason) <> '')
  );

-- The serving query asks for the displayed rows only, so the index holds only
-- those. With every row on not_displayed it is empty, which is the honest size.
CREATE INDEX ix_vehicle_images_displayed
  ON vehicle_images (display_status)
  WHERE display_status = 'displayed';

CREATE TABLE vehicle_images_display_audit (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  vehicle_image_id uuid NOT NULL REFERENCES vehicle_images (id) ON DELETE CASCADE,
  old_status image_display_status,
  new_status image_display_status NOT NULL,
  reason text,
  actor text NOT NULL,
  at timestamptz NOT NULL DEFAULT (now())
);

-- One picture's history, newest first: the read the audit table exists for.
CREATE INDEX ix_vimg_display_audit_image_at
  ON vehicle_images_display_audit (vehicle_image_id, at DESC);

COMMENT ON COLUMN vehicle_images.display_status IS
  'Whether the catalogue shows this picture. Separate from status (is the row published) and from license_id (what the file may be used for).';
COMMENT ON COLUMN vehicle_images.display_status_reason IS
  'Why the display decision was made. Required when display_status = displayed.';
COMMENT ON TABLE vehicle_images_display_audit IS
  'One row per display-status decision: old state, new state, the stated reason and who made it. Rows disappear with the picture they describe.';

-- Down Migration
-- Drops the display axis and everything that hangs off it. The audit history goes
-- with the columns it explains; the pictures, their licences and their files are
-- not touched, and vehicle_images returns to the shape migration 0001 gave it.
DROP TABLE IF EXISTS vehicle_images_display_audit;
DROP INDEX IF EXISTS ix_vehicle_images_displayed;
ALTER TABLE vehicle_images DROP CONSTRAINT IF EXISTS ck_vehicle_images_displayed_reason;
ALTER TABLE vehicle_images
  DROP COLUMN IF EXISTS display_status_updated_by,
  DROP COLUMN IF EXISTS display_status_updated_at,
  DROP COLUMN IF EXISTS display_status_reason,
  DROP COLUMN IF EXISTS display_status;
DROP TYPE IF EXISTS image_display_status;

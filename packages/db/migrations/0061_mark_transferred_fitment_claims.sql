-- Up Migration
-- ---------------------------------------------------------------------------
-- 0061 - mark the 9,521 transferred fitment claims as reference-only.
--
-- 0058 added `compatibility_records.is_reference_only` (default false) and
-- `part_fitments.is_reference_only`, and the marketplace API already excludes
-- reference-only rows from buyer search, trust ranking, offer detail and the
-- review trust upgrade. What 0058 did not do is mark the rows that were
-- already there: the claims transferred from the two manufacturer catalogues
-- in scripts/parts/feeds (NGK 2026-2027: 7,260 claims; ATE drum brakes 2026:
-- 2,261 claims; 7,260 + 2,261 = 9,521). Left at the default, an unverified
-- transferred claim was indistinguishable from any other unverified row.
--
-- This migration marks exactly those claims, identified by provenance, not by
-- a hard-coded count: a row whose own `source_url` is a page of one of the two
-- catalogue PDFs, or whose `source_id` is the registered `data_sources` row
-- for one of them (the URLs registered in scripts/parts/provenance.ts under
-- 'ngk-catalogue-2026' and 'ate-drum-brakes-2026'). A database where some
-- claims never resolved to a catalogue vehicle (the compatibility builder
-- reports those instead of inventing a vehicle) simply marks the rows it
-- holds; the feed count is not asserted against the table.
--
-- Safety bounds:
--   * Only rows that are not `verified` are marked. A claim a reviewer has
--     already approved through fn_approve_verified is a verified fitment and
--     keeps standing as one; this migration never demotes it.
--   * The 979 draft catalogue parts in `products` are not touched at all:
--     only `compatibility_records` rows are updated, and only the flag (plus
--     `updated_at`) changes.
--   * Dealer fitments in `part_fitments` are not touched either: no pipeline
--     writes transferred claims there, and 0058 already constrains a
--     reference-only dealer fitment to `dealer_claim` trust while the API
--     filters it out of search and detail.
--   * Idempotent: every statement is safe to re-run. The UPDATE only touches
--     rows not yet marked, so a second run marks nothing.
--
-- The invariant is then held by the schema, not by convention:
-- `ck_compat_reference_not_verified` refuses a row that is both
-- reference-only and verified, so a transferred claim can never be presented
-- as a guaranteed fitment. The one legitimate way out of reference-only is a
-- reviewer's approval: verification can only be written through
-- fn_approve_verified (0012), and the trigger below clears the flag in that
-- same update, so approval ends the reference-only state explicitly instead
-- of leaving a verified row still flagged (or failing on the CHECK).
-- scripts/parts/compatibility-builder.ts now also writes new transferred
-- claims with the flag set, and scripts/parts/mark-transferred-fitments.ts
-- re-applies this same marking on demand (dry-run by default).
-- ---------------------------------------------------------------------------

-- 0058 added the column; IF NOT EXISTS keeps this file re-runnable on a
-- database where it is already present.
ALTER TABLE compatibility_records
  ADD COLUMN IF NOT EXISTS is_reference_only boolean NOT NULL DEFAULT false;

-- Mark the transferred NGK + ATE claims. starts_with, not LIKE: the catalogue
-- file names contain underscores, which LIKE would read as wildcards.
UPDATE compatibility_records cr
   SET is_reference_only = true,
       updated_at = now()
 WHERE NOT cr.is_reference_only
   AND cr.verification_status <> 'verified'
   AND (
     starts_with(cr.source_url,
       'https://www.ngkntk.com/fileadmin/general_content_all_countries/catalogues/2026/ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf')
     OR starts_with(cr.source_url,
       'https://www.ate-brakes.com/media/6559/catalogue-ate-drum-brakes-trommelbremsen-2026.pdf')
     OR cr.source_id IN (
       SELECT ds.id FROM data_sources ds
        WHERE ds.url IN (
          'https://www.ngkntk.com/fileadmin/general_content_all_countries/catalogues/2026/ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf',
          'https://www.ate-brakes.com/media/6559/catalogue-ate-drum-brakes-trommelbremsen-2026.pdf'
        )
     )
   );

COMMENT ON COLUMN compatibility_records.is_reference_only IS
  'True for transferred/unverified claims (the 9,521 NGK/ATE catalogue claims) kept as reference and suggestions only; never shown as a verified or guaranteed fitment. Cleared only when a reviewer verifies the row through fn_approve_verified.';

-- A reference-only claim is by definition not verified. Added through a DO
-- block so re-running this file does not fail on the existing constraint.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'ck_compat_reference_not_verified'
       AND conrelid = 'compatibility_records'::regclass
  ) THEN
    ALTER TABLE compatibility_records
      ADD CONSTRAINT ck_compat_reference_not_verified
      CHECK (NOT is_reference_only OR verification_status <> 'verified');
  END IF;
END $$;

-- Approval is the explicit end of reference-only. Direct writes of
-- 'verified' are refused by vdv_require_approval (0012), so this only ever
-- fires inside fn_approve_verified's update.
CREATE OR REPLACE FUNCTION compat_reference_clears_on_verify() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.verification_status <> 'verified'
     AND NEW.verification_status = 'verified'
     AND NEW.is_reference_only THEN
    NEW.is_reference_only := false;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_compat_reference_clears_on_verify ON compatibility_records;
CREATE TRIGGER trg_compat_reference_clears_on_verify
  BEFORE UPDATE OF verification_status ON compatibility_records
  FOR EACH ROW EXECUTE FUNCTION compat_reference_clears_on_verify();

-- Reference rows are looked up to be excluded/suggested; guaranteed fitments
-- are the verified, non-reference rows.
CREATE INDEX IF NOT EXISTS ix_compat_reference_only
  ON compatibility_records (product_id) WHERE is_reference_only;
CREATE INDEX IF NOT EXISTS ix_compat_verified_not_reference
  ON compatibility_records (product_id)
  WHERE verification_status = 'verified' AND NOT is_reference_only;

-- Down Migration
-- The marking itself is a data correction and is deliberately not undone:
-- un-marking would present transferred, unverified claims as ordinary rows
-- again. Only the schema guards this migration added are removed; the
-- is_reference_only column belongs to 0058 and stays.
DROP INDEX IF EXISTS ix_compat_verified_not_reference;
DROP INDEX IF EXISTS ix_compat_reference_only;
DROP TRIGGER IF EXISTS trg_compat_reference_clears_on_verify ON compatibility_records;
DROP FUNCTION IF EXISTS compat_reference_clears_on_verify();
ALTER TABLE compatibility_records
  DROP CONSTRAINT IF EXISTS ck_compat_reference_not_verified;

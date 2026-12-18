-- Up Migration
-- 0024 — provenance columns on `manufacturers` (order 046 §6, 2026-12-15)
--
-- Why the source moves onto the row:
--
-- WP19 wrote every make NHTSA vPIC publishes into `manufacturers` with the source
-- recorded in `audit_logs`, one row per created manufacturer, because the table had
-- no `source_id` column: 0010 added one only to the seven tables that carry facts.
-- A source that lives only in a side table cannot be joined, cannot be indexed and
-- cannot be enforced — a row written by any other writer (the seed, the car-list
-- ingestion, a test) has no provenance at all, and nothing on `manufacturers` says
-- whether a row has been checked. This migration puts both columns on the row and
-- copies what `audit_logs` already records into them.
--
-- The data half is a copy, not a move. Every `audit_logs` row stays where it is,
-- append-only, and the vPIC make id and the spelling vPIC published — which have
-- nowhere else to live — stay the identity record `validate-all.ts` reads there.
-- Nothing is invented: a manufacturer whose provenance row names no source, or
-- names a `data_sources` row that does not exist, keeps `source_id` NULL, and the
-- migration's NOTICE counts it. `verification_status` starts `unverified` on every
-- row, which is the level WP19 recorded; this migration marks nothing verified.
--
-- Why not `fn_approve_verified`: that function and its `vdv_require_approval` guard
-- (0012) are scoped to the seven fact tables whose rows are scored and shown as
-- facts — `asset_licenses`, `engine_configurations`, `vehicle_configurations`,
-- `dimensions`, `vehicle_specifications`, `vehicle_slot_options`,
-- `compatibility_records`. `manufacturers` is not one of them: a manufacturer row is
-- an identity (a name and a slug from a registry), not a fact that a score is
-- computed from, and order 046 §6 asks for provenance, not for an approval route.
-- Extending the guard would mean rewriting a SECURITY DEFINER function another work
-- package owns and changing what the seven tables accept, so it is left to the work
-- package that owns 0012. The consequence is recorded rather than hidden: a direct
-- UPDATE can set `verification_status = 'verified'` on a manufacturer, the status
-- trigger below writes that change into `verification_audit` where it can be read,
-- and `validate-all.ts` fails on any row that claims anything other than
-- `unverified` until an approval route for this table is decided.

-- ---------- the columns ----------
ALTER TABLE manufacturers
  ADD COLUMN source_id uuid,
  ADD COLUMN verification_status verification_status NOT NULL DEFAULT 'unverified',
  ADD COLUMN verified_by uuid,
  ADD COLUMN verified_at timestamptz;

ALTER TABLE manufacturers
  ADD CONSTRAINT fk_manufacturers_source
  FOREIGN KEY (source_id) REFERENCES data_sources (id) DEFERRABLE INITIALLY IMMEDIATE;

-- The same shape as `ck_license_verified_fields`: a row may not say verified without
-- saying who verified it and when.
ALTER TABLE manufacturers
  ADD CONSTRAINT ck_manufacturers_verified_fields
  CHECK (
    verification_status <> 'verified'
    OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)
  );

CREATE INDEX ix_manufacturers_source_id ON manufacturers (source_id);
CREATE INDEX ix_manufacturers_verification_status ON manufacturers (verification_status);

-- The status trail the seven fact tables already carry (0010), so a later change to
-- this column is appended to `verification_audit` instead of overwriting the only
-- record of it. It reads `app.actor` and `app.reason` from the session, exactly as
-- the other tables do; a row inserted at the default writes nothing.
CREATE TRIGGER trg_manufacturers_verification_status_audit
  AFTER INSERT OR UPDATE OF verification_status ON manufacturers
  FOR EACH ROW EXECUTE FUNCTION verification_status_audit();

-- ---------- the backfill ----------
-- One provenance row per manufacturer is the source it was created with: the earliest
-- row whose `source_id` resolves to a `data_sources` row that exists. The uuid shape is
-- checked before the cast so a malformed provenance row is skipped instead of aborting
-- the migration; the join is what drops a source that was deleted underneath the row.
UPDATE manufacturers m
SET source_id = p.source_id
FROM (
  SELECT DISTINCT ON (a.entity_id)
         a.entity_id,
         (a.changes ->> 'source_id')::uuid AS source_id
  FROM audit_logs a
  JOIN data_sources s ON s.id::text = a.changes ->> 'source_id'
  WHERE a.entity_type = 'manufacturers'
    AND a.entity_id IS NOT NULL
    AND a.changes ->> 'source_id'
        ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ORDER BY a.entity_id, a.created_at, a.id
) p
WHERE m.id = p.entity_id
  AND m.source_id IS NULL;

-- The count is printed so the migration says out loud what it could not fill, instead
-- of leaving a silent NULL for someone to find later.
DO $$
DECLARE
  v_total integer;
  v_sourced integer;
BEGIN
  SELECT count(*) INTO v_total FROM manufacturers;
  SELECT count(*) INTO v_sourced FROM manufacturers WHERE source_id IS NOT NULL;
  RAISE NOTICE '0024: % manufacturer(s); % carry the source_id their provenance row names; % left without one (no provenance row, or a source that does not resolve)',
    v_total, v_sourced, v_total - v_sourced;
END $$;

-- Down Migration
-- The columns go; `audit_logs` is untouched, because every value copied above came from
-- it. A rollback therefore loses no provenance: each row keeps the source it was created
-- with, in the table it was created in, and `validate-all.ts` on the previous schema
-- reads it there again.
DROP TRIGGER IF EXISTS trg_manufacturers_verification_status_audit ON manufacturers;
DROP INDEX IF EXISTS ix_manufacturers_verification_status;
DROP INDEX IF EXISTS ix_manufacturers_source_id;
ALTER TABLE manufacturers DROP CONSTRAINT IF EXISTS ck_manufacturers_verified_fields;
ALTER TABLE manufacturers DROP CONSTRAINT IF EXISTS fk_manufacturers_source;
ALTER TABLE manufacturers
  DROP COLUMN IF EXISTS verified_at,
  DROP COLUMN IF EXISTS verified_by,
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS source_id;

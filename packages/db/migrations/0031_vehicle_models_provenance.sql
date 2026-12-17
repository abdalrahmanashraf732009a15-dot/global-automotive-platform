-- Up Migration
-- 0031 — provenance on `vehicle_models` (Egypt catalogue package, 2026-12-16)
--
-- Why the source moves onto the model row:
--
-- The models layer is the first thing the Egyptian catalogue writes, and the order
-- that asks for it asks for one thing on every row: the source it came from, at
-- `unverified`, with no row that has none. Until now a model could only record its
-- source in `audit_logs` (the seed and the NHTSA ingestion both do exactly that,
-- because 0010 added `source_id` to the seven fact tables and not to this one). A
-- source that lives only in a side table cannot be joined, cannot be indexed and
-- cannot be enforced, and a model written by any other writer has no provenance at
-- all. This migration puts the same two columns 0024 put on `manufacturers` onto
-- `vehicle_models`, so a model row can say where it came from.
--
-- Why the same shape as 0024/0026 rather than a new one:
--
--   - `verified` requires a reviewer and a date (`ck_vehicle_models_verified_fields`),
--     which is `ck_licence_verified_fields` and 0024's constraint verbatim.
--   - a level above `unverified` requires a source (`ck_vehicle_models_source_required`),
--     which is 0026's rule. `unverified` with no source stays allowed, because that
--     is what a row looks like before anyone recorded one — the seed's five cars and
--     the test rows are written that way.
--   - the status change is appended to `verification_audit` by the existing
--     `verification_status_audit()` function, so a later change to the level is not
--     the only record of it.
--
-- Nothing is marked verified here and no existing row is rewritten: every model row
-- keeps the level it had, which is `unverified` (the column default).

-- ---------- the columns ----------
ALTER TABLE vehicle_models
  ADD COLUMN source_id uuid,
  ADD COLUMN verification_status verification_status NOT NULL DEFAULT 'unverified',
  ADD COLUMN verified_by uuid REFERENCES users (id) DEFERRABLE INITIALLY IMMEDIATE,
  ADD COLUMN verified_at timestamptz;

ALTER TABLE vehicle_models
  ADD CONSTRAINT fk_vehicle_models_source
  FOREIGN KEY (source_id) REFERENCES data_sources (id) DEFERRABLE INITIALLY IMMEDIATE;

-- A row may not say verified without saying who verified it and when.
ALTER TABLE vehicle_models
  ADD CONSTRAINT ck_vehicle_models_verified_fields
  CHECK (
    verification_status <> 'verified'
    OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)
  );

-- A level above unverified is a claim about the row's source, so the row has to name one.
ALTER TABLE vehicle_models
  ADD CONSTRAINT ck_vehicle_models_source_required
  CHECK (verification_status = 'unverified' OR source_id IS NOT NULL);

CREATE INDEX ix_vehicle_models_source_id ON vehicle_models (source_id);
CREATE INDEX ix_vehicle_models_verification_status ON vehicle_models (verification_status);

CREATE TRIGGER trg_vehicle_models_verification_status_audit
  AFTER INSERT OR UPDATE OF verification_status ON vehicle_models
  FOR EACH ROW EXECUTE FUNCTION verification_status_audit();

COMMENT ON COLUMN vehicle_models.source_id IS
  'The source this model row came from (0031). NULL only on a row written before the column existed.';
COMMENT ON COLUMN vehicle_models.verification_status IS
  'unverified until a person records a check (0031). Every row the Egyptian catalogue writes starts here.';

-- Down Migration
DROP TRIGGER IF EXISTS trg_vehicle_models_verification_status_audit ON vehicle_models;
DROP INDEX IF EXISTS ix_vehicle_models_verification_status;
DROP INDEX IF EXISTS ix_vehicle_models_source_id;
ALTER TABLE vehicle_models DROP CONSTRAINT IF EXISTS ck_vehicle_models_source_required;
ALTER TABLE vehicle_models DROP CONSTRAINT IF EXISTS ck_vehicle_models_verified_fields;
ALTER TABLE vehicle_models DROP CONSTRAINT IF EXISTS fk_vehicle_models_source;
ALTER TABLE vehicle_models
  DROP COLUMN IF EXISTS verified_at,
  DROP COLUMN IF EXISTS verified_by,
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS source_id;

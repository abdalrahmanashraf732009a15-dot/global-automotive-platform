-- Up Migration
-- ---------------------------------------------------------------------------
-- 0010 - schema hardening for data verification.
--
-- Order of work, and why it is this order:
--   A. data_sources.url: check the data, then SET NOT NULL, then UNIQUE.
--   B. verified_by / verified_at on the four tables that lack them.
--   C. vehicle_slot_options gets an identity column of its own, plus source_id
--      and the two verification columns.
--   D. verification_audit, and the append-only protection on it.
--   E. The status trigger on the seven tables that carry verification_status.
--   F. The checks: two VALID, four NOT VALID, for the reason stated there.
--
-- This migration does NOT touch the 18 rows that already carry
-- verification_status = 'verified' with no verified_by and no verified_at. They
-- keep their level: demoting them, with one audit row each, is a separate piece
-- of work, not a schema migration. Because they keep it, the check that demands
-- attribution for a verified row is added NOT VALID on those four tables.
--
-- Measured on PostgreSQL 16.16 with 0001-0009 and the seed applied first:
--   data_sources 7 rows, 0 NULL url, 0 empty, 0 duplicate.
--   rows at 'verified' with no verified_by and no verified_at: 18
--   (engine_configurations 5, vehicle_configurations 5, dimensions 4,
--   vehicle_specifications 4). compatibility_records, asset_licenses and
--   vehicle_slot_options are empty.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- A. data_sources.url is required: a source with no URL cannot be cited.
--    The pre-check refuses the migration rather than guessing a value.
-- ---------------------------------------------------------------------------
DO $$
DECLARE bad integer;
BEGIN
  SELECT count(*) INTO bad FROM data_sources WHERE url IS NULL OR btrim(url) = '';
  IF bad > 0 THEN
    RAISE EXCEPTION 'data_sources.url: % row(s) have no URL; decide each row (derive it from asset_licenses.source_url where license_id is set, or delete the row) before this migration can apply', bad
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

ALTER TABLE data_sources ALTER COLUMN url SET NOT NULL;

-- One source, one row: two rows citing the same document make "which source
-- said this" ambiguous. Refused loudly if the data has duplicates.
DO $$
DECLARE dup integer;
BEGIN
  SELECT count(*) INTO dup FROM (
    SELECT url FROM data_sources GROUP BY url HAVING count(*) > 1
  ) d;
  IF dup > 0 THEN
    RAISE EXCEPTION 'data_sources.url: % URL(s) appear on more than one row; merge those rows before this migration can apply', dup
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

ALTER TABLE data_sources ADD CONSTRAINT uq_data_sources_url UNIQUE (url);

-- ---------------------------------------------------------------------------
-- B. The two verification columns on the four tables that lack them. Shape
--    copied from asset_licenses and compatibility_records: uuid with a FK to
--    users(id), and timestamptz. Nullable, because a row that is not verified
--    has nothing to record here.
-- ---------------------------------------------------------------------------
ALTER TABLE engine_configurations  ADD COLUMN verified_by uuid REFERENCES users(id) DEFERRABLE, ADD COLUMN verified_at timestamptz;
ALTER TABLE vehicle_configurations ADD COLUMN verified_by uuid REFERENCES users(id) DEFERRABLE, ADD COLUMN verified_at timestamptz;
ALTER TABLE dimensions             ADD COLUMN verified_by uuid REFERENCES users(id) DEFERRABLE, ADD COLUMN verified_at timestamptz;
ALTER TABLE vehicle_specifications ADD COLUMN verified_by uuid REFERENCES users(id) DEFERRABLE, ADD COLUMN verified_at timestamptz;

-- ---------------------------------------------------------------------------
-- C. vehicle_slot_options is keyed by (slot_id, option_id) and had no identity
--    of its own, so the audit trail had nothing to point at.
--
--    A second PRIMARY KEY cannot be added: the table already has one on the
--    natural key, and PostgreSQL allows one per table. `id NOT NULL UNIQUE` is
--    the same guarantee for identity and leaves the natural key and its
--    uniqueness exactly as they were. source_id comes with it, because a
--    fitment with no citable source cannot be verified.
-- ---------------------------------------------------------------------------
ALTER TABLE vehicle_slot_options ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE vehicle_slot_options ADD CONSTRAINT uq_vehicle_slot_options_id UNIQUE (id);
ALTER TABLE vehicle_slot_options ADD COLUMN source_id uuid REFERENCES data_sources(id) DEFERRABLE;
ALTER TABLE vehicle_slot_options ADD COLUMN verified_by uuid REFERENCES users(id) DEFERRABLE;
ALTER TABLE vehicle_slot_options ADD COLUMN verified_at timestamptz;

-- ---------------------------------------------------------------------------
-- D. The trail.
--
--    Append-only, enforced. The limits are stated where they live: the table
--    owner can still ALTER TABLE ... DISABLE TRIGGER, nothing here prevents
--    DROP TABLE, and TRUNCATE is only covered because it has its own
--    statement-level trigger (it fires no row triggers at all). The real lock is
--    a role holding INSERT and SELECT only, which is an M2 item: today the API,
--    the migrations and the tests all connect as one role.
-- ---------------------------------------------------------------------------
CREATE TABLE "verification_audit" (
  "id" BIGSERIAL PRIMARY KEY,
  "table_name" varchar(63) NOT NULL,
  "record_id" uuid NOT NULL,
  "old_status" verification_status,
  "new_status" verification_status NOT NULL,
  "confidence_level" integer,
  "reviewer" varchar(120),
  "reason" text,
  "at" timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT "ck_verification_audit_confidence" CHECK (
    "confidence_level" IS NULL OR ("confidence_level" >= 0 AND "confidence_level" <= 100)
  )
);

CREATE INDEX "ix_verification_audit_record" ON "verification_audit" ("table_name", "record_id", "at" DESC);

COMMENT ON TABLE "verification_audit" IS
  'Append-only trail of data verification levels. A record''s level is its newest row here; no row means unknown. No UPDATE and no DELETE: a correction is a new row. Protection: BEFORE UPDATE OR DELETE (row) and BEFORE TRUNCATE (statement) both raise. Limits: the table owner can DISABLE TRIGGER, nothing prevents DROP TABLE, and the real lock is a role holding INSERT and SELECT only (M2).';
COMMENT ON COLUMN "verification_audit"."table_name" IS
  'Physical table the record lives in (e.g. vehicle_configurations). No FK: the trail covers many tables.';
COMMENT ON COLUMN "verification_audit"."record_id" IS
  'Primary key of the record in table_name. The pair is the join key; a polymorphic FK cannot exist in PostgreSQL. vehicle_slot_options is identified by its surrogate id column, added in 0010.';
COMMENT ON COLUMN "verification_audit"."old_status" IS
  'The level this row replaces. NULL only on the first row for a record.';
COMMENT ON COLUMN "verification_audit"."new_status" IS
  'The level from this row onward. Newest row wins.';
COMMENT ON COLUMN "verification_audit"."reviewer" IS
  'Who recorded the level: a person''s name, or a reserved machine actor such as system:seed or system:migration-0010. NULL means the writer did not say who it was, which the report counts.';
COMMENT ON COLUMN "verification_audit"."reason" IS
  'Why the level changed, with the sources when the level is verified. A level change with no reason is a defect, not a shorthand.';

CREATE FUNCTION verification_audit_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'verification_audit is append-only: % is refused; record a correction as a new row', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END $$;

CREATE TRIGGER trg_verification_audit_no_update_or_delete
  BEFORE UPDATE OR DELETE ON verification_audit
  FOR EACH ROW EXECUTE FUNCTION verification_audit_append_only();

CREATE TRIGGER trg_verification_audit_no_truncate
  BEFORE TRUNCATE ON verification_audit
  FOR EACH STATEMENT EXECUTE FUNCTION verification_audit_append_only();

-- ---------------------------------------------------------------------------
-- E. The status trigger. One function for the seven tables.
--
--    record_id comes from (to_jsonb(NEW) ->> 'id')::uuid, the same expression on
--    all seven: six have a uuid primary key called id, and vehicle_slot_options
--    has the surrogate id added in C. Reading the row as jsonb instead of
--    writing NEW.id lets the function name the table when the column is missing,
--    instead of failing with "record NEW has no field id".
--
--    What it logs: on INSERT, only a row written as something other than
--    unverified, because unverified is the default and means nobody has said
--    anything yet; on UPDATE, only when the level actually changes.
--
--    Who and why come from session settings, so no call site has to change its
--    SQL shape:
--      SET LOCAL app.actor      = 'rook';
--      SET LOCAL app.reason     = 'checked against the second source';
--      SET LOCAL app.confidence = '85';   -- optional, 0-100
--    Unset, they are stored as NULL: the change is still recorded, it is just
--    unattributed, and the report counts those rows. A confidence that is set
--    but is not a number is treated as absent rather than failing the caller's
--    write: a broken value in a session setting must not lose the status change
--    it was meant to annotate.
--
--    The trigger is AFTER, so a change refused by a BEFORE guard writes nothing.
-- ---------------------------------------------------------------------------
CREATE FUNCTION verification_status_audit() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_old  verification_status;
  v_new  verification_status;
  v_id   uuid;
  v_conf integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.verification_status = 'unverified' THEN
      RETURN NULL;
    END IF;
    v_old := NULL;
    v_new := NEW.verification_status;
  ELSE
    IF OLD.verification_status IS NOT DISTINCT FROM NEW.verification_status THEN
      RETURN NULL;
    END IF;
    v_old := OLD.verification_status;
    v_new := NEW.verification_status;
  END IF;

  IF NOT (to_jsonb(NEW) ? 'id') THEN
    RAISE EXCEPTION '% has no id column, so its verification level cannot be audited', TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  v_id := (to_jsonb(NEW) ->> 'id')::uuid;

  BEGIN
    v_conf := nullif(current_setting('app.confidence', true), '')::integer;
  EXCEPTION WHEN invalid_text_representation THEN
    v_conf := NULL;
  END;

  INSERT INTO verification_audit (table_name, record_id, old_status, new_status, reviewer, reason, confidence_level)
  VALUES (TG_TABLE_NAME, v_id, v_old, v_new,
          nullif(current_setting('app.actor',  true), ''),
          nullif(current_setting('app.reason', true), ''),
          v_conf);
  RETURN NULL;
END $$;

CREATE TRIGGER trg_asset_licenses_verification_status_audit
  AFTER INSERT OR UPDATE OF verification_status ON asset_licenses
  FOR EACH ROW EXECUTE FUNCTION verification_status_audit();

CREATE TRIGGER trg_compatibility_records_verification_status_audit
  AFTER INSERT OR UPDATE OF verification_status ON compatibility_records
  FOR EACH ROW EXECUTE FUNCTION verification_status_audit();

CREATE TRIGGER trg_engine_configurations_verification_status_audit
  AFTER INSERT OR UPDATE OF verification_status ON engine_configurations
  FOR EACH ROW EXECUTE FUNCTION verification_status_audit();

CREATE TRIGGER trg_vehicle_configurations_verification_status_audit
  AFTER INSERT OR UPDATE OF verification_status ON vehicle_configurations
  FOR EACH ROW EXECUTE FUNCTION verification_status_audit();

CREATE TRIGGER trg_dimensions_verification_status_audit
  AFTER INSERT OR UPDATE OF verification_status ON dimensions
  FOR EACH ROW EXECUTE FUNCTION verification_status_audit();

CREATE TRIGGER trg_vehicle_specifications_verification_status_audit
  AFTER INSERT OR UPDATE OF verification_status ON vehicle_specifications
  FOR EACH ROW EXECUTE FUNCTION verification_status_audit();

CREATE TRIGGER trg_vehicle_slot_options_verification_status_audit
  AFTER INSERT OR UPDATE OF verification_status ON vehicle_slot_options
  FOR EACH ROW EXECUTE FUNCTION verification_status_audit();

-- ---------------------------------------------------------------------------
-- F. The checks.
--
--    compatibility_records and vehicle_slot_options can be enforced today, so
--    their checks go in VALID.
--
--    The four tables that carry the 18 legacy rows cannot: those rows say
--    'verified' with no verified_by and no verified_at, and this migration
--    deliberately leaves them at that level, so a VALID check would refuse to be
--    created. They get the same check NOT VALID, which still refuses every new
--    insert and every update, so no new unattributed claim can be written, and
--    lets the legacy rows stand until the change that demotes them.
--
--    One consequence to know: a NOT VALID check is enforced on rows it touches,
--    so an UPDATE of one of those 18 rows is refused until it is demoted.
--
--    compatibility_records gets its check VALID without any cleanup, because on
--    the database this was measured against it holds no rows at all. A database
--    that once verified a fitment in code would fail that statement, and the
--    migration would stop there rather than silently rewriting the row.
--
--    asset_licenses keeps the stricter check it already had from 0001
--    (ck_license_verified_fields, which also demands evidence).
-- ---------------------------------------------------------------------------
ALTER TABLE engine_configurations ADD CONSTRAINT ck_engine_configurations_verified_fields
  CHECK (verification_status <> 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)) NOT VALID;
ALTER TABLE vehicle_configurations ADD CONSTRAINT ck_vehicle_configurations_verified_fields
  CHECK (verification_status <> 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)) NOT VALID;
ALTER TABLE dimensions ADD CONSTRAINT ck_dimensions_verified_fields
  CHECK (verification_status <> 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)) NOT VALID;
ALTER TABLE vehicle_specifications ADD CONSTRAINT ck_vehicle_specifications_verified_fields
  CHECK (verification_status <> 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)) NOT VALID;

ALTER TABLE compatibility_records ADD CONSTRAINT ck_compat_verified_fields
  CHECK (verification_status <> 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL));

ALTER TABLE vehicle_slot_options ADD CONSTRAINT ck_vehicle_slot_options_verified_fields
  CHECK (verification_status <> 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL));

-- Down Migration
DROP TRIGGER IF EXISTS trg_asset_licenses_verification_status_audit ON asset_licenses;
DROP TRIGGER IF EXISTS trg_compatibility_records_verification_status_audit ON compatibility_records;
DROP TRIGGER IF EXISTS trg_engine_configurations_verification_status_audit ON engine_configurations;
DROP TRIGGER IF EXISTS trg_vehicle_configurations_verification_status_audit ON vehicle_configurations;
DROP TRIGGER IF EXISTS trg_dimensions_verification_status_audit ON dimensions;
DROP TRIGGER IF EXISTS trg_vehicle_specifications_verification_status_audit ON vehicle_specifications;
DROP TRIGGER IF EXISTS trg_vehicle_slot_options_verification_status_audit ON vehicle_slot_options;
DROP TRIGGER IF EXISTS trg_verification_audit_no_truncate ON verification_audit;
DROP TRIGGER IF EXISTS trg_verification_audit_no_update_or_delete ON verification_audit;

ALTER TABLE engine_configurations  DROP CONSTRAINT IF EXISTS ck_engine_configurations_verified_fields;
ALTER TABLE vehicle_configurations DROP CONSTRAINT IF EXISTS ck_vehicle_configurations_verified_fields;
ALTER TABLE dimensions             DROP CONSTRAINT IF EXISTS ck_dimensions_verified_fields;
ALTER TABLE vehicle_specifications DROP CONSTRAINT IF EXISTS ck_vehicle_specifications_verified_fields;
ALTER TABLE compatibility_records  DROP CONSTRAINT IF EXISTS ck_compat_verified_fields;
ALTER TABLE vehicle_slot_options   DROP CONSTRAINT IF EXISTS ck_vehicle_slot_options_verified_fields;

DROP TABLE IF EXISTS verification_audit;
DROP INDEX IF EXISTS ix_verification_audit_record;
DROP FUNCTION IF EXISTS verification_status_audit();
DROP FUNCTION IF EXISTS verification_audit_append_only();

ALTER TABLE vehicle_slot_options DROP CONSTRAINT IF EXISTS uq_vehicle_slot_options_id;
ALTER TABLE vehicle_slot_options DROP COLUMN IF EXISTS verified_at;
ALTER TABLE vehicle_slot_options DROP COLUMN IF EXISTS verified_by;
ALTER TABLE vehicle_slot_options DROP COLUMN IF EXISTS source_id;
ALTER TABLE vehicle_slot_options DROP COLUMN IF EXISTS id;
ALTER TABLE engine_configurations  DROP COLUMN IF EXISTS verified_at, DROP COLUMN IF EXISTS verified_by;
ALTER TABLE vehicle_configurations DROP COLUMN IF EXISTS verified_at, DROP COLUMN IF EXISTS verified_by;
ALTER TABLE dimensions             DROP COLUMN IF EXISTS verified_at, DROP COLUMN IF EXISTS verified_by;
ALTER TABLE vehicle_specifications DROP COLUMN IF EXISTS verified_at, DROP COLUMN IF EXISTS verified_by;

ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS uq_data_sources_url;
ALTER TABLE data_sources ALTER COLUMN url DROP NOT NULL;

-- Up Migration
-- ---------------------------------------------------------------------------
-- VDV (data verification): the audit trail behind one record's verification
-- level. The level itself is not stored on the record; it is the newest row in
-- this table for that record, so a level can never change without a row that
-- says who changed it, when, and why.
--
-- Three levels, and what each one may be shown as:
--   verified - two independent sources agree on the value (the owner's rule).
--   possible - one source says so; the value is shown but never as confirmed.
--   unknown  - nothing checked it yet, or the check failed. Not the same as
--              "not available", and not a value we may invent.
--
-- Append-only: nothing updates or deletes a row here. A correction is a new
-- row, and the newest row wins, so the history of a level is the table itself.
--
-- record_id is a uuid with no foreign key on purpose: the trail covers many
-- tables, and a polymorphic FK cannot exist in PostgreSQL. The pair
-- (table_name, record_id) is the key the reader joins on.
--
-- old_status is nullable because the first row for a record has no previous
-- level; every later row must name the level it replaced, which is what makes a
-- missing row in the chain visible.
--
-- confidence_level is 0-100 and deliberately independent of the level: a
-- "possible" at 90 and a "verified" at 40 both exist, and the second one is
-- what the reader has to look at. NULL means the reviewer recorded no number,
-- which is not the same as 0.
-- ---------------------------------------------------------------------------
CREATE TYPE "vdv_status" AS ENUM ('verified', 'possible', 'unknown');

CREATE TABLE "verification_audit" (
  "id" BIGSERIAL PRIMARY KEY,
  "table_name" varchar(63) NOT NULL,
  "record_id" uuid NOT NULL,
  "old_status" vdv_status,
  "new_status" vdv_status NOT NULL,
  "confidence_level" integer,
  "reviewer" varchar(120),
  "reason" text,
  "at" timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT "ck_verification_audit_confidence" CHECK (
    "confidence_level" IS NULL OR ("confidence_level" >= 0 AND "confidence_level" <= 100)
  )
);

CREATE INDEX "ix_verification_audit_record" ON "verification_audit" ("table_name", "record_id", "at" DESC);

COMMENT ON TYPE "vdv_status" IS
  'Data verification level: verified (two independent sources agree), possible (one source, never shown as confirmed), unknown (nothing checked it, or the check failed). Missing is not unknown: an absent value is not a level.';
COMMENT ON TABLE "verification_audit" IS
  'Append-only trail of data verification levels. A record''s level is its newest row here; no row means unknown. No UPDATE and no DELETE: a correction is a new row.';
COMMENT ON COLUMN "verification_audit"."table_name" IS
  'Physical table the record lives in (e.g. vehicle_configurations). No FK: the trail covers many tables.';
COMMENT ON COLUMN "verification_audit"."record_id" IS
  'Primary key of the record in table_name. The pair is the join key; a polymorphic FK cannot exist in PostgreSQL.';
COMMENT ON COLUMN "verification_audit"."old_status" IS
  'The level this row replaces. NULL only on the first row for a record.';
COMMENT ON COLUMN "verification_audit"."new_status" IS
  'The level from this row onward. Newest row wins.';
COMMENT ON COLUMN "verification_audit"."confidence_level" IS
  'Reviewer''s confidence 0-100, independent of the level. NULL means no number was recorded, not zero. Values below 50 are reported as needing a second source.';
COMMENT ON COLUMN "verification_audit"."reviewer" IS
  'Who recorded the level: a person''s name, or the agent that ran the check. Kept as text so a level is never unattributed.';
COMMENT ON COLUMN "verification_audit"."reason" IS
  'Why the level changed, with the sources when the level is verified. A level change with no reason is a defect, not a shorthand.';

-- Down Migration
-- Drops the trail and its type. The records it described are untouched: nothing
-- here ever wrote to another table, so a rollback loses the levels and the
-- history, and no data row changes.
DROP INDEX IF EXISTS "ix_verification_audit_record";
DROP TABLE IF EXISTS "verification_audit";
DROP TYPE IF EXISTS "vdv_status" CASCADE;

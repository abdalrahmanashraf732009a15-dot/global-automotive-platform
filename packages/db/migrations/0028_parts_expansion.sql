-- Up Migration
-- ---------------------------------------------------------------------------
-- 0028 - fitments carry their own provenance (M2 WP44; order 056 Part 7).
--
-- What: `compatibility_records` gains `source_url` and `source_fetched_at`, a
--   provenance check, and four partial unique indexes that make one fitment one
--   row.
-- Why:  a fitment is a claim about a car, and until now a row could make it
--   without saying which page it was read from. `source_id` alone names the
--   document; the page and the day are what a reviewer checks. WP44 imports
--   8,910 sourced application rows from one manufacturer catalogue and cannot
--   write a single one of them honestly without this.
-- Dependencies: 0001 (`compatibility_records`, `ck_compat_exactly_one_scope`),
--   0005 (a record behind an offered fitment cannot be revoked), 0010
--   (`ck_compat_verified_fields`, the audit trigger), 0012 and 0023
--   (`fn_approve_verified`), 0022 and 0023 (the same provenance rule on
--   `products` and `product_categories`, which this mirrors).
--
-- Number: 0027 is WP42's on `feat/m2-wp42-backfill` and 0028 is this branch's,
-- per order 056 (rule 15: no 0027 outside WP42; rule 16: no 0028 outside WP44).
-- See D18 in docs/architecture/decisions.md for the policy.
--
-- Why the provenance check is NOT VALID. Every row the parts pipeline writes
-- carries the page it was read from, but the constraint suite and the API tests
-- verify fitment fixtures through `fn_approve_verified` without a page, and a
-- VALID check would refuse those rows and take two suites red for a reason that
-- has nothing to do with this work package. NOT VALID still refuses every new
-- insert and every update, which is what stops the next unsourced fitment. The
-- fixtures are named M2 debt in the report, not a silent hole - the same call
-- 0022 made for `products`.
--
-- Why four indexes instead of one. `ck_compat_exactly_one_scope` (0001) says a
-- record names exactly one of generation, production year, trim or vehicle
-- configuration. A single unique index over four nullable columns would not
-- catch a duplicate, because PostgreSQL treats NULLs as distinct. One partial
-- index per scope does, and it keeps working on PostgreSQL 14, which does not
-- have NULLS NOT DISTINCT.
-- ---------------------------------------------------------------------------

ALTER TABLE compatibility_records
  ADD COLUMN source_url varchar(500),
  ADD COLUMN source_fetched_at date;

COMMENT ON COLUMN compatibility_records.source_url IS
  'The exact page the fitment was read from, with the page number when the source is a document. A reviewer opens it and sees the row.';
COMMENT ON COLUMN compatibility_records.source_fetched_at IS
  'The day the page was read. Not the day the row was written.';

-- A row that claims a level above `unverified` names its source, its page and
-- the day it was read. Same rule as `ck_products_provenance` (0023).
ALTER TABLE compatibility_records ADD CONSTRAINT ck_compat_provenance
  CHECK (
    verification_status = 'unverified'
    OR (source_id IS NOT NULL AND source_url IS NOT NULL AND source_fetched_at IS NOT NULL)
  ) NOT VALID;

-- One fitment is one row: the same part for the same vehicle scope cannot be
-- claimed twice, by two sources or by two runs of the same import.
CREATE UNIQUE INDEX uq_compat_product_generation
  ON compatibility_records (product_id, generation_id) WHERE generation_id IS NOT NULL;
CREATE UNIQUE INDEX uq_compat_product_production_year
  ON compatibility_records (product_id, production_year_id) WHERE production_year_id IS NOT NULL;
CREATE UNIQUE INDEX uq_compat_product_trim
  ON compatibility_records (product_id, trim_id) WHERE trim_id IS NOT NULL;
CREATE UNIQUE INDEX uq_compat_product_configuration
  ON compatibility_records (product_id, vehicle_configuration_id)
  WHERE vehicle_configuration_id IS NOT NULL;

CREATE INDEX ix_compat_source ON compatibility_records (source_id);

-- Down Migration
DROP INDEX IF EXISTS ix_compat_source;
DROP INDEX IF EXISTS uq_compat_product_configuration;
DROP INDEX IF EXISTS uq_compat_product_trim;
DROP INDEX IF EXISTS uq_compat_product_production_year;
DROP INDEX IF EXISTS uq_compat_product_generation;
ALTER TABLE compatibility_records DROP CONSTRAINT IF EXISTS ck_compat_provenance;
ALTER TABLE compatibility_records
  DROP COLUMN IF EXISTS source_fetched_at,
  DROP COLUMN IF EXISTS source_url;

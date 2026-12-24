-- Up Migration
-- 0026 — a manufacturer above `unverified` must name its source (order 048)
--
-- 0024 put `source_id` and `verification_status` on `manufacturers`, and made `verified` require a
-- reviewer and a date. One hole was left: a row could be moved to `in_review`, `rejected` or
-- `deprecated` with no source behind it at all, which is the state 0024 exists to end. The rule
-- this migration writes: a level above `unverified` is a claim about where the row came from, so
-- the row has to name a source. `unverified` with no `source_id` stays allowed, because that is
-- what a row looks like before anyone has recorded one; every row WP19 wrote has one.
--
-- A separate number rather than an edit to 0024, because 0024 is merged: a migration that has been
-- reviewed and applied is not rewritten afterwards (docs/migrations-numbering.md, rule 5).

ALTER TABLE manufacturers
  ADD CONSTRAINT ck_manufacturers_source_required
  CHECK (verification_status = 'unverified' OR source_id IS NOT NULL);

COMMENT ON CONSTRAINT ck_manufacturers_source_required ON manufacturers IS
  'A verification level above unverified is a claim about the row''s source, so source_id has to be set (0026, order 048).';

-- Down Migration
ALTER TABLE manufacturers DROP CONSTRAINT IF EXISTS ck_manufacturers_source_required;

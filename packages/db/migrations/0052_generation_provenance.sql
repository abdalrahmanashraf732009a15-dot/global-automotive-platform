-- Up Migration
-- ---------------------------------------------------------------------------
-- 0052 — a generation records where its production years came from
--
-- Why: the catalogue treats a generation as a first-class model, and the rule for
-- adding one is that it carries a documented production range and a source. Until
-- now that source lived only in the audit log, so reading a generation could not
-- tell you where its years came from. `source_url` and `source_id` put it on the
-- row, the same way `service_centers` and `compatibility_records` carry theirs.
--
-- Deliberately not included: a flag for open-ended generations. `end_year IS NULL`
-- currently covers two different states, "still in production" and "end unknown",
-- and a stored flag would let a bulk backfill assert the first when the data means
-- the second. The two states stay as they are until a source can tell them apart.
--
-- No existing row changes: both columns are nullable and stay NULL until a
-- generation is written with its source.

ALTER TABLE generations
  ADD COLUMN source_url character varying,
  ADD COLUMN source_id uuid;

ALTER TABLE generations
  ADD CONSTRAINT generations_source_id_fkey FOREIGN KEY (source_id) REFERENCES data_sources(id) DEFERRABLE;

COMMENT ON COLUMN generations.source_url IS 'Where the production years of this generation were read from.';
COMMENT ON COLUMN generations.source_id IS 'The data_sources row behind source_url, when the source is registered there.';

-- Down Migration
-- ---------------------------------------------------------------------------
ALTER TABLE generations DROP CONSTRAINT IF EXISTS generations_source_id_fkey;
ALTER TABLE generations
  DROP COLUMN IF EXISTS source_id,
  DROP COLUMN IF EXISTS source_url;

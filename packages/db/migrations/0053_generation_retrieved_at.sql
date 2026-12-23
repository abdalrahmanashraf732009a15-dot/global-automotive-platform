-- Up Migration
-- ---------------------------------------------------------------------------
-- 0053 — a generation records the day its source was read
--
-- 0052 put the source page on the generation (`source_url`). A page alone does
-- not say when it was read, and a range read in 2026 is not the same claim as
-- one read in 2021: the manufacturer may have republished it since. The day
-- belongs beside the URL, the same way `data_sources.retrieved_at` holds it for
-- the rows registered there.
--
-- Nothing is backfilled and no default is invented: the column stays NULL for
-- every generation written before this migration, including the rows whose
-- source is not recorded at all. NULL means "no day was recorded", which is the
-- truth about them.
-- ---------------------------------------------------------------------------
ALTER TABLE generations
  ADD COLUMN retrieved_at date;

COMMENT ON COLUMN generations.retrieved_at IS
  'The day the page in source_url was read. NULL means no source was recorded for this generation.';

-- Down Migration
-- ---------------------------------------------------------------------------
ALTER TABLE generations DROP COLUMN IF EXISTS retrieved_at;

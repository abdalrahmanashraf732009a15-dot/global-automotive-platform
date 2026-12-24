-- Up Migration
-- ---------------------------------------------------------------------------
-- 0045 — a configuration knows which source record it came from (import fix §7)
--
-- Why: nothing on `vehicle_configurations` said which row of the frozen snapshot a
-- row came from. `source_id` points at `data_sources`, the document a figure was read
-- from, not the record; so a re-import could only recognise its own earlier work by
-- re-deriving the whole structure (brand → model → generation → market → production
-- year → trim → engine → transmission → drivetrain). That derivation is what produced
-- four duplicate cars when a trim name was NULL (fixed in 0044), and it leaves no way
-- to ask "did record X land?".
--
-- What: two columns and a unique index over the pair. The identity is scoped by the
-- source system, not global: `cars-pass` today, another catalogue tomorrow, and the
-- same record id in two systems is two records.
--
--   source_system     text, NULL allowed — a row written by hand or by an older import
--                     has no record behind it, and inventing one is worse than NULL
--   source_record_id  text, NULL allowed for the same reason
--
--   UNIQUE (source_system, source_record_id) WHERE source_system IS NOT NULL
--                     AND source_record_id IS NOT NULL
--
-- Backfill: none is possible from the database. The record id lives in the snapshot
-- file, not in any column, and the only way to recover it is to re-run the importer
-- with the identity code, which matches each record to its row by structure once and
-- writes the pair. Rows that no record matches stay NULL and are reported, not guessed.
-- The index is partial exactly so those rows are allowed.
--
-- Duplicate and collision policy (in the importer, not here):
--   - same (source_system, source_record_id) again  → reuse the row, update nothing
--   - a different record id that resolves to the same structure → the row is kept for
--     the first record and the second is reported as `duplicate_structure`, not inserted
--   - a record whose structure changed upstream → a new row, because the old row still
--     belongs to the record it was imported as
--
-- Rollback: drop the index, then the two columns. Nothing else references them.
-- ---------------------------------------------------------------------------
ALTER TABLE vehicle_configurations
  ADD COLUMN IF NOT EXISTS source_system text,
  ADD COLUMN IF NOT EXISTS source_record_id text;

CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicle_config_source_record
  ON vehicle_configurations (source_system, source_record_id)
  WHERE source_system IS NOT NULL AND source_record_id IS NOT NULL;

COMMENT ON COLUMN vehicle_configurations.source_system IS
  'Which catalogue wrote this row (e.g. cars-pass). NULL means no source record: hand-written or imported before 0045 (0045, import fix §7).';

COMMENT ON COLUMN vehicle_configurations.source_record_id IS
  'The record id inside that catalogue, unique per source_system. NULL when unknown; never invented (0045, import fix §7).';

COMMENT ON INDEX uq_vehicle_config_source_record IS
  'One row per source record. Partial, so rows with no record behind them are allowed (0045).';

-- Down Migration
-- THIS DELETES DATA. Dropping the two columns destroys the record identity every row
-- carries: which snapshot record each configuration came from cannot be recovered from
-- the database, and re-deriving it by structure is exactly the guess this migration
-- exists to remove. A down migration here is a decision to lose that mapping, not a
-- tidy reversal; take a copy of (id, source_system, source_record_id) first if it is
-- wanted back.
DROP INDEX IF EXISTS uq_vehicle_config_source_record;
ALTER TABLE vehicle_configurations
  DROP COLUMN IF EXISTS source_record_id,
  DROP COLUMN IF EXISTS source_system;

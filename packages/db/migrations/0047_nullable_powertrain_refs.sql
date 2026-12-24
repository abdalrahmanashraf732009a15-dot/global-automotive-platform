-- Up Migration
-- ---------------------------------------------------------------------------
-- 0047 — a configuration may state no engine, no transmission or no drivetrain
--
-- Why: `vehicle_configurations` has carried three NOT NULL references since
-- 0001. A record that states no transmission, or no drivetrain, therefore had to
-- be given one before it could be stored, and the importer did exactly that: it
-- inserted a `transmissions` row with code `unknown` and type `unknown`, and a
-- `drivetrains` row with code `unknown` and name `Unknown`. The catalogue then
-- reports a transmission type that no source ever stated, and a filter offers it
-- as a value. "Unknown" is a state of the record, not a kind of gearbox.
--
-- What: the three columns stop being NOT NULL. A record that states nothing
-- stores nothing. The readers pass a null through to the answer (the API's
-- summary already types these fields nullable), and a filter that names a
-- transmission still excludes a row that has none, because a comparison with
-- NULL is not true.
--
-- The uniqueness rule has to change with them, and this is the part that is easy
-- to miss: `uq_vehicle_config` (0001) is a plain unique index over
-- (trim_id, engine_configuration_id, transmission_id, drivetrain_id), and a
-- unique index does not treat two NULLs as equal. With a nullable column, the
-- importer's own lookup (`WHERE transmission_id = $3`) never finds the row it
-- wrote a moment ago, because `= NULL` is never true; the re-run then tries to
-- insert the same configuration again. It does not become a silent duplicate —
-- `uq_vehicle_config_per_trim` (0008) refuses a second configuration for the same
-- trim — but it turns an idempotent re-run into a unique violation, which is the
-- same class of bug 0044 fixed for unnamed trims. So the index is replaced by one
-- that says NULLS NOT DISTINCT: one row per (trim, engine configuration,
-- transmission, drivetrain) whether or not each of them is stated. PostgreSQL 15
-- added that clause; the project runs 16.
--
-- Pre-check: the old index is stricter in the only way that matters here — it
-- allows more rows, not fewer — so no existing data can violate the new one.
-- It is checked anyway, because a migration should state the fact it relies on.
--
-- What this does NOT do, stated so it is not read as more than it is:
--   - it does not touch a single row. No backfill, no cleanup, no deletion: the
--     `unknown` transmissions and drivetrains an earlier import wrote stay where
--     they are, and deciding what to do with them is a data decision, not a
--     migration;
--   - it does not change the importer. Writing NULL instead of a fabricated row
--     is a separate change in `import-cars-pass.mjs`;
--   - it does not change search. `search_catalog` joins transmissions and
--     drivetrains with an inner join and needs its own migration (0048);
--   - it does not prove anything about production. Applying it to a live
--     database is not shown to be safe by anything in this file.
--
-- Rollback: the down migration refuses to run while any row still carries a NULL
-- in one of the three columns, and names the count. It does not fill them, and it
-- does not delete them: putting NOT NULL back is only possible after somebody
-- decides what those rows are, and inventing a value to make a rollback fit is
-- the thing this migration exists to stop.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  dupes int;
BEGIN
  SELECT count(*) INTO dupes FROM (
    SELECT trim_id, engine_configuration_id, transmission_id, drivetrain_id
      FROM vehicle_configurations
     GROUP BY 1, 2, 3, 4
    HAVING count(*) > 1
  ) d;
  IF dupes > 0 THEN
    RAISE EXCEPTION '0047 refuses to apply: % (trim, engine configuration, transmission, drivetrain) group(s) already repeat', dupes;
  END IF;
END $$;

ALTER TABLE vehicle_configurations
  ALTER COLUMN engine_configuration_id DROP NOT NULL,
  ALTER COLUMN transmission_id DROP NOT NULL,
  ALTER COLUMN drivetrain_id DROP NOT NULL;

DROP INDEX IF EXISTS uq_vehicle_config;

CREATE UNIQUE INDEX uq_vehicle_config
  ON vehicle_configurations (trim_id, engine_configuration_id, transmission_id, drivetrain_id)
  NULLS NOT DISTINCT;

COMMENT ON INDEX uq_vehicle_config IS
  'One configuration per (trim, engine configuration, transmission, drivetrain). NULLS NOT DISTINCT because 0047 made the last three nullable: two rows that both state no transmission are the same configuration.';

COMMENT ON COLUMN vehicle_configurations.engine_configuration_id IS
  'NULL when the record states no engine at all. Never a fabricated "unknown" row (0047).';
COMMENT ON COLUMN vehicle_configurations.transmission_id IS
  'NULL when the record states no transmission. Never a fabricated "unknown" row (0047).';
COMMENT ON COLUMN vehicle_configurations.drivetrain_id IS
  'NULL when the record states no drivetrain. Never a fabricated "unknown" row (0047).';

-- Down Migration
-- THIS REFUSES RATHER THAN GUESSES. Putting NOT NULL back needs every row to have
-- a value; the rows that do not are the point of 0047. Naming the count and
-- stopping is the honest reversal; filling them with a fabricated row is not.
DO $$
DECLARE
  missing int;
BEGIN
  SELECT count(*) INTO missing
    FROM vehicle_configurations
   WHERE engine_configuration_id IS NULL
      OR transmission_id IS NULL
      OR drivetrain_id IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION '0047 cannot be reversed: % configuration(s) state no engine, transmission or drivetrain. Decide those rows first; this migration will not invent a value to fit', missing
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

DROP INDEX IF EXISTS uq_vehicle_config;

CREATE UNIQUE INDEX uq_vehicle_config
  ON vehicle_configurations (trim_id, engine_configuration_id, transmission_id, drivetrain_id);

ALTER TABLE vehicle_configurations
  ALTER COLUMN engine_configuration_id SET NOT NULL,
  ALTER COLUMN transmission_id SET NOT NULL,
  ALTER COLUMN drivetrain_id SET NOT NULL;

COMMENT ON COLUMN vehicle_configurations.engine_configuration_id IS NULL;
COMMENT ON COLUMN vehicle_configurations.transmission_id IS NULL;
COMMENT ON COLUMN vehicle_configurations.drivetrain_id IS NULL;

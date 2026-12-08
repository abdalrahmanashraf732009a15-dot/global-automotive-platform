-- The catalogue holds only what a manufacturer published.
--
-- Four columns were NOT NULL on the assumption that every car has a platform
-- generation code, a generation start year, an engine code and a drivetrain.
-- data/vehicles records none of those for the models it holds: the regional
-- market pages publish specifications, not platform codes. A null says "not
-- published"; a minted code would say something false, and would keep saying it.
--
-- Only these four are relaxed here. Nothing else in the schema changes.

-- generations.code: the platform code (G82, ZN8). Regional spec pages do not
-- print it, so a generation row can exist without one.
ALTER TABLE "generations" ALTER COLUMN "code" DROP NOT NULL;

-- generations.start_year: the year the generation went on sale. The dataset
-- records a model year per trim, not a generation start, so it stays null.
ALTER TABLE "generations" ALTER COLUMN "start_year" DROP NOT NULL;

-- engines.engine_code: the manufacturer's engine code (FA24, B58). The dataset
-- records an engine description, not a code.
ALTER TABLE "engines" ALTER COLUMN "engine_code" DROP NOT NULL;

-- vehicle_configurations.drivetrain_id: 34 of the 82 variants in data/vehicles
-- record no drivetrain at all. A configuration is still a real configuration
-- without one, so the row is kept and the column is null.
ALTER TABLE "vehicle_configurations" ALTER COLUMN "drivetrain_id" DROP NOT NULL;

COMMENT ON COLUMN "generations"."code" IS
  'Platform code. Null when the source does not publish one; never derived from the model name.';
COMMENT ON COLUMN "generations"."start_year" IS
  'First model year of the generation. Null when the source records only per-trim model years.';
COMMENT ON COLUMN "engines"."engine_code" IS
  'Manufacturer engine code. Null when the source describes the engine without naming a code.';
COMMENT ON COLUMN "vehicle_configurations"."drivetrain_id" IS
  'Null when the source does not state a drivetrain. The configuration is still stored.';

-- Two consequences worth stating, both intended:
--
-- 1. uq_generation_code (model_id, code), uq_engine_code (manufacturer_id, engine_code)
--    and uq_vehicle_config (trim_id, engine_configuration_id, transmission_id,
--    drivetrain_id) no longer de-duplicate rows whose key column is null, because
--    Postgres treats nulls as distinct. Duplicate spec blocks are still caught by
--    assert_spec_block_unique (0003), which compares every component with
--    IS NOT DISTINCT FROM and therefore treats two nulls as equal.
--
-- 2. ck_generation_years (end_year IS NULL OR end_year >= start_year) no longer
--    constrains a generation without a start year: the comparison is unknown,
--    which a CHECK accepts. A generation that records an end year and no start
--    year is unconstrained by design rather than by oversight.

-- Down Migration
--
-- Restoring NOT NULL fails on any row that holds a null in these columns, which
-- is the point of the migration. Run the data backfill first if this is reversed.
ALTER TABLE "vehicle_configurations" ALTER COLUMN "drivetrain_id" SET NOT NULL;
ALTER TABLE "engines" ALTER COLUMN "engine_code" SET NOT NULL;
ALTER TABLE "generations" ALTER COLUMN "start_year" SET NOT NULL;
ALTER TABLE "generations" ALTER COLUMN "code" SET NOT NULL;

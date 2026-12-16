-- Up Migration
-- ---------------------------------------------------------------------------
-- 0003 refused two configurations that carried the same spec block (same engine,
-- transmission, drivetrain and dimensions) inside one production year. That rule
-- is wrong for how cars are actually sold: a trim level shares its engine,
-- gearbox, drivetrain and body with the trim above it and differs in equipment.
-- Under 0003 the upper trim could not be stored at all; the importer hit exactly
-- that on EXEED VX Luxury, a real and different car sharing the Comfort trim's
-- spec block.
--
-- What has to be unique is the car row, not the spec block: one configuration per
-- (brand, model, trim, market, model year). A trim belongs to exactly one
-- production year, and a production year belongs to one generation, market and
-- year, so that tuple is `trims.id`. The rule is therefore a unique index on
-- vehicle_configurations.trim_id, and the spec-block trigger goes away.
--
-- The trade-off, stated plainly: a trim with two engine options now needs two
-- trim rows. This dataset holds one configuration per trim, and the owner's rule
-- names the car row as the unique thing, so that is what the schema enforces.
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_vehicle_configurations_spec_block ON vehicle_configurations;
DROP TRIGGER IF EXISTS trg_dimensions_spec_block ON dimensions;

-- The guard 0003 installed stays defined (unattached) so the Down Migration is
-- exact; nothing calls it while 0008 is in force.

CREATE UNIQUE INDEX uq_vehicle_config_per_trim ON vehicle_configurations (trim_id);

COMMENT ON INDEX uq_vehicle_config_per_trim IS
  'One configuration per car row (brand, model, trim, market, model year). Two trims may share a spec block; the same car row twice is refused.';

-- Down Migration
-- Restores 0003's rule: the spec-block triggers come back and the per-car index
-- goes. A database holding two trims that share a spec block refuses the down
-- migration, which is the correct answer for a rollback to that rule.
DROP INDEX IF EXISTS uq_vehicle_config_per_trim;

CREATE OR REPLACE FUNCTION vehicle_configurations_spec_block_check() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM assert_spec_block_unique(NEW.id);
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION dimensions_spec_block_check() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM assert_spec_block_unique(NEW.vehicle_configuration_id);
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_vehicle_configurations_spec_block ON vehicle_configurations;
CREATE TRIGGER trg_vehicle_configurations_spec_block
  AFTER INSERT OR UPDATE OF trim_id, engine_configuration_id, transmission_id, drivetrain_id
  ON vehicle_configurations
  FOR EACH ROW EXECUTE FUNCTION vehicle_configurations_spec_block_check();

DROP TRIGGER IF EXISTS trg_dimensions_spec_block ON dimensions;
CREATE TRIGGER trg_dimensions_spec_block
  AFTER INSERT OR UPDATE OF length_mm, width_mm, height_mm, wheelbase_mm
  ON dimensions
  FOR EACH ROW EXECUTE FUNCTION dimensions_spec_block_check();

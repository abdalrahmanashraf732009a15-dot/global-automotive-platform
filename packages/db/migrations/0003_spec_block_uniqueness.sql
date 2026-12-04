-- Up Migration
-- 0003: D3 as a database constraint, not only a rule in the dataset tooling.
--
-- The uniqueness key for a vehicle configuration is the spec block: engine configuration,
-- transmission, drivetrain and the published dimensions, inside one production year.
-- `trim_id` is deliberately NOT part of the key, which is the point: two trims that
-- describe the same vehicle must not be storable as two configurations. The old index
-- uq_vehicle_config (trim_id, engine_configuration_id, transmission_id, drivetrain_id)
-- allowed exactly that, because a different trim always made the tuple unique.
--
-- The dimensions live in their own table, one row per configuration, so this cannot be a
-- plain UNIQUE index. Two triggers enforce it instead:
--   * after a configuration is inserted or its powertrain changes,
--   * after a dimensions row is inserted or changes.
-- Both run the same check. A configuration whose dimensions row is missing, or has no
-- dimension published, is skipped: there is nothing to compare yet, and a partial spec
-- block is not a claim that two vehicles are the same.

CREATE OR REPLACE FUNCTION assert_spec_block_unique(p_configuration uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_trim      uuid;
  v_py        uuid;
  v_engine    uuid;
  v_trans     uuid;
  v_drive     uuid;
  v_len       int;
  v_wid       int;
  v_hgt       int;
  v_wb        int;
  v_dup       uuid;
BEGIN
  SELECT c.trim_id, c.engine_configuration_id, c.transmission_id, c.drivetrain_id
    INTO v_trim, v_engine, v_trans, v_drive
    FROM vehicle_configurations c
   WHERE c.id = p_configuration;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT d.length_mm, d.width_mm, d.height_mm, d.wheelbase_mm
    INTO v_len, v_wid, v_hgt, v_wb
    FROM dimensions d
   WHERE d.vehicle_configuration_id = p_configuration;
  IF NOT FOUND OR (v_len IS NULL AND v_wid IS NULL AND v_hgt IS NULL AND v_wb IS NULL) THEN
    RETURN;
  END IF;

  SELECT t.production_year_id INTO v_py FROM trims t WHERE t.id = v_trim;

  SELECT c2.id
    INTO v_dup
    FROM vehicle_configurations c2
    JOIN trims t2 ON t2.id = c2.trim_id
    JOIN dimensions d2 ON d2.vehicle_configuration_id = c2.id
   WHERE c2.id <> p_configuration
     AND t2.production_year_id = v_py
     AND c2.engine_configuration_id = v_engine
     AND c2.transmission_id = v_trans
     AND c2.drivetrain_id = v_drive
     AND d2.length_mm IS NOT DISTINCT FROM v_len
     AND d2.width_mm IS NOT DISTINCT FROM v_wid
     AND d2.height_mm IS NOT DISTINCT FROM v_hgt
     AND d2.wheelbase_mm IS NOT DISTINCT FROM v_wb
   LIMIT 1;

  IF v_dup IS NOT NULL THEN
    RAISE EXCEPTION
      'spec block already stored on configuration %: same engine, transmission, drivetrain and dimensions in production year %',
      v_dup, v_py
      USING ERRCODE = 'unique_violation';
  END IF;
END $$;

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

-- the lookup the check runs on every write
CREATE INDEX IF NOT EXISTS ix_vehicle_configurations_spec_block
  ON vehicle_configurations (engine_configuration_id, transmission_id, drivetrain_id);

COMMENT ON FUNCTION assert_spec_block_unique(uuid) IS
  'D3: rejects a second configuration with the same engine, transmission, drivetrain and dimensions in one production year, whatever the trim.';

-- Down Migration

DROP TRIGGER IF EXISTS trg_dimensions_spec_block ON dimensions;
DROP TRIGGER IF EXISTS trg_vehicle_configurations_spec_block ON vehicle_configurations;
DROP FUNCTION IF EXISTS dimensions_spec_block_check();
DROP FUNCTION IF EXISTS vehicle_configurations_spec_block_check();
DROP FUNCTION IF EXISTS assert_spec_block_unique(uuid);
DROP INDEX IF EXISTS ix_vehicle_configurations_spec_block;

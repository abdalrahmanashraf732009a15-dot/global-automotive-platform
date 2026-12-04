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
-- Both run the same check.
--
-- Hardening (reviewer finding A on PR #34)
-- ----------------------------------------
-- 1. Nothing is skipped for a missing or empty dimensions row. The check runs on every
--    write, and the four dimension columns are compared NULL-safely with
--    `IS NOT DISTINCT FROM` against a LEFT JOIN, so "no dimensions row" is a value
--    (four NULLs) that only matches another configuration that also has none. The earlier
--    version returned early in that case, which let two identical configurations through
--    as soon as both lacked dimensions.
-- 2. The three powertrain columns are compared NULL-safely too, through identity keys that
--    are `IS NOT DISTINCT FROM`-comparable text. `engine_configuration_id`,
--    `transmission_id` and `drivetrain_id` are NOT NULL in the schema, so this costs
--    nothing today; it stops the check from silently skipping a component if a column is
--    ever relaxed, and it is what makes the engine-content rule below expressible.
-- 3. Concurrent writers cannot both pass. The check takes
--    `pg_advisory_xact_lock(hashtextextended(<spec block key>, 0))` before it looks for a
--    duplicate, so two transactions inserting the same spec block are serialised: the
--    second one blocks until the first commits, then sees the committed row and raises.
--    Without the lock, two inserts that both started before either committed would each
--    find nothing and both succeed.
--
-- Remaining limit, stated rather than implied: `engine_configuration_id` is not the same
-- thing as "one engine". Two `engine_configurations` rows can point at two `engines` rows
-- that describe the same engine, so comparing ids alone would let the same vehicle be
-- stored twice. The identity key therefore compares engine *content* (displacement,
-- cylinders, fuel type, aspiration, power, torque) when any of it is published, and falls
-- back to the id only when all six are unknown, because then there is nothing else to
-- compare. That is the residual gap: two configurations whose engines are different rows
-- with identical published content are treated as one spec block (intended), and two whose
-- engines are different rows with no published content at all are treated as two (not
-- detectable). A test for each side is in packages/db/tests/constraint_tests.sql.

CREATE OR REPLACE FUNCTION engine_identity_key(p_engine_configuration uuid) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT CASE
           WHEN ec.id IS NULL THEN NULL
           WHEN coalesce(eng.displacement_cc::text, eng.cylinders::text, eng.fuel_type,
                         eng.aspiration, ec.power_hp::text, ec.torque_nm::text) IS NULL
             THEN 'id:' || ec.id::text
           ELSE 'content:' || concat_ws('|', eng.displacement_cc, eng.cylinders, eng.fuel_type,
                                        eng.aspiration, ec.power_hp, ec.torque_nm)
         END
    FROM engine_configurations ec
    LEFT JOIN engines eng ON eng.id = ec.engine_id
   WHERE ec.id = p_engine_configuration
$$;

CREATE OR REPLACE FUNCTION transmission_identity_key(p_transmission uuid) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT CASE
           WHEN tr.id IS NULL THEN NULL
           WHEN coalesce(tr.type, tr.gears::text, tr.name) IS NULL THEN 'id:' || tr.id::text
           ELSE 'content:' || concat_ws('|', tr.type, tr.gears, tr.name)
         END
    FROM transmissions tr
   WHERE tr.id = p_transmission
$$;

CREATE OR REPLACE FUNCTION drivetrain_identity_key(p_drivetrain uuid) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT CASE
           WHEN dr.id IS NULL THEN NULL
           WHEN coalesce(dr.code, dr.name) IS NULL THEN 'id:' || dr.id::text
           ELSE 'content:' || concat_ws('|', dr.code, dr.name)
         END
    FROM drivetrains dr
   WHERE dr.id = p_drivetrain
$$;

CREATE OR REPLACE FUNCTION assert_spec_block_unique(p_configuration uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_py        uuid;
  v_engine    uuid;
  v_trans     uuid;
  v_drive     uuid;
  v_len       int;
  v_wid       int;
  v_hgt       int;
  v_wb        int;
  v_eng_key   text;
  v_tr_key    text;
  v_dr_key    text;
  v_key       text;
  v_dup       uuid;
BEGIN
  SELECT t.production_year_id, c.engine_configuration_id, c.transmission_id, c.drivetrain_id
    INTO v_py, v_engine, v_trans, v_drive
    FROM vehicle_configurations c
    JOIN trims t ON t.id = c.trim_id
   WHERE c.id = p_configuration;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- no early return here: a configuration with no dimensions row has four NULL dimensions,
  -- which is a value the comparison below handles
  SELECT d.length_mm, d.width_mm, d.height_mm, d.wheelbase_mm
    INTO v_len, v_wid, v_hgt, v_wb
    FROM dimensions d
   WHERE d.vehicle_configuration_id = p_configuration;

  v_eng_key := engine_identity_key(v_engine);
  v_tr_key  := transmission_identity_key(v_trans);
  v_dr_key  := drivetrain_identity_key(v_drive);
  v_key := concat_ws('#', v_py, v_eng_key, v_tr_key, v_dr_key,
                     coalesce(v_len::text, '-'), coalesce(v_wid::text, '-'),
                     coalesce(v_hgt::text, '-'), coalesce(v_wb::text, '-'));

  -- serialise writers on this spec block before looking for a duplicate
  PERFORM pg_advisory_xact_lock(hashtextextended(v_key, 0));

  SELECT c2.id
    INTO v_dup
    FROM vehicle_configurations c2
    JOIN trims t2 ON t2.id = c2.trim_id
    LEFT JOIN dimensions d2 ON d2.vehicle_configuration_id = c2.id
   WHERE c2.id <> p_configuration
     AND t2.production_year_id        IS NOT DISTINCT FROM v_py
     AND d2.length_mm                 IS NOT DISTINCT FROM v_len
     AND d2.width_mm                  IS NOT DISTINCT FROM v_wid
     AND d2.height_mm                 IS NOT DISTINCT FROM v_hgt
     AND d2.wheelbase_mm              IS NOT DISTINCT FROM v_wb
     AND engine_identity_key(c2.engine_configuration_id)  IS NOT DISTINCT FROM v_eng_key
     AND transmission_identity_key(c2.transmission_id)    IS NOT DISTINCT FROM v_tr_key
     AND drivetrain_identity_key(c2.drivetrain_id)        IS NOT DISTINCT FROM v_dr_key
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
  'D3: rejects a second configuration with the same engine, transmission, drivetrain and dimensions in one production year, whatever the trim. Compares every component NULL-safely, also when the dimensions row is missing, and serialises writers with an advisory lock.';
COMMENT ON FUNCTION engine_identity_key(uuid) IS
  'Engine identity for the D3 key: published engine content when any is known, the engine_configuration id only when nothing is.';

-- Down Migration

DROP TRIGGER IF EXISTS trg_dimensions_spec_block ON dimensions;
DROP TRIGGER IF EXISTS trg_vehicle_configurations_spec_block ON vehicle_configurations;
DROP FUNCTION IF EXISTS dimensions_spec_block_check();
DROP FUNCTION IF EXISTS vehicle_configurations_spec_block_check();
DROP FUNCTION IF EXISTS assert_spec_block_unique(uuid);
DROP FUNCTION IF EXISTS engine_identity_key(uuid);
DROP FUNCTION IF EXISTS transmission_identity_key(uuid);
DROP FUNCTION IF EXISTS drivetrain_identity_key(uuid);
DROP INDEX IF EXISTS ix_vehicle_configurations_spec_block;

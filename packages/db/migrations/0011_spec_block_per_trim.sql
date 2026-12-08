-- Up Migration
-- ---------------------------------------------------------------------------
-- 0011: the spec block is unique per trim, not per production year.
--
-- The conflict, found while importing Toyota Egypt's own Corolla page: that page prints four
-- grades (Active, Comfort, Smart, Elegance) with one engine, one set of published dimensions
-- and four different prices. The 0003 rule keyed a spec block on production year, engine,
-- transmission, drivetrain and dimensions, with the trim deliberately out of the key, so
-- three of those four grades were refused as duplicates of the first and their prices could
-- not be stored at all, because a price hangs off a configuration.
--
-- The repository's own dedupe rule already says the opposite: tools/dataset/rowcounts.py
-- records that "the Nissan grades that share a spec block but publish a different price each:
-- a price is part of the row, so those are not duplicates". Two grades of one model that
-- differ in equipment and price are two cars, not one car stored twice.
--
-- So the key gains the trim. What the rule refuses is unchanged in substance: a second
-- configuration on the SAME trim with the same engine, transmission, drivetrain and
-- dimensions is still refused, because that is the same car stored twice. What changes is
-- that a different grade of the same production year is representable, and keeps its own
-- price. Nothing else about the rule moves: the engine, transmission and drivetrain
-- comparisons are still on content (engine_identity_key and friends), a missing component is
-- still a value in the key rather than an omission, and the advisory lock is still taken on
-- the same key.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION assert_spec_block_unique(p_configuration uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_py        uuid;
  v_trim      uuid;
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
  SELECT t.production_year_id, t.id, c.engine_configuration_id, c.transmission_id, c.drivetrain_id
    INTO v_py, v_trim, v_engine, v_trans, v_drive
    FROM vehicle_configurations c
    JOIN trims t ON t.id = c.trim_id
   WHERE c.id = p_configuration;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT d.length_mm, d.width_mm, d.height_mm, d.wheelbase_mm
    INTO v_len, v_wid, v_hgt, v_wb
    FROM dimensions d
   WHERE d.vehicle_configuration_id = p_configuration;

  v_eng_key := engine_identity_key(v_engine);
  v_tr_key  := transmission_identity_key(v_trans);
  v_dr_key  := drivetrain_identity_key(v_drive);

  -- A missing component is a value in the key, not an omission from it. Since 0006 a
  -- configuration may carry no engine, no transmission or no drivetrain at all, and two
  -- such rows on one trim are the same spec block only if everything else matches too.
  v_key := concat_ws('#', v_py, v_trim,
                     coalesce(v_eng_key, '-'), coalesce(v_tr_key, '-'), coalesce(v_dr_key, '-'),
                     coalesce(v_len::text, '-'), coalesce(v_wid::text, '-'),
                     coalesce(v_hgt::text, '-'), coalesce(v_wb::text, '-'));

  PERFORM pg_advisory_xact_lock(hashtextextended(v_key, 0));

  SELECT c2.id
    INTO v_dup
    FROM vehicle_configurations c2
    JOIN trims t2 ON t2.id = c2.trim_id
    LEFT JOIN dimensions d2 ON d2.vehicle_configuration_id = c2.id
   WHERE c2.id <> p_configuration
     AND t2.production_year_id        IS NOT DISTINCT FROM v_py
     AND t2.id                        IS NOT DISTINCT FROM v_trim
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
      'spec block already stored on configuration %: same trim, engine, transmission, drivetrain and dimensions in production year %',
      v_dup, v_py
      USING ERRCODE = 'unique_violation';
  END IF;
END $$;

-- Down Migration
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

  SELECT d.length_mm, d.width_mm, d.height_mm, d.wheelbase_mm
    INTO v_len, v_wid, v_hgt, v_wb
    FROM dimensions d
   WHERE d.vehicle_configuration_id = p_configuration;

  v_eng_key := engine_identity_key(v_engine);
  v_tr_key  := transmission_identity_key(v_trans);
  v_dr_key  := drivetrain_identity_key(v_drive);

  v_key := concat_ws('#', v_py,
                     coalesce(v_eng_key, '-'), coalesce(v_tr_key, '-'), coalesce(v_dr_key, '-'),
                     coalesce(v_len::text, '-'), coalesce(v_wid::text, '-'),
                     coalesce(v_hgt::text, '-'), coalesce(v_wb::text, '-'));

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

-- Up Migration
-- ---------------------------------------------------------------------------
-- 0065 — closing the specification-field gaps 0050 named and 0064 left open
--
-- Inventory first (the register in docs/migrations-numbering.md is the
-- authority): 0050 added the reviewer's A-E specification fields on
-- vehicle_configurations and named its own gaps in its header and column
-- comments. 0064 then closed several of them — per-field provenance
-- (field_provenance), canonical engines.fuel_type, consumption/range cycles,
-- battery gross/usable with structured charge power and SOC windows, and the
-- controlled airbag_positions vocabulary. What 0064 did not close, and what
-- this migration closes without editing any published migration:
--
--   1. The fuel/octane rule. 0050: octane is populated only for a documented
--      petrol octane (hybrid and plug-in hybrid included when their petrol
--      requirement is stated), never for diesel or electric — and "it does
--      not enforce the fuel/octane null rule across tables ... until somebody
--      decides a trigger is wanted". This is that trigger, deferred to commit
--      so an import may write the configuration and the engine's fuel in
--      either order inside one transaction, plus a fail-closed pre-check:
--      a database already holding octane on a non-petrol (or unstated-fuel)
--      configuration stops here for an explicit data decision instead of
--      being silently grandfathered or rewritten.
--   2. The octane raw figure. 0050's F1: "the raw number the source printed,
--      its scale (RON or AKI) and whether the value was converted ... have
--      nowhere to go yet". field_provenance can hold the raw text, but the
--      scale/conversion was not structured or checkable. Three qualifier
--      columns now hold it, coherent with octane_rating by CHECK: RON means
--      unconverted and equal to the rating; AKI means converted. An AKI pair
--      outside 0050's defined table (87->91, 91->95, 93->98) stays storable
--      only as a converted value whose individually documented conversion
--      belongs in field_provenance, and the unqualified view flags it.
--      A legacy rating with no qualifier columns stays stored and is flagged
--      octane_unqualified, the same stored-but-unqualified rule 0064 fixed
--      for cycles and charge times; nothing is backfilled or guessed.
--   3. The equipment qualifiers 0050 said were "not recorded here":
--      which end the parking sensors are on, wired versus wireless for
--      Apple CarPlay and Android Auto, which seats are powered, and the
--      audio system's brand. Each qualifier is a closed set (brand is free
--      text, as the source words it) with a not_stated member, and a CHECK
--      refuses a qualifier beside a boolean that is not true: a position
--      for sensors the source says are absent is a contradiction, not data.
--      A true boolean with a NULL/not_stated qualifier is legacy-unqualified
--      and flagged in the view, never completed by guessing.
--   4. Contradictions the A-E columns could previously store: blank or
--      whitespace-only free text masquerading as a stated value (NULL is
--      "not stated"; '' is not a suspension type), airbag_count = 0 beside
--      named airbag positions, duplicated airbag position codes, and a
--      usable battery capacity larger than the gross capacity (0064 split
--      the two bases but never ordered them).
--
-- What this deliberately does NOT do:
--   * it invents no vocabulary for suspension, brake, wheel-material or
--     upholstery free text. 0050 left those open on purpose ("no enum is
--     invented", "leather, leatherette and synthetic leather are not
--     collapsed"); closing them needs the reviewer's agreed set, not a guess
--     here. The non-blank checks above are the part that needs no decision.
--   * it adds no ceiling to any figure (0050's sign-checks-only rule stands)
--     and no combined-between-city-and-highway rule: figures from different
--     cycles are not ordered by arithmetic.
--   * it writes, backfills and deletes no value. Every new column is NULL on
--     every existing row. The pre-checks only count and refuse.
--   * it does not force charge-time qualification: 0064/D27 fixed that a
--     value may be stored unqualified and reported; the view already flags
--     charge times without power/SOC.
--   * it claims nothing about production: the applied schema level there is
--     not proven from the repository, plain ADD/CREATE statements fail
--     closed on divergence, and no model batch is imported by this change.
--
-- Number: 0065 is the next free number above 0064 in the register; it is
-- reserved there and in docs/architecture/decisions.md (D28) in this same
-- change, as the register's rules require.
--
-- Rollback refuses while any row carries a value in a column this migration
-- added (the 0050/0064 pattern, under an ACCESS EXCLUSIVE lock so the count
-- and the drops are one decision), restores 0064's unqualified view and the
-- 0050 column comments verbatim, and drops only what 0065 created. On an
-- empty database up/down/up round-trips.
-- ---------------------------------------------------------------------------

-- Fail closed on data that already contradicts the rules below. Each count
-- is named; deciding those rows is a data decision, not this migration's.
DO $$
DECLARE
  bad_octane int;
  blank_text int;
  bad_airbags int;
  bad_battery int;
BEGIN
  SELECT count(*) INTO bad_octane
    FROM vehicle_configurations vc
    LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
    LEFT JOIN engines e ON e.id = ec.engine_id
   WHERE vc.octane_rating IS NOT NULL
     AND NOT (e.fuel_type IN ('petrol', 'hybrid', 'plug_in_hybrid')
              OR (ec.electrification = 'range_extender'
                  AND e.fuel_type IN ('petrol', 'electric')));
  IF bad_octane > 0 THEN
    RAISE EXCEPTION '0065 refuses to apply: % configuration(s) carry octane_rating without a documented petrol fuel (diesel, electric, hydrogen or unstated). Decide those rows first; this migration will not rewrite them', bad_octane
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO blank_text
    FROM vehicle_configurations vc
   WHERE (vc.front_suspension_type IS NOT NULL AND btrim(vc.front_suspension_type) = '')
      OR (vc.rear_suspension_type IS NOT NULL AND btrim(vc.rear_suspension_type) = '')
      OR (vc.front_brake_type IS NOT NULL AND btrim(vc.front_brake_type) = '')
      OR (vc.rear_brake_type IS NOT NULL AND btrim(vc.rear_brake_type) = '')
      OR (vc.tyre_size_front IS NOT NULL AND btrim(vc.tyre_size_front) = '')
      OR (vc.tyre_size_rear IS NOT NULL AND btrim(vc.tyre_size_rear) = '')
      OR (vc.wheel_material IS NOT NULL AND btrim(vc.wheel_material) = '')
      OR (vc.upholstery_material IS NOT NULL AND btrim(vc.upholstery_material) = '');
  IF blank_text > 0 THEN
    RAISE EXCEPTION '0065 refuses to apply: % configuration(s) carry blank specification text where NULL means not stated. Decide those rows first', blank_text
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO bad_airbags
    FROM vehicle_configurations vc
   WHERE vc.airbag_positions IS NOT NULL
     AND (vc.airbag_count = 0
          OR cardinality(vc.airbag_positions) <>
             (SELECT count(DISTINCT p) FROM unnest(vc.airbag_positions) AS p));
  IF bad_airbags > 0 THEN
    RAISE EXCEPTION '0065 refuses to apply: % configuration(s) name airbag positions beside airbag_count = 0 or repeat a position code. Decide those rows first', bad_airbags
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO bad_battery
    FROM vehicle_configurations vc
   WHERE vc.battery_capacity_gross_kwh IS NOT NULL
     AND vc.battery_capacity_usable_kwh IS NOT NULL
     AND vc.battery_capacity_usable_kwh > vc.battery_capacity_gross_kwh;
  IF bad_battery > 0 THEN
    RAISE EXCEPTION '0065 refuses to apply: % configuration(s) state a usable battery capacity larger than the gross capacity. Decide those rows first', bad_battery
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

-- Qualifier columns. Plain ADD COLUMN, never IF NOT EXISTS (0050's rule).
ALTER TABLE vehicle_configurations
  ADD COLUMN octane_source_value numeric(5, 2),
  ADD COLUMN octane_source_scale text,
  ADD COLUMN octane_converted boolean,
  ADD COLUMN parking_sensors_position text,
  ADD COLUMN apple_carplay_connection text,
  ADD COLUMN android_auto_connection text,
  ADD COLUMN power_seats_scope text,
  ADD COLUMN audio_system_brand text;

-- A CHECK cannot contain a subquery, so the duplicate-code rule reads
-- through an immutable helper, the car_spec_map_body (0064) pattern.
CREATE FUNCTION car_spec_array_has_no_duplicates(values_in text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT values_in IS NULL
      OR cardinality(values_in) =
         (SELECT count(DISTINCT v) FROM unnest(values_in) AS v)
$$;
COMMENT ON FUNCTION car_spec_array_has_no_duplicates(text[]) IS
  'True when the array is NULL or holds no repeated code; backs the airbag_positions duplicate check (0065).';

ALTER TABLE vehicle_configurations
  ADD CONSTRAINT ck_vcfg_octane_source_scale CHECK (
    octane_source_scale IS NULL OR octane_source_scale IN ('ron', 'aki')),
  ADD CONSTRAINT ck_vcfg_octane_qualifier CHECK (
    (octane_rating IS NULL
     AND octane_source_value IS NULL
     AND octane_source_scale IS NULL
     AND octane_converted IS NULL)
    OR (octane_rating IS NOT NULL
        AND ((octane_source_value IS NULL
              AND octane_source_scale IS NULL
              AND octane_converted IS NULL)
             OR (octane_source_value > 0
                 AND ((octane_source_scale = 'ron'
                       AND octane_converted = false
                       AND octane_source_value = octane_rating)
                      OR (octane_source_scale = 'aki'
                          AND octane_converted = true)))))),
  ADD CONSTRAINT ck_vcfg_parking_sensors_position CHECK (
    parking_sensors_position IS NULL
    OR (parking_sensors IS TRUE
        AND parking_sensors_position IN ('front', 'rear', 'front_and_rear', 'not_stated'))),
  ADD CONSTRAINT ck_vcfg_apple_carplay_connection CHECK (
    apple_carplay_connection IS NULL
    OR (apple_carplay IS TRUE
        AND apple_carplay_connection IN ('wired', 'wireless', 'wired_and_wireless', 'not_stated'))),
  ADD CONSTRAINT ck_vcfg_android_auto_connection CHECK (
    android_auto_connection IS NULL
    OR (android_auto IS TRUE
        AND android_auto_connection IN ('wired', 'wireless', 'wired_and_wireless', 'not_stated'))),
  ADD CONSTRAINT ck_vcfg_power_seats_scope CHECK (
    power_seats_scope IS NULL
    OR (power_seats IS TRUE
        AND power_seats_scope IN ('driver_only', 'front_seats', 'front_and_rear', 'not_stated'))),
  ADD CONSTRAINT ck_vcfg_audio_system_brand CHECK (
    audio_system_brand IS NULL OR btrim(audio_system_brand) <> ''),
  ADD CONSTRAINT ck_vcfg_spec_text_not_blank CHECK (
    (front_suspension_type IS NULL OR btrim(front_suspension_type) <> '')
    AND (rear_suspension_type IS NULL OR btrim(rear_suspension_type) <> '')
    AND (front_brake_type IS NULL OR btrim(front_brake_type) <> '')
    AND (rear_brake_type IS NULL OR btrim(rear_brake_type) <> '')
    AND (tyre_size_front IS NULL OR btrim(tyre_size_front) <> '')
    AND (tyre_size_rear IS NULL OR btrim(tyre_size_rear) <> '')
    AND (wheel_material IS NULL OR btrim(wheel_material) <> '')
    AND (upholstery_material IS NULL OR btrim(upholstery_material) <> '')),
  ADD CONSTRAINT ck_vcfg_airbag_count_positions CHECK (
    airbag_positions IS NULL OR airbag_count IS DISTINCT FROM 0),
  ADD CONSTRAINT ck_vcfg_airbag_positions_no_duplicates CHECK (
    car_spec_array_has_no_duplicates(airbag_positions)),
  ADD CONSTRAINT ck_vcfg_battery_usable_not_above_gross CHECK (
    battery_capacity_gross_kwh IS NULL
    OR battery_capacity_usable_kwh IS NULL
    OR battery_capacity_usable_kwh <= battery_capacity_gross_kwh);

COMMENT ON COLUMN vehicle_configurations.octane_source_value IS
  'The octane number exactly as the source printed it, before any conversion. NULL beside a rating means a legacy unqualified rating (flagged, never completed by guessing); the full evidence belongs in field_provenance (0065, closing 0050 F1).';
COMMENT ON COLUMN vehicle_configurations.octane_source_scale IS
  'Scale of octane_source_value: ron or aki. A RON figure is quoted unconverted and equals octane_rating; an AKI figure is converted (0065).';
COMMENT ON COLUMN vehicle_configurations.octane_converted IS
  'True only when octane_rating was converted from an AKI source figure. The defined table is 87 AKI -> 91 RON, 91 AKI -> 95 RON, 93 AKI -> 98 RON; any other AKI pair needs its individually documented conversion in field_provenance and is flagged in car_spec_unqualified_configurations (0065).';
COMMENT ON COLUMN vehicle_configurations.parking_sensors_position IS
  'Which end the parking sensors are on: front, rear, front_and_rear, or not_stated when the source states sensors but not the end. Only beside parking_sensors = true (0065).';
COMMENT ON COLUMN vehicle_configurations.apple_carplay_connection IS
  'Apple CarPlay connection: wired, wireless, wired_and_wireless, or not_stated. Only beside apple_carplay = true (0065).';
COMMENT ON COLUMN vehicle_configurations.android_auto_connection IS
  'Android Auto connection: wired, wireless, wired_and_wireless, or not_stated. Only beside android_auto = true (0065).';
COMMENT ON COLUMN vehicle_configurations.power_seats_scope IS
  'Which seats are electrically adjustable: driver_only, front_seats, front_and_rear, or not_stated. Only beside power_seats = true (0065).';
COMMENT ON COLUMN vehicle_configurations.audio_system_brand IS
  'Audio system brand as the source words it, free text. Independent of speaker_count: a source may state either without the other, and neither is invented from the other (0065).';

-- The 0050 comments that said these qualifiers had nowhere to go.
COMMENT ON COLUMN vehicle_configurations.octane_rating IS
  'Octane rating in RON: 91, 92, 95, 98 or 100, as the source states it. There is no assumed equivalence between scales: a RON figure is quoted, and an AKI figure is not treated as RON. One approximate table is defined, for exactly these three explicit AKI inputs and no others: 87 AKI -> 91 RON, 91 AKI -> 95 RON, 93 AKI -> 98 RON. It is a mapping chosen for this purpose, not a physical equivalence and not something the source said, and it is not extended: any other known AKI input may be converted only with an individually documented conversion. Everything else is NULL with the reason recorded, including any input whose conversion would fall outside the check; nothing is rounded to fit. The raw number the source printed, its scale and whether the value was converted live in octane_source_value, octane_source_scale and octane_converted, with the evidence in field_provenance (0065). Populated only for a documented petrol octane, which includes hybrid and plug-in hybrid when their petrol requirement is stated explicitly, and never for diesel or electric; a deferred trigger enforces that across engines.fuel_type (0065). NULL never means "assume 95" (0050).';
COMMENT ON COLUMN vehicle_configurations.parking_sensors IS
  'Parking sensors fitted, same true/false/NULL rule as abs. Which end they are on is parking_sensors_position (0065).';
COMMENT ON COLUMN vehicle_configurations.apple_carplay IS
  'Apple CarPlay, same true/false/NULL rule as abs. Wired versus wireless is apple_carplay_connection (0065).';
COMMENT ON COLUMN vehicle_configurations.android_auto IS
  'Android Auto, same true/false/NULL rule as abs. Wired versus wireless is android_auto_connection (0065).';
COMMENT ON COLUMN vehicle_configurations.speaker_count IS
  'Number of speakers the source states. NULL when it states none; the audio system''s brand is audio_system_brand (0065).';
COMMENT ON COLUMN vehicle_configurations.power_seats IS
  'Electrically adjustable seats, same true/false/NULL rule as abs. Which seats are powered is power_seats_scope (0065).';

-- The cross-table fuel/octane gate. Deferred constraint triggers on all
-- three tables that can change the answer, checking the committed state:
-- the configuration's octane/engine link, the engine configuration's engine
-- or electrification, and the engine's fuel. A range extender's petrol
-- generator may state an octane beside an electric fuel_type; diesel,
-- hydrogen, plain electric and an unstated fuel may not.
CREATE FUNCTION validate_octane_fuel() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE violations int;
BEGIN
  SELECT count(*) INTO violations
    FROM vehicle_configurations vc
    LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
    LEFT JOIN engines e ON e.id = ec.engine_id
   WHERE vc.octane_rating IS NOT NULL
     AND NOT (e.fuel_type IN ('petrol', 'hybrid', 'plug_in_hybrid')
              OR (ec.electrification = 'range_extender'
                  AND e.fuel_type IN ('petrol', 'electric')))
     AND CASE TG_TABLE_NAME
           WHEN 'vehicle_configurations' THEN vc.id = NEW.id
           WHEN 'engine_configurations' THEN vc.engine_configuration_id = NEW.id
           ELSE ec.engine_id = NEW.id
         END;
  IF violations > 0 THEN
    RAISE EXCEPTION 'octane_rating requires a documented petrol fuel: % configuration(s) would carry an octane beside diesel, electric, hydrogen or unstated fuel (0050 rule, enforced by 0065)', violations
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
COMMENT ON FUNCTION validate_octane_fuel() IS
  'Deferred gate for the 0050 fuel/octane rule: octane only beside petrol, hybrid, plug-in hybrid, or a range extender with a petrol generator; never diesel, plain electric, hydrogen or unstated fuel (0065).';
CREATE CONSTRAINT TRIGGER trg_vcfg_octane_fuel
  AFTER INSERT OR UPDATE OF octane_rating, engine_configuration_id
  ON vehicle_configurations
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION validate_octane_fuel();
CREATE CONSTRAINT TRIGGER trg_engine_cfg_octane_fuel
  AFTER UPDATE OF engine_id, electrification
  ON engine_configurations
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION validate_octane_fuel();
CREATE CONSTRAINT TRIGGER trg_engines_octane_fuel
  AFTER UPDATE OF fuel_type
  ON engines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION validate_octane_fuel();

-- The unqualified view gains the 0050 qualifier flags; every 0064 column
-- keeps its name, type and position, the new flags append after them.
DROP VIEW car_spec_unqualified_configurations;
CREATE VIEW car_spec_unqualified_configurations AS
SELECT vc.id AS vehicle_configuration_id,
       (d.width_mm IS NOT NULL AND d.width_body_mm IS NULL
        AND d.width_with_mirrors_mm IS NULL) AS legacy_width_undefined,
       (vc.battery_capacity_kwh IS NOT NULL
        AND vc.battery_capacity_gross_kwh IS NULL
        AND vc.battery_capacity_usable_kwh IS NULL) AS legacy_battery_undefined,
       (vc.consumption_cycle = 'not_stated') AS consumption_unqualified,
       (vc.electric_range_cycle = 'not_stated') AS electric_range_unqualified,
       (vc.charge_time_ac_hours IS NOT NULL
        AND (vc.charge_ac_power_kw IS NULL OR vc.charge_ac_soc_from_pct IS NULL
             OR vc.charge_ac_soc_to_pct IS NULL)) AS charge_ac_unqualified,
       (vc.charge_time_dc_minutes IS NOT NULL
        AND (vc.charge_dc_power_kw IS NULL OR vc.charge_dc_soc_from_pct IS NULL
             OR vc.charge_dc_soc_to_pct IS NULL)) AS charge_dc_unqualified,
       ((ec.electrification = 'fuel_cell' OR e.fuel_type = 'hydrogen_fuel_cell')
        AND EXISTS (
          SELECT 1 FROM unnest(ARRAY[
            'hydrogen_tank_capacity_kg', 'hydrogen_tank_count',
            'hydrogen_storage_pressure_bar', 'fuel_cell_power_kw',
            'hydrogen_range_km', 'hydrogen_consumption_kg_per_100km',
            'hydrogen_refuel_time_minutes']) AS hf(field_code)
           WHERE NOT EXISTS (
             SELECT 1 FROM field_provenance p
              WHERE p.entity_type = 'vehicle_configuration' AND p.entity_id = vc.id
                AND p.field_code = hf.field_code AND p.is_active
                AND p.resolution_status IN
                  ('value_verified', 'not_published_by_source', 'not_applicable', 'derived_value'))))
         AS hydrogen_incomplete,
       (vm.body_style = 'pickup' AND EXISTS (
          SELECT 1 FROM unnest(ARRAY[
            'pickup_bed_length_mm', 'pickup_bed_width_mm', 'pickup_bed_height_mm',
            'payload_kg', 'towing_braked_kg', 'towing_unbraked_kg']) AS pf(field_code)
           WHERE NOT EXISTS (
             SELECT 1 FROM field_provenance p
              WHERE p.entity_type IN ('vehicle_configuration', 'dimensions')
                AND p.entity_id IN (vc.id, d.id)
                AND p.field_code = pf.field_code AND p.is_active
                AND p.resolution_status IN
                  ('value_verified', 'not_published_by_source', 'not_applicable', 'derived_value'))))
         AS pickup_incomplete,
       (SELECT count(*)::int FROM car_spec_value_quarantine q
         WHERE q.action = 'unresolved'
           AND ((q.entity_type = 'vehicle_configuration' AND q.entity_id = vc.id)
                OR (q.entity_type = 'vehicle_model' AND q.entity_id = vm.id)
                OR (q.entity_type = 'engine' AND q.entity_id = e.id)
                OR (q.entity_type = 'engine_configuration' AND q.entity_id = ec.id)))
         AS unresolved_canonical_values,
       (vc.octane_rating IS NOT NULL AND vc.octane_source_scale IS NULL)
         AS octane_unqualified,
       COALESCE(vc.octane_source_scale = 'aki'
        AND NOT ((vc.octane_source_value = 87 AND vc.octane_rating = 91)
                 OR (vc.octane_source_value = 91 AND vc.octane_rating = 95)
                 OR (vc.octane_source_value = 93 AND vc.octane_rating = 98)), false)
         AS octane_conversion_outside_table,
       (vc.parking_sensors IS TRUE
        AND (vc.parking_sensors_position IS NULL
             OR vc.parking_sensors_position = 'not_stated'))
         AS parking_sensors_position_unqualified,
       (vc.apple_carplay IS TRUE
        AND (vc.apple_carplay_connection IS NULL
             OR vc.apple_carplay_connection = 'not_stated'))
         AS apple_carplay_connection_unqualified,
       (vc.android_auto IS TRUE
        AND (vc.android_auto_connection IS NULL
             OR vc.android_auto_connection = 'not_stated'))
         AS android_auto_connection_unqualified,
       (vc.power_seats IS TRUE
        AND (vc.power_seats_scope IS NULL
             OR vc.power_seats_scope = 'not_stated'))
         AS power_seats_scope_unqualified
  FROM vehicle_configurations vc
  JOIN trims t ON t.id = vc.trim_id
  JOIN production_years py ON py.id = t.production_year_id
  LEFT JOIN generations g ON g.id = py.generation_id
  JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
  LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
  LEFT JOIN engines e ON e.id = ec.engine_id
  LEFT JOIN dimensions d ON d.vehicle_configuration_id = vc.id;
COMMENT ON VIEW car_spec_unqualified_configurations IS
  'Per-configuration qualification gaps: legacy undefined width/battery, not_stated cycles, charge times without power/SOC, incomplete hydrogen/pickup resolution, unresolved canonical values, and the 0050 qualifier gaps (octane scale/conversion, parking-sensor end, CarPlay/Android Auto connection, powered-seat scope). Any true flag or unresolved count blocks completeness (0064, 0065).';

-- Down Migration
-- THIS REFUSES RATHER THAN DELETES, the 0050/0064 pattern: dropping the
-- qualifier columns on a database that has started using them destroys the
-- only copy of those values. The scan runs under an ACCESS EXCLUSIVE lock
-- taken first, so a write cannot commit between the count and the drops.
-- Plain DROP (never IF EXISTS) so a divergence fails loudly. 0064's view
-- and the 0050 column comments are restored verbatim.
LOCK TABLE vehicle_configurations IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE filled int;
BEGIN
  SELECT count(*) INTO filled
    FROM vehicle_configurations vc
   WHERE vc.octane_source_value IS NOT NULL
      OR vc.octane_source_scale IS NOT NULL
      OR vc.octane_converted IS NOT NULL
      OR vc.parking_sensors_position IS NOT NULL
      OR vc.apple_carplay_connection IS NOT NULL
      OR vc.android_auto_connection IS NOT NULL
      OR vc.power_seats_scope IS NOT NULL
      OR vc.audio_system_brand IS NOT NULL;
  IF filled > 0 THEN
    RAISE EXCEPTION '0065 cannot be reversed: % configuration row(s) carry a value in a column this migration added. Dropping the columns would delete those values; decide them first. This migration will not drop data to fit a rollback', filled
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

DROP VIEW car_spec_unqualified_configurations;
CREATE VIEW car_spec_unqualified_configurations AS
SELECT vc.id AS vehicle_configuration_id,
       (d.width_mm IS NOT NULL AND d.width_body_mm IS NULL
        AND d.width_with_mirrors_mm IS NULL) AS legacy_width_undefined,
       (vc.battery_capacity_kwh IS NOT NULL
        AND vc.battery_capacity_gross_kwh IS NULL
        AND vc.battery_capacity_usable_kwh IS NULL) AS legacy_battery_undefined,
       (vc.consumption_cycle = 'not_stated') AS consumption_unqualified,
       (vc.electric_range_cycle = 'not_stated') AS electric_range_unqualified,
       (vc.charge_time_ac_hours IS NOT NULL
        AND (vc.charge_ac_power_kw IS NULL OR vc.charge_ac_soc_from_pct IS NULL
             OR vc.charge_ac_soc_to_pct IS NULL)) AS charge_ac_unqualified,
       (vc.charge_time_dc_minutes IS NOT NULL
        AND (vc.charge_dc_power_kw IS NULL OR vc.charge_dc_soc_from_pct IS NULL
             OR vc.charge_dc_soc_to_pct IS NULL)) AS charge_dc_unqualified,
       ((ec.electrification = 'fuel_cell' OR e.fuel_type = 'hydrogen_fuel_cell')
        AND EXISTS (
          SELECT 1 FROM unnest(ARRAY[
            'hydrogen_tank_capacity_kg', 'hydrogen_tank_count',
            'hydrogen_storage_pressure_bar', 'fuel_cell_power_kw',
            'hydrogen_range_km', 'hydrogen_consumption_kg_per_100km',
            'hydrogen_refuel_time_minutes']) AS hf(field_code)
           WHERE NOT EXISTS (
             SELECT 1 FROM field_provenance p
              WHERE p.entity_type = 'vehicle_configuration' AND p.entity_id = vc.id
                AND p.field_code = hf.field_code AND p.is_active
                AND p.resolution_status IN
                  ('value_verified', 'not_published_by_source', 'not_applicable', 'derived_value'))))
         AS hydrogen_incomplete,
       (vm.body_style = 'pickup' AND EXISTS (
          SELECT 1 FROM unnest(ARRAY[
            'pickup_bed_length_mm', 'pickup_bed_width_mm', 'pickup_bed_height_mm',
            'payload_kg', 'towing_braked_kg', 'towing_unbraked_kg']) AS pf(field_code)
           WHERE NOT EXISTS (
             SELECT 1 FROM field_provenance p
              WHERE p.entity_type IN ('vehicle_configuration', 'dimensions')
                AND p.entity_id IN (vc.id, d.id)
                AND p.field_code = pf.field_code AND p.is_active
                AND p.resolution_status IN
                  ('value_verified', 'not_published_by_source', 'not_applicable', 'derived_value'))))
         AS pickup_incomplete,
       (SELECT count(*)::int FROM car_spec_value_quarantine q
         WHERE q.action = 'unresolved'
           AND ((q.entity_type = 'vehicle_configuration' AND q.entity_id = vc.id)
                OR (q.entity_type = 'vehicle_model' AND q.entity_id = vm.id)
                OR (q.entity_type = 'engine' AND q.entity_id = e.id)
                OR (q.entity_type = 'engine_configuration' AND q.entity_id = ec.id)))
         AS unresolved_canonical_values
  FROM vehicle_configurations vc
  JOIN trims t ON t.id = vc.trim_id
  JOIN production_years py ON py.id = t.production_year_id
  LEFT JOIN generations g ON g.id = py.generation_id
  JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
  LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
  LEFT JOIN engines e ON e.id = ec.engine_id
  LEFT JOIN dimensions d ON d.vehicle_configuration_id = vc.id;
COMMENT ON VIEW car_spec_unqualified_configurations IS
  'Per-configuration qualification gaps: legacy undefined width/battery, not_stated cycles, charge times without power/SOC, incomplete hydrogen/pickup resolution and unresolved canonical values. Any true flag or unresolved count blocks completeness (0064).';

DROP TRIGGER trg_engines_octane_fuel ON engines;
DROP TRIGGER trg_engine_cfg_octane_fuel ON engine_configurations;
DROP TRIGGER trg_vcfg_octane_fuel ON vehicle_configurations;
DROP FUNCTION validate_octane_fuel();

ALTER TABLE vehicle_configurations
  DROP CONSTRAINT ck_vcfg_battery_usable_not_above_gross,
  DROP CONSTRAINT ck_vcfg_airbag_positions_no_duplicates,
  DROP CONSTRAINT ck_vcfg_airbag_count_positions,
  DROP CONSTRAINT ck_vcfg_spec_text_not_blank,
  DROP CONSTRAINT ck_vcfg_audio_system_brand,
  DROP CONSTRAINT ck_vcfg_power_seats_scope,
  DROP CONSTRAINT ck_vcfg_android_auto_connection,
  DROP CONSTRAINT ck_vcfg_apple_carplay_connection,
  DROP CONSTRAINT ck_vcfg_parking_sensors_position,
  DROP CONSTRAINT ck_vcfg_octane_qualifier,
  DROP CONSTRAINT ck_vcfg_octane_source_scale;

DROP FUNCTION car_spec_array_has_no_duplicates(text[]);

ALTER TABLE vehicle_configurations
  DROP COLUMN audio_system_brand,
  DROP COLUMN power_seats_scope,
  DROP COLUMN android_auto_connection,
  DROP COLUMN apple_carplay_connection,
  DROP COLUMN parking_sensors_position,
  DROP COLUMN octane_converted,
  DROP COLUMN octane_source_scale,
  DROP COLUMN octane_source_value;

COMMENT ON COLUMN vehicle_configurations.octane_rating IS
  'Octane rating in RON: 91, 92, 95, 98 or 100, as the source states it. There is no assumed equivalence between scales: a RON figure is quoted, and an AKI figure is not treated as RON. One approximate table is defined, for exactly these three explicit AKI inputs and no others: 87 AKI -> 91 RON, 91 AKI -> 95 RON, 93 AKI -> 98 RON. It is a mapping chosen for this purpose, not a physical equivalence and not something the source said, and it is not extended: any other known AKI input may be converted only with an individually documented conversion. Everything else is NULL with the reason recorded, including any input whose conversion would fall outside the check; nothing is rounded to fit. The column holds the RON figure only; the raw number the source printed, its scale (RON or AKI) and whether the value was converted are per-value provenance and have nowhere to go yet (F1). Populated only for a documented petrol octane, which includes hybrid and plug-in hybrid when their petrol requirement is stated explicitly, and never for diesel or electric. NULL never means "assume 95" (0050).';
COMMENT ON COLUMN vehicle_configurations.parking_sensors IS
  'Parking sensors fitted, same true/false/NULL rule as abs. Which end they are on is not recorded here (0050).';
COMMENT ON COLUMN vehicle_configurations.apple_carplay IS
  'Apple CarPlay, same true/false/NULL rule as abs. Wired versus wireless is not recorded here (0050).';
COMMENT ON COLUMN vehicle_configurations.android_auto IS
  'Android Auto, same true/false/NULL rule as abs. Wired versus wireless is not recorded here (0050).';
COMMENT ON COLUMN vehicle_configurations.speaker_count IS
  'Number of speakers the source states. NULL when it states none; the audio system''s brand is not recorded here (0050).';
COMMENT ON COLUMN vehicle_configurations.power_seats IS
  'Electrically adjustable seats, same true/false/NULL rule as abs. Which seats are powered is not recorded here (0050).';

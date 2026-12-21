-- Up Migration
-- ---------------------------------------------------------------------------
-- 0050 — the specification fields the reviewer's schema half asks for (A-E)
--
-- NUMBER IS PROVISIONAL. 0050 is free as far as this review can establish: no
-- `0049_*` or `0050_*` file exists on `main` at 5f099354, no document, migration,
-- test or script in the repository mentions 0050, and none of the open pull
-- requests returned by the API (capped at the 100 most recent) names 0049 or
-- 0050 in its body. The register in docs/migrations-numbering.md stops at 0046
-- and has no row for 0047 or 0048, so it cannot confirm the number either way.
-- This file reserves nothing and edits no register; the reservation row and the
-- decisions-log line belong to the change that actually creates the file.
--
-- Why: the reviewer supplies vehicle data for fuel and energy, dimensions,
-- suspension/brakes/wheels, safety and equipment, and `vehicle_configurations`
-- has nowhere to hold most of it. This migration is the schema half only. It
-- writes no value, adds no import path and changes no display.
--
-- Numbering history, for the reviewer: 0001-0048 exist on main (0017, 0020 and
-- 0021 reserved by D12/D18; 0029-0039 held by open work; 0043 held by commit
-- d9ab8a43 and not on main). 0049 belongs to separate work and is out of scope.
--
-- Fail closed on the way up: every column is added with a plain `ADD COLUMN`,
-- never `ADD COLUMN IF NOT EXISTS`. If the database already holds a column with
-- one of these names — a divergent branch, a hand change, a half-applied run —
-- this migration stops with an error instead of skipping the field and leaving
-- the two sides different.
--
-- What this does NOT do, stated so it is not read as more than it is:
--   * it writes no value: every column is NULL on every existing row, and no
--     default is invented;
--   * it adds no price column and changes none. `price_amount`, `price_currency`
--     and `price_type` from 0006 are untouched in both directions;
--   * it does not record provenance per value. `vehicle_configurations` carries
--     one `source_id` per row (0001:291), so every value added here shares that
--     one source with the row and with each other. Per-value provenance is the
--     gap named in the review note; it is not solved here, and no duplicate
--     source column is added to work around it. Nothing added here may be
--     published until that mechanism exists;
--   * it does not normalize `engines.fuel_type` (0001:243). The fuel field is
--     reused, not duplicated: that column is free text, it feeds the engine
--     identity key in 0003 and the catalogue's fuel filter, and turning it into a
--     fixed set is a separate change with a data mapping;
--   * it does not touch `dimensions.ground_clearance_mm` (0001:305), which
--     already exists;
--   * it does not enforce the fuel/octane null rule across tables. A CHECK cannot
--     read another row, so the rule lives in the importer contract until somebody
--     decides a trigger is wanted.
--
-- Rollback: the down migration REFUSES while any row carries a value in any
-- column this migration added, and names the count. Dropping those columns would
-- delete those values, so the honest reversal is to stop and let somebody decide
-- what the data is. The scan runs under an ACCESS EXCLUSIVE lock taken first, so
-- a write cannot commit between the count and the drop and leave the guard
-- overtaken. If no value is present it drops the constraints, the columns and
-- the two enum types, with plain `DROP` (never `IF EXISTS`), so a divergence
-- fails loudly there too. Neither direction rewrites a row; the down migration
-- does read them, to refuse. A populated database is therefore EXPECTED to refuse
-- the rollback: that is the guard working, not a fault. On an empty database, up
-- then down completes.
-- ---------------------------------------------------------------------------

-- Two fixed sets that are genuinely closed. `headlight_type` is the reviewer's
-- set, in the reviewer's order: halogen, xenon, led, matrix_led, laser.
-- `air_conditioning_type` is the reviewer's set, and its precedence rule
-- (dual_zone beats automatic beats manual, NULL when silent) is written into the
-- column comment.
CREATE TYPE headlight_type AS ENUM ('halogen', 'xenon', 'led', 'matrix_led', 'laser');
CREATE TYPE air_conditioning_type AS ENUM ('manual', 'automatic', 'dual_zone');

-- A. Fuel and energy. `fuel_type` is reused from `engines` (0001:243) and is not
-- repeated here. Everything below is the configuration's own figure, and the
-- column names are the reviewer's, without a prefix.
ALTER TABLE vehicle_configurations
  ADD COLUMN octane_rating smallint,
  ADD COLUMN consumption_city_l_per_100km numeric(5, 2),
  ADD COLUMN consumption_highway_l_per_100km numeric(5, 2),
  ADD COLUMN consumption_combined_l_per_100km numeric(5, 2),
  ADD COLUMN battery_capacity_kwh numeric(5, 1),
  ADD COLUMN electric_range_km smallint,
  ADD COLUMN charge_time_ac_hours numeric(4, 1),
  ADD COLUMN charge_time_dc_minutes smallint;

-- B. Dimensions: `ground_clearance_mm` already exists on `dimensions`
-- (0001:305) beside length, width, height, wheelbase, cargo volume and curb
-- weight. Nothing is added here for that group.

-- C. Suspension, brakes, wheels and tyres.
ALTER TABLE vehicle_configurations
  ADD COLUMN front_suspension_type text,
  ADD COLUMN rear_suspension_type text,
  ADD COLUMN front_brake_type text,
  ADD COLUMN rear_brake_type text,
  ADD COLUMN tyre_size_front text,
  ADD COLUMN tyre_size_rear text,
  ADD COLUMN wheel_size_inches numeric(3, 1),
  ADD COLUMN wheel_material text;

-- D. Safety. Every boolean is nullable and has no default: NULL means the source
-- does not state the feature, false means the source states it is absent.
ALTER TABLE vehicle_configurations
  ADD COLUMN airbag_count smallint,
  ADD COLUMN airbag_positions text[],
  ADD COLUMN abs boolean,
  ADD COLUMN ebd boolean,
  ADD COLUMN esp_esc boolean,
  ADD COLUMN tcs boolean,
  ADD COLUMN blind_spot_monitoring boolean,
  ADD COLUMN lane_departure_warning boolean,
  ADD COLUMN adaptive_cruise_control boolean,
  ADD COLUMN camera_360 boolean,
  ADD COLUMN parking_sensors boolean,
  ADD COLUMN isofix boolean;

-- E. Equipment and comfort.
ALTER TABLE vehicle_configurations
  ADD COLUMN headlight_type headlight_type,
  ADD COLUMN daytime_running_lights boolean,
  ADD COLUMN instrument_screen_inches numeric(3, 1),
  ADD COLUMN infotainment_screen_inches numeric(3, 1),
  ADD COLUMN apple_carplay boolean,
  ADD COLUMN android_auto boolean,
  ADD COLUMN speaker_count smallint,
  ADD COLUMN upholstery_material text,
  ADD COLUMN power_seats boolean,
  ADD COLUMN air_conditioning_type air_conditioning_type,
  ADD COLUMN rear_ac_vents boolean;

-- Sign checks only, plus the one closed set the reviewer fixed. There is no
-- invented ceiling here: a number like "no more than 50 litres per 100 km" is a
-- guess about the data, not a fact about the schema, and a real record outside it
-- would be refused for no reason. Where a value needs a qualifier to mean
-- anything (a battery's gross or usable capacity, the cycle behind a range, the
-- power behind a charge time), the qualifier is recorded in the source and named
-- in the review note; the column holds the number only.
-- airbag_count allows 0 because a very old vehicle can state none; 0 must then be
-- storable as the stated value, never as a default.
ALTER TABLE vehicle_configurations
  ADD CONSTRAINT ck_vcfg_octane_rating
    CHECK (octane_rating IS NULL OR octane_rating IN (91, 92, 95, 98, 100)),
  ADD CONSTRAINT ck_vcfg_consumption_city
    CHECK (consumption_city_l_per_100km IS NULL OR consumption_city_l_per_100km > 0),
  ADD CONSTRAINT ck_vcfg_consumption_highway
    CHECK (consumption_highway_l_per_100km IS NULL OR consumption_highway_l_per_100km > 0),
  ADD CONSTRAINT ck_vcfg_consumption_combined
    CHECK (consumption_combined_l_per_100km IS NULL OR consumption_combined_l_per_100km > 0),
  ADD CONSTRAINT ck_vcfg_battery_capacity
    CHECK (battery_capacity_kwh IS NULL OR battery_capacity_kwh > 0),
  ADD CONSTRAINT ck_vcfg_electric_range
    CHECK (electric_range_km IS NULL OR electric_range_km > 0),
  ADD CONSTRAINT ck_vcfg_charge_time_ac
    CHECK (charge_time_ac_hours IS NULL OR charge_time_ac_hours > 0),
  ADD CONSTRAINT ck_vcfg_charge_time_dc
    CHECK (charge_time_dc_minutes IS NULL OR charge_time_dc_minutes > 0),
  ADD CONSTRAINT ck_vcfg_wheel_size
    CHECK (wheel_size_inches IS NULL OR wheel_size_inches > 0),
  ADD CONSTRAINT ck_vcfg_airbag_count
    CHECK (airbag_count IS NULL OR airbag_count >= 0),
  ADD CONSTRAINT ck_vcfg_instrument_screen
    CHECK (instrument_screen_inches IS NULL OR instrument_screen_inches > 0),
  ADD CONSTRAINT ck_vcfg_infotainment_screen
    CHECK (infotainment_screen_inches IS NULL OR infotainment_screen_inches > 0),
  ADD CONSTRAINT ck_vcfg_speaker_count
    CHECK (speaker_count IS NULL OR speaker_count > 0);

-- Comments are the importer contract in the database itself: unit, NULL rule and
-- the one thing a value may never mean.
COMMENT ON COLUMN vehicle_configurations.octane_rating IS
  'Octane rating in RON: 91, 92, 95, 98 or 100, as the source states it. There is no assumed equivalence between scales: a RON figure is quoted, and an AKI figure is not treated as RON. One approximate table is defined, for exactly these three explicit AKI inputs and no others: 87 AKI -> 91 RON, 91 AKI -> 95 RON, 93 AKI -> 98 RON. It is a mapping chosen for this purpose, not a physical equivalence and not something the source said, and it is not extended: any other known AKI input may be converted only with an individually documented conversion. Everything else is NULL with the reason recorded, including any input whose conversion would fall outside the check; nothing is rounded to fit. The column holds the RON figure only; the raw number the source printed, its scale (RON or AKI) and whether the value was converted are per-value provenance and have nowhere to go yet (F1). Populated only for a documented petrol octane, which includes hybrid and plug-in hybrid when their petrol requirement is stated explicitly, and never for diesel or electric. NULL never means "assume 95" (0050).';
COMMENT ON COLUMN vehicle_configurations.consumption_city_l_per_100km IS
  'Litres per 100 km, city cycle, as the source states it. NULL when the source states none or states a different cycle; never converted from another cycle (0050).';
COMMENT ON COLUMN vehicle_configurations.consumption_highway_l_per_100km IS
  'Litres per 100 km, highway or extra-urban cycle, as the source states it. NULL when the source states none (0050).';
COMMENT ON COLUMN vehicle_configurations.consumption_combined_l_per_100km IS
  'Litres per 100 km, combined cycle, as the source states it. NULL when the source states none; a published range is not averaged into this column without a recorded rule (0050).';
COMMENT ON COLUMN vehicle_configurations.battery_capacity_kwh IS
  'Battery capacity in kWh as the source states it. The source must say whether it is gross or usable before a value is written; the column does not distinguish them (0050).';
COMMENT ON COLUMN vehicle_configurations.electric_range_km IS
  'Electric range in km as the source states it. The test cycle (WLTP, CLTC, EPA) belongs in the source record, not in this number (0050).';
COMMENT ON COLUMN vehicle_configurations.charge_time_ac_hours IS
  'AC charge time in hours as the source states it, with the power and the state of charge it was measured from recorded in the source. NULL when the source states none (0050).';
COMMENT ON COLUMN vehicle_configurations.charge_time_dc_minutes IS
  'DC charge time in minutes as the source states it, 10-80 percent or whatever the source names, recorded with it. NULL when the source states none (0050).';
COMMENT ON COLUMN vehicle_configurations.front_suspension_type IS
  'Front suspension as the source words it. Free text: the vocabulary is not fixed and no enum is invented (0050).';
COMMENT ON COLUMN vehicle_configurations.rear_suspension_type IS
  'Rear suspension as the source words it. Free text, same rule as the front (0050).';
COMMENT ON COLUMN vehicle_configurations.front_brake_type IS
  'Front brakes as the source words it. Free text until a brake set is agreed; the proposed disc/drum split loses "ventilated", which is why no enum is created here (0050).';
COMMENT ON COLUMN vehicle_configurations.rear_brake_type IS
  'Rear brakes as the source words it. Free text, same rule as the front (0050).';
COMMENT ON COLUMN vehicle_configurations.tyre_size_front IS
  'Front tyre size as printed, e.g. 225/45 R17 91W. Free text: the format varies and a size range is not a size, so a source that lists several leaves this NULL (0050).';
COMMENT ON COLUMN vehicle_configurations.tyre_size_rear IS
  'Rear tyre size as printed. Free text, same rule as the front (0050).';
COMMENT ON COLUMN vehicle_configurations.wheel_size_inches IS
  'Wheel diameter in inches. A single stated size only; a source that offers a range or several sizes leaves this NULL (0050).';
COMMENT ON COLUMN vehicle_configurations.wheel_material IS
  'Wheel material as the source words it, e.g. steel or alloy. Free text: forged and diamond-cut are marketing terms and no set is invented (0050).';
COMMENT ON COLUMN vehicle_configurations.airbag_count IS
  'Number of airbags the source states. NULL when it states none; 0 only when a source states zero (0050).';
COMMENT ON COLUMN vehicle_configurations.airbag_positions IS
  'Airbag positions as a list of codes. NULL when the source states none. The vocabulary is not fixed yet, and an array cannot carry a source or a date per position; a source that names positions in prose leaves it NULL rather than guessing codes (0050).';
COMMENT ON COLUMN vehicle_configurations.abs IS
  'Anti-lock braking: true when the source states it is fitted, false when the source states it is not, NULL when the source does not state it (0050).';
COMMENT ON COLUMN vehicle_configurations.ebd IS
  'Electronic brake distribution, same true/false/NULL rule as abs (0050).';
COMMENT ON COLUMN vehicle_configurations.esp_esc IS
  'Electronic stability programme / control, same true/false/NULL rule as abs (0050).';
COMMENT ON COLUMN vehicle_configurations.tcs IS
  'Traction control, same true/false/NULL rule as abs (0050).';
COMMENT ON COLUMN vehicle_configurations.blind_spot_monitoring IS
  'Blind spot monitoring, same true/false/NULL rule as abs (0050).';
COMMENT ON COLUMN vehicle_configurations.lane_departure_warning IS
  'Lane departure warning, same true/false/NULL rule as abs. A lane-keep assist that the source describes only as assist is not this field (0050).';
COMMENT ON COLUMN vehicle_configurations.adaptive_cruise_control IS
  'Adaptive cruise control, same true/false/NULL rule as abs (0050).';
COMMENT ON COLUMN vehicle_configurations.camera_360 IS
  'Surround-view camera. true only when the source states a 360 or surround view. A source that mentions only a reversing camera has said nothing about 360: that is NULL, not false. false only when the source explicitly states there is no 360 view (0050).';
COMMENT ON COLUMN vehicle_configurations.parking_sensors IS
  'Parking sensors fitted, same true/false/NULL rule as abs. Which end they are on is not recorded here (0050).';
COMMENT ON COLUMN vehicle_configurations.isofix IS
  'ISOFIX child-seat anchors, same true/false/NULL rule as abs (0050).';
COMMENT ON COLUMN vehicle_configurations.headlight_type IS
  'Headlight type from the reviewer''s set, in this order: halogen, xenon, led, matrix_led, laser. The value comes from the source and the actual configuration; it is never inferred from the trim family (0050).';
COMMENT ON COLUMN vehicle_configurations.daytime_running_lights IS
  'Daytime running lights, same true/false/NULL rule as abs (0050).';
COMMENT ON COLUMN vehicle_configurations.instrument_screen_inches IS
  'Driver instrument screen diagonal in inches. A single screen only; a source that lists a range leaves it NULL (0050).';
COMMENT ON COLUMN vehicle_configurations.infotainment_screen_inches IS
  'Infotainment screen diagonal in inches. A single screen only; several screens or a range leave it NULL (0050).';
COMMENT ON COLUMN vehicle_configurations.apple_carplay IS
  'Apple CarPlay, same true/false/NULL rule as abs. Wired versus wireless is not recorded here (0050).';
COMMENT ON COLUMN vehicle_configurations.android_auto IS
  'Android Auto, same true/false/NULL rule as abs. Wired versus wireless is not recorded here (0050).';
COMMENT ON COLUMN vehicle_configurations.speaker_count IS
  'Number of speakers the source states. NULL when it states none; the audio system''s brand is not recorded here (0050).';
COMMENT ON COLUMN vehicle_configurations.upholstery_material IS
  'Upholstery as the source words it. Free text: leather, leatherette and synthetic leather are not collapsed into one value (0050).';
COMMENT ON COLUMN vehicle_configurations.power_seats IS
  'Electrically adjustable seats, same true/false/NULL rule as abs. Which seats are powered is not recorded here (0050).';
COMMENT ON COLUMN vehicle_configurations.air_conditioning_type IS
  'Air conditioning: dual_zone when the source says dual zone, including when it says automatic dual zone; automatic when the source says only automatic; manual when it says manual; NULL when the source says nothing. The precedence is part of the contract, not a guess (0050).';
COMMENT ON COLUMN vehicle_configurations.rear_ac_vents IS
  'Rear air-conditioning vents, same true/false/NULL rule as abs (0050).';

COMMENT ON TYPE headlight_type IS
  'Headlight types, in the reviewer''s order: halogen, xenon, led, matrix_led, laser. A value comes from the source and the actual configuration, never from the trim family (0050).';
COMMENT ON TYPE air_conditioning_type IS
  'Air-conditioning types. The importer writes dual_zone when the source says dual zone (including automatic dual zone), automatic when it says only automatic, manual when it says manual, and NULL when it says nothing (0050).';

-- Down Migration
-- THIS REFUSES RATHER THAN DELETES. Dropping these columns on a database that
-- has started using them destroys values that no other column holds, and the
-- columns are the only place those values exist. The count is named and the
-- migration stops; it does not clear the values to make the rollback fit.
--
-- The scan and the drops have to be one decision. Without a lock, a row could be
-- inserted or updated between the count and the DROP, and the drop would delete a
-- value the guard had just proved absent. ACCESS EXCLUSIVE is taken first, so no
-- writer can commit in between; it is also the lock DROP COLUMN takes for itself
-- a few statements later, so nothing is held longer than the migration needs.
-- node-pg-migrate runs each SQL migration in one transaction (package.json passes
-- no --no-transaction), so the lock lives until the drops commit. Run outside a
-- transaction, LOCK fails loudly instead of leaving the guard unarmed.
LOCK TABLE vehicle_configurations IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE filled int;
BEGIN
  SELECT count(*) INTO filled
    FROM vehicle_configurations vc
   WHERE vc.octane_rating IS NOT NULL
      OR vc.consumption_city_l_per_100km IS NOT NULL
      OR vc.consumption_highway_l_per_100km IS NOT NULL
      OR vc.consumption_combined_l_per_100km IS NOT NULL
      OR vc.battery_capacity_kwh IS NOT NULL
      OR vc.electric_range_km IS NOT NULL
      OR vc.charge_time_ac_hours IS NOT NULL
      OR vc.charge_time_dc_minutes IS NOT NULL
      OR vc.front_suspension_type IS NOT NULL
      OR vc.rear_suspension_type IS NOT NULL
      OR vc.front_brake_type IS NOT NULL
      OR vc.rear_brake_type IS NOT NULL
      OR vc.tyre_size_front IS NOT NULL
      OR vc.tyre_size_rear IS NOT NULL
      OR vc.wheel_size_inches IS NOT NULL
      OR vc.wheel_material IS NOT NULL
      OR vc.airbag_count IS NOT NULL
      OR vc.airbag_positions IS NOT NULL
      OR vc.abs IS NOT NULL
      OR vc.ebd IS NOT NULL
      OR vc.esp_esc IS NOT NULL
      OR vc.tcs IS NOT NULL
      OR vc.blind_spot_monitoring IS NOT NULL
      OR vc.lane_departure_warning IS NOT NULL
      OR vc.adaptive_cruise_control IS NOT NULL
      OR vc.camera_360 IS NOT NULL
      OR vc.parking_sensors IS NOT NULL
      OR vc.isofix IS NOT NULL
      OR vc.headlight_type IS NOT NULL
      OR vc.daytime_running_lights IS NOT NULL
      OR vc.instrument_screen_inches IS NOT NULL
      OR vc.infotainment_screen_inches IS NOT NULL
      OR vc.apple_carplay IS NOT NULL
      OR vc.android_auto IS NOT NULL
      OR vc.speaker_count IS NOT NULL
      OR vc.upholstery_material IS NOT NULL
      OR vc.power_seats IS NOT NULL
      OR vc.air_conditioning_type IS NOT NULL
      OR vc.rear_ac_vents IS NOT NULL;
  IF filled > 0 THEN
    RAISE EXCEPTION '0050 cannot be reversed: % configuration row(s) carry a value in a column this migration added. Dropping the columns would delete those values; decide them first. This migration will not drop data to fit a rollback', filled
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

-- Plain DROP, never IF EXISTS: a missing constraint or column means the schema
-- is not the one this migration produced, and that has to fail loudly.
ALTER TABLE vehicle_configurations
  DROP CONSTRAINT ck_vcfg_speaker_count,
  DROP CONSTRAINT ck_vcfg_infotainment_screen,
  DROP CONSTRAINT ck_vcfg_instrument_screen,
  DROP CONSTRAINT ck_vcfg_airbag_count,
  DROP CONSTRAINT ck_vcfg_wheel_size,
  DROP CONSTRAINT ck_vcfg_charge_time_dc,
  DROP CONSTRAINT ck_vcfg_charge_time_ac,
  DROP CONSTRAINT ck_vcfg_electric_range,
  DROP CONSTRAINT ck_vcfg_battery_capacity,
  DROP CONSTRAINT ck_vcfg_consumption_combined,
  DROP CONSTRAINT ck_vcfg_consumption_highway,
  DROP CONSTRAINT ck_vcfg_consumption_city,
  DROP CONSTRAINT ck_vcfg_octane_rating;

ALTER TABLE vehicle_configurations
  DROP COLUMN rear_ac_vents,
  DROP COLUMN air_conditioning_type,
  DROP COLUMN power_seats,
  DROP COLUMN upholstery_material,
  DROP COLUMN speaker_count,
  DROP COLUMN android_auto,
  DROP COLUMN apple_carplay,
  DROP COLUMN infotainment_screen_inches,
  DROP COLUMN instrument_screen_inches,
  DROP COLUMN daytime_running_lights,
  DROP COLUMN headlight_type,
  DROP COLUMN isofix,
  DROP COLUMN parking_sensors,
  DROP COLUMN camera_360,
  DROP COLUMN adaptive_cruise_control,
  DROP COLUMN lane_departure_warning,
  DROP COLUMN blind_spot_monitoring,
  DROP COLUMN tcs,
  DROP COLUMN esp_esc,
  DROP COLUMN ebd,
  DROP COLUMN abs,
  DROP COLUMN airbag_positions,
  DROP COLUMN airbag_count,
  DROP COLUMN wheel_material,
  DROP COLUMN wheel_size_inches,
  DROP COLUMN tyre_size_rear,
  DROP COLUMN tyre_size_front,
  DROP COLUMN rear_brake_type,
  DROP COLUMN front_brake_type,
  DROP COLUMN rear_suspension_type,
  DROP COLUMN front_suspension_type,
  DROP COLUMN charge_time_dc_minutes,
  DROP COLUMN charge_time_ac_hours,
  DROP COLUMN electric_range_km,
  DROP COLUMN battery_capacity_kwh,
  DROP COLUMN consumption_combined_l_per_100km,
  DROP COLUMN consumption_highway_l_per_100km,
  DROP COLUMN consumption_city_l_per_100km,
  DROP COLUMN octane_rating;

DROP TYPE air_conditioning_type;
DROP TYPE headlight_type;

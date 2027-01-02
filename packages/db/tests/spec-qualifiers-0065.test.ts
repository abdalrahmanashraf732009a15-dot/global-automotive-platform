import assert from 'node:assert/strict';
import test from 'node:test';
import { downSql, migratedDb, upSql } from './pglite';

const FILE = '0065_vehicle_specification_qualifiers.sql';
type Row = Record<string, unknown>;
const one = async (
  db: Awaited<ReturnType<typeof migratedDb>>,
  sql: string,
  params: unknown[] = [],
) => (await db.query<Row>(sql, params)).rows[0];

const P = '20000000-0000-0000-0000-0000000000';
const id = (suffix: string) => `${P}${suffix}`;

/** Parents every configuration needs, plus petrol/diesel/range-extender rows. */
async function seed(db: Awaited<ReturnType<typeof migratedDb>>) {
  await db.exec(`
    INSERT INTO manufacturers (id, name, slug)
      VALUES ('${id('01')}', 'Fixture Motors', 'fixture-motors');
    INSERT INTO brands (id, manufacturer_id, name, slug)
      VALUES ('${id('02')}', '${id('01')}', 'Fixture', 'fixture');
    INSERT INTO vehicle_models (id, brand_id, name, slug)
      VALUES ('${id('03')}', '${id('02')}', 'Fixture One', 'fixture-one');
    INSERT INTO generations (id, model_id, code, start_year)
      VALUES ('${id('04')}', '${id('03')}', 'GEN1', 2020);
    INSERT INTO markets (id, code, name) VALUES ('${id('05')}', 'EG', 'Egypt');
    INSERT INTO production_years (id, generation_id, market_id, model_year, model_id)
      VALUES ('${id('06')}', '${id('04')}', '${id('05')}', 2024, '${id('03')}');
    INSERT INTO trims (id, production_year_id, name) VALUES
      ('${id('11')}', '${id('06')}', 'Petrol'),
      ('${id('12')}', '${id('06')}', 'Diesel'),
      ('${id('13')}', '${id('06')}', 'Range extender'),
      ('${id('14')}', '${id('06')}', 'Deferred');
    INSERT INTO engines (id, engine_code, fuel_type) VALUES
      ('${id('21')}', 'PET1', 'petrol'),
      ('${id('22')}', 'DSL1', 'diesel'),
      ('${id('23')}', 'EREV1', 'electric'),
      ('${id('24')}', 'UNK1', NULL);
    INSERT INTO engine_configurations (id, engine_id, electrification) VALUES
      ('${id('31')}', '${id('21')}', 'none'),
      ('${id('32')}', '${id('22')}', 'none'),
      ('${id('33')}', '${id('23')}', 'range_extender'),
      ('${id('34')}', '${id('24')}', 'none');
  `);
}

/**
 * 0065 closes the gaps 0050 named and 0064 left: the cross-table
 * fuel/octane rule, the structured octane raw figure (F1), the equipment
 * qualifiers that were "not recorded here", and the contradictions the
 * A-E columns could store. Real chain to 0064, legacy-shaped rows, then
 * 0065. No catalogue data, no shared database.
 */
test('0065: octane gate, qualifiers and contradiction checks hold', async (t) => {
  const db = await migratedDb('0064');
  t.after(() => db.close());
  await seed(db);
  await db.exec(`
    INSERT INTO vehicle_configurations
      (id, trim_id, engine_configuration_id, octane_rating, parking_sensors,
       apple_carplay, android_auto, power_seats, speaker_count,
       airbag_count, airbag_positions,
       battery_capacity_gross_kwh, battery_capacity_usable_kwh)
      VALUES ('${id('41')}', '${id('11')}', '${id('31')}', 95, true,
              true, true, true, 6,
              6, ARRAY['driver_front', 'passenger_front', 'curtain'],
              60, 58);
    INSERT INTO vehicle_configurations (id, trim_id, engine_configuration_id)
      VALUES ('${id('42')}', '${id('12')}', '${id('32')}'),
             ('${id('43')}', '${id('13')}', '${id('33')}');
  `);

  await db.exec(upSql(FILE));

  // Legacy values stay stored and are flagged unqualified, never completed.
  let gaps = await one(
    db,
    `SELECT * FROM car_spec_unqualified_configurations WHERE vehicle_configuration_id = $1`,
    [id('41')],
  );
  assert.equal(gaps.octane_unqualified, true);
  assert.equal(gaps.octane_conversion_outside_table, false);
  assert.equal(gaps.parking_sensors_position_unqualified, true);
  assert.equal(gaps.apple_carplay_connection_unqualified, true);
  assert.equal(gaps.android_auto_connection_unqualified, true);
  assert.equal(gaps.power_seats_scope_unqualified, true);

  // Coherent qualifiers clear the flags; not_stated does not.
  await db.query(
    `UPDATE vehicle_configurations SET
       octane_source_value = 95, octane_source_scale = 'ron', octane_converted = false,
       parking_sensors_position = 'front_and_rear',
       apple_carplay_connection = 'wireless',
       android_auto_connection = 'not_stated',
       power_seats_scope = 'front_seats',
       audio_system_brand = 'Fixture Audio'
     WHERE id = $1`,
    [id('41')],
  );
  gaps = await one(
    db,
    `SELECT * FROM car_spec_unqualified_configurations WHERE vehicle_configuration_id = $1`,
    [id('41')],
  );
  assert.equal(gaps.octane_unqualified, false);
  assert.equal(gaps.parking_sensors_position_unqualified, false);
  assert.equal(gaps.apple_carplay_connection_unqualified, false);
  assert.equal(gaps.android_auto_connection_unqualified, true);
  assert.equal(gaps.power_seats_scope_unqualified, false);

  // AKI: a pair outside 0050's table is storable converted and flagged;
  // a table pair is not flagged.
  await db.query(
    `UPDATE vehicle_configurations SET octane_rating = 98, octane_source_value = 94,
            octane_source_scale = 'aki', octane_converted = true WHERE id = $1`,
    [id('41')],
  );
  gaps = await one(
    db,
    `SELECT octane_conversion_outside_table FROM car_spec_unqualified_configurations
      WHERE vehicle_configuration_id = $1`,
    [id('41')],
  );
  assert.equal(gaps.octane_conversion_outside_table, true);
  await db.query(`UPDATE vehicle_configurations SET octane_source_value = 93 WHERE id = $1`, [
    id('41'),
  ]);
  gaps = await one(
    db,
    `SELECT octane_conversion_outside_table FROM car_spec_unqualified_configurations
      WHERE vehicle_configuration_id = $1`,
    [id('41')],
  );
  assert.equal(gaps.octane_conversion_outside_table, false);

  // Incoherent qualifiers and contradictions are refused.
  await assert.rejects(
    db.query(
      `UPDATE vehicle_configurations SET octane_source_scale = 'ron',
              octane_converted = false WHERE id = $1`,
      [id('41')],
    ),
    /ck_vcfg_octane_qualifier/,
  );
  await assert.rejects(
    db.query(`UPDATE vehicle_configurations SET octane_rating = NULL WHERE id = $1`, [id('41')]),
    /ck_vcfg_octane_qualifier/,
  );
  await assert.rejects(
    db.query(`UPDATE vehicle_configurations SET parking_sensors = false WHERE id = $1`, [id('41')]),
    /ck_vcfg_parking_sensors_position/,
  );
  await assert.rejects(
    db.query(
      `UPDATE vehicle_configurations SET apple_carplay_connection = 'bluetooth'
        WHERE id = $1`,
      [id('41')],
    ),
    /ck_vcfg_apple_carplay_connection/,
  );
  await assert.rejects(
    db.query(`UPDATE vehicle_configurations SET power_seats_scope = 'rear_only' WHERE id = $1`, [
      id('41'),
    ]),
    /ck_vcfg_power_seats_scope/,
  );
  await assert.rejects(
    db.query(`UPDATE vehicle_configurations SET audio_system_brand = '   ' WHERE id = $1`, [
      id('41'),
    ]),
    /ck_vcfg_audio_system_brand/,
  );
  await assert.rejects(
    db.query(`UPDATE vehicle_configurations SET front_suspension_type = '  ' WHERE id = $1`, [
      id('41'),
    ]),
    /ck_vcfg_spec_text_not_blank/,
  );
  await assert.rejects(
    db.query(`UPDATE vehicle_configurations SET airbag_count = 0 WHERE id = $1`, [id('41')]),
    /ck_vcfg_airbag_count_positions/,
  );
  await assert.rejects(
    db.query(
      `UPDATE vehicle_configurations
          SET airbag_positions = ARRAY['curtain', 'curtain'] WHERE id = $1`,
      [id('41')],
    ),
    /ck_vcfg_airbag_positions_no_duplicates/,
  );
  await assert.rejects(
    db.query(`UPDATE vehicle_configurations SET battery_capacity_usable_kwh = 61 WHERE id = $1`, [
      id('41'),
    ]),
    /ck_vcfg_battery_usable_not_above_gross/,
  );

  // The fuel/octane gate, from every side that can break it.
  await assert.rejects(
    db.query(`UPDATE vehicle_configurations SET octane_rating = 95 WHERE id = $1`, [id('42')]),
    /octane_rating requires a documented petrol fuel/,
  );
  await assert.rejects(
    db.query(`UPDATE engines SET fuel_type = 'diesel' WHERE id = $1`, [id('21')]),
    /octane_rating requires a documented petrol fuel/,
  );
  await assert.rejects(
    db.query(`UPDATE vehicle_configurations SET engine_configuration_id = $2 WHERE id = $1`, [
      id('41'),
      id('32'),
    ]),
    /octane_rating requires a documented petrol fuel/,
  );
  // A range extender's petrol generator may state an octane.
  await db.query(`UPDATE vehicle_configurations SET octane_rating = 95 WHERE id = $1`, [id('43')]);
  await db.query(`UPDATE vehicle_configurations SET octane_rating = NULL WHERE id = $1`, [
    id('43'),
  ]);

  // Deferred: configuration first, fuel second, one transaction.
  await db.exec(`
    BEGIN;
    INSERT INTO vehicle_configurations (id, trim_id, engine_configuration_id, octane_rating)
      VALUES ('${id('44')}', '${id('14')}', '${id('34')}', 95);
    UPDATE engines SET fuel_type = 'petrol' WHERE id = '${id('24')}';
    COMMIT;
  `);

  // Rollback refuses while qualifier data exists, then round-trips once
  // the new columns are honestly empty again.
  await assert.rejects(db.exec(downSql(FILE)), /0065 cannot be reversed/);
  await db.query(
    `UPDATE vehicle_configurations SET
       octane_source_value = NULL, octane_source_scale = NULL, octane_converted = NULL,
       parking_sensors_position = NULL, apple_carplay_connection = NULL,
       android_auto_connection = NULL, power_seats_scope = NULL,
       audio_system_brand = NULL`,
  );
  await db.exec(downSql(FILE));
  const gone = await one(
    db,
    `SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_name = 'vehicle_configurations'
        AND column_name IN ('octane_source_value', 'octane_source_scale',
                            'parking_sensors_position', 'audio_system_brand')`,
  );
  assert.equal(gone.n, 0);
  const viewGone = await one(
    db,
    `SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_name = 'car_spec_unqualified_configurations'
        AND column_name = 'octane_unqualified'`,
  );
  assert.equal(viewGone.n, 0);
  await db.exec(upSql(FILE));
  const back = await one(
    db,
    `SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_name = 'car_spec_unqualified_configurations'
        AND column_name = 'octane_unqualified'`,
  );
  assert.equal(back.n, 1);
});

test('0065: pre-check refuses octane already sitting on diesel', async (t) => {
  const db = await migratedDb('0064');
  t.after(() => db.close());
  await seed(db);
  await db.exec(`
    INSERT INTO vehicle_configurations (id, trim_id, engine_configuration_id, octane_rating)
      VALUES ('${id('42')}', '${id('12')}', '${id('32')}', 95);
  `);
  await assert.rejects(db.exec(upSql(FILE)), /0065 refuses to apply: 1 configuration/);
});

test('0065: empty-database down/up round trip', async (t) => {
  const db = await migratedDb('0065');
  t.after(() => db.close());
  await db.exec(downSql(FILE));
  const gone = await one(
    db,
    `SELECT count(*)::int AS n FROM pg_trigger
      WHERE tgname IN ('trg_vcfg_octane_fuel', 'trg_engine_cfg_octane_fuel',
                       'trg_engines_octane_fuel')`,
  );
  assert.equal(gone.n, 0);
  await db.exec(upSql(FILE));
  const back = await one(
    db,
    `SELECT count(*)::int AS n FROM pg_trigger
      WHERE tgname IN ('trg_vcfg_octane_fuel', 'trg_engine_cfg_octane_fuel',
                       'trg_engines_octane_fuel')`,
  );
  assert.equal(back.n, 3);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { downSql, migratedDb, upSql } from './pglite';

const FILE = '0064_car_spec_nine_schema.sql';
type Row = Record<string, unknown>;
const one = async (
  db: Awaited<ReturnType<typeof migratedDb>>,
  sql: string,
  params: unknown[] = [],
) => (await db.query<Row>(sql, params)).rows[0];

/**
 * 0064 is the nine-decision car-spec schema package. This runs the real
 * chain to 0063, seeds legacy-shaped rows, applies 0064 and asserts the
 * mapping/quarantine, provenance, qualification, alias/search and rollback
 * invariants. No catalogue data, no shared database.
 */
test('0064: nine schema decisions hold on legacy-shaped data', async (t) => {
  const db = await migratedDb('0063');
  t.after(() => db.close());

  await db.exec(`
    INSERT INTO manufacturers (id, name, slug)
      VALUES ('10000000-0000-0000-0000-000000000001', 'Fixture Motors', 'fixture-motors');
    INSERT INTO brands (id, manufacturer_id, name, slug)
      VALUES ('10000000-0000-0000-0000-000000000002',
              '10000000-0000-0000-0000-000000000001', 'Fixture', 'fixture');
    INSERT INTO vehicle_models (id, brand_id, name, slug, body_style, segment)
      VALUES ('10000000-0000-0000-0000-000000000003',
              '10000000-0000-0000-0000-000000000002', 'Fixture One', 'fixture-one',
              'Crossover', 'premium'),
             ('10000000-0000-0000-0000-000000000013',
              '10000000-0000-0000-0000-000000000002', 'Fixture Two', 'fixture-two',
              NULL, 'Sedan');
    INSERT INTO generations (id, model_id, code, start_year)
      VALUES ('10000000-0000-0000-0000-000000000004',
              '10000000-0000-0000-0000-000000000003', 'GEN1', 2020);
    INSERT INTO markets (id, code, name)
      VALUES ('10000000-0000-0000-0000-000000000005', 'EG', 'Egypt');
    INSERT INTO production_years (id, generation_id, market_id, model_year, model_id)
      VALUES ('10000000-0000-0000-0000-000000000006',
              '10000000-0000-0000-0000-000000000004',
              '10000000-0000-0000-0000-000000000005', 2024,
              '10000000-0000-0000-0000-000000000003');
    INSERT INTO trims (id, production_year_id, name)
      VALUES ('10000000-0000-0000-0000-000000000007',
              '10000000-0000-0000-0000-000000000006', 'Base');
    INSERT INTO engines (id, engine_code, fuel_type)
      VALUES ('10000000-0000-0000-0000-000000000008', 'FX1', 'Petrol');
    INSERT INTO engine_configurations (id, engine_id, power_hp, torque_nm, electrification)
      VALUES ('10000000-0000-0000-0000-000000000009',
              '10000000-0000-0000-0000-000000000008', 150, 200, 'hybrid');
    INSERT INTO transmissions (id, code, type, name)
      VALUES ('10000000-0000-0000-0000-00000000000a', 'ECVT1', 'ecvt', 'e-CVT');
    INSERT INTO drivetrains (id, code, name)
      VALUES ('10000000-0000-0000-0000-00000000000b', 'AWDX', 'All wheel drive');
    INSERT INTO vehicle_configurations
      (id, trim_id, engine_configuration_id, transmission_id, drivetrain_id,
       body_style, consumption_combined_l_per_100km, battery_capacity_kwh,
       charge_time_dc_minutes, airbag_positions)
      VALUES ('10000000-0000-0000-0000-00000000000c',
              '10000000-0000-0000-0000-000000000007',
              '10000000-0000-0000-0000-000000000009',
              '10000000-0000-0000-0000-00000000000a',
              '10000000-0000-0000-0000-00000000000b',
              'four-door', 6.1, 58, 28, ARRAY['driver_front', 'mystery']);
    INSERT INTO dimensions (id, vehicle_configuration_id, length_mm, width_mm)
      VALUES ('10000000-0000-0000-0000-00000000000d',
              '10000000-0000-0000-0000-00000000000c', 4500, 1900);
    INSERT INTO data_sources (id, name, url)
      VALUES ('10000000-0000-0000-0000-00000000000e', 'Fixture spec',
              'https://example.test/fixture-one');
  `);

  await db.exec(upSql(FILE));

  // Decision 6: written map + quarantine, crossover subtype, segment/body split.
  const model = await one(
    db,
    `SELECT body_style, body_subtype, segment FROM vehicle_models WHERE slug = 'fixture-one'`,
  );
  assert.deepEqual(model, { body_style: 'suv', body_subtype: 'crossover', segment: null });
  const model2 = await one(
    db,
    `SELECT body_style, segment FROM vehicle_models WHERE slug = 'fixture-two'`,
  );
  assert.deepEqual(model2, { body_style: 'sedan', segment: null });
  const engine = await one(db, `SELECT fuel_type FROM engines`);
  assert.equal(engine.fuel_type, 'petrol');
  const ec = await one(db, `SELECT electrification FROM engine_configurations`);
  assert.equal(ec.electrification, null); // bare "hybrid" never decides the system
  const drive = await one(db, `SELECT drivetrain_code FROM drivetrains`);
  assert.equal(drive.drivetrain_code, 'awd');
  const quarantine = await db.query<Row>(
    `SELECT field_code, action FROM car_spec_value_quarantine WHERE action = 'unresolved' ORDER BY field_code`,
  );
  assert.deepEqual(
    quarantine.rows.map((r) => r.field_code),
    ['airbag_positions', 'body_style', 'electrification', 'segment', 'transmission_code'],
  );
  await assert.rejects(
    db.query(`UPDATE vehicle_models SET segment = 'sedan' WHERE slug = 'fixture-one'`),
    /ck_vehicle_models_segment/,
  );
  await assert.rejects(
    db.query(`UPDATE engines SET fuel_type = 'Gasoline'`),
    /ck_engines_fuel_type/,
  );
  await assert.rejects(
    db.query(`UPDATE engine_configurations SET electrification = 'battery_electric'`),
    /conflicts/,
  );

  // Decisions 2-4: legacy values stay stored but unqualified.
  const gaps = await one(db, `SELECT * FROM car_spec_unqualified_configurations`);
  assert.equal(gaps.legacy_width_undefined, true);
  assert.equal(gaps.legacy_battery_undefined, true);
  assert.equal(gaps.consumption_unqualified, true);
  assert.equal(gaps.charge_dc_unqualified, true);
  assert.ok(Number(gaps.unresolved_canonical_values) >= 4);
  await assert.rejects(
    db.query(`UPDATE dimensions SET width_with_mirrors_mm = 2100`),
    /ck_dimensions_width_mirrors_needs_state/,
  );
  await db.query(
    `UPDATE dimensions SET width_body_mm = 1850, width_with_mirrors_mm = 2100,
            width_mirrors_state = 'open', payload_kg = 500, towing_braked_kg = 1500`,
  );
  await assert.rejects(
    db.query(
      `UPDATE vehicle_configurations
          SET charge_dc_power_kw = 150, charge_dc_soc_from_pct = 80, charge_dc_soc_to_pct = 10`,
    ),
    /ck_vcfg_charge_dc_soc/,
  );

  // Decision 1: provenance gate + one active record + resolution summary.
  const cfg = '10000000-0000-0000-0000-00000000000c';
  const src = '10000000-0000-0000-0000-00000000000e';
  await assert.rejects(
    db.query(
      `INSERT INTO field_provenance (entity_type, entity_id, field_code, resolution_status)
       VALUES ('vehicle_configuration', $1, 'power_hp', 'value_verified')`,
      [cfg],
    ),
    /ck_field_provenance_(sourced|raw|measurement)/,
  );
  await db.query(
    `INSERT INTO field_provenance
       (entity_type, entity_id, field_code, resolution_status, raw_value_text,
        source_id, source_url, retrieved_at, evidence_text, measurement_definition)
     VALUES ('vehicle_configuration', $1, 'power_hp', 'value_verified', '150 hp',
             $2, 'https://example.test/fixture-one', '2026-12-31', 'Power 150 hp', 'engine')`,
    [cfg, src],
  );
  await assert.rejects(
    db.query(
      `INSERT INTO field_provenance
         (entity_type, entity_id, field_code, resolution_status, not_applicable_reason)
       VALUES ('vehicle_configuration', $1, 'power_hp', 'not_applicable', 'x')`,
      [cfg],
    ),
    /uq_field_provenance_active/,
  );
  await db.query(
    `INSERT INTO field_provenance
       (entity_type, entity_id, field_code, resolution_status, source_id, source_url,
        retrieved_at, evidence_text)
     VALUES ('vehicle_configuration', $1, 'hydrogen_tank_capacity_kg',
             'not_published_by_source', $2, 'https://example.test/fixture-one',
             '2026-12-31', 'page read; no hydrogen figure')`,
    [cfg, src],
  );
  const summary = await one(
    db,
    `SELECT * FROM car_spec_resolution_summary('vehicle_configuration', $1,
       ARRAY['power_hp', 'hydrogen_tank_capacity_kg', 'torque_nm'])`,
    [cfg],
  );
  assert.equal(summary.total_fields, 3);
  assert.equal(summary.resolved_fields, 2);
  assert.equal(summary.not_recorded_fields, 1);
  assert.equal(summary.value_fields, 1);

  // Decision 5: hydrogen fields exist with cycles; a fuel-cell row with no
  // hydrogen resolution is flagged incomplete.
  await db.query(`UPDATE engines SET fuel_type = 'hydrogen_fuel_cell'`);
  await db.query(`UPDATE engine_configurations SET electrification = 'fuel_cell'`);
  const h2 = await one(db, `SELECT hydrogen_incomplete FROM car_spec_unqualified_configurations`);
  assert.equal(h2.hydrogen_incomplete, true);
  await assert.rejects(
    db.query(`UPDATE vehicle_configurations SET hydrogen_range_km = 650`),
    /ck_vcfg_hydrogen_range_needs_cycle/,
  );
  await db.query(
    `UPDATE vehicle_configurations
        SET hydrogen_tank_capacity_kg = 5.6, hydrogen_range_km = 650,
            hydrogen_range_cycle = 'wltp', hydrogen_refuel_time_minutes = 5`,
  );

  // Decision 7: Arabic name origin, alias collision and alias search.
  const modelId = '10000000-0000-0000-0000-000000000003';
  await assert.rejects(
    db.query(
      `INSERT INTO translations (entity_type, entity_id, field, locale_code, value)
       VALUES ('vehicle_model', $1, 'name', 'ar', 'فيكستشر ون')`,
      [modelId],
    ),
    /model_name_ar provenance/,
  );
  await db.query(
    `INSERT INTO field_provenance
       (entity_type, entity_id, field_code, resolution_status, raw_value_text, origin_code,
        source_id, source_url, retrieved_at, evidence_text)
     VALUES ('vehicle_model', $1, 'model_name_ar', 'value_verified', 'فيكستشر ون',
             'editorial_transliteration', $2, 'https://example.test/fixture-one',
             '2026-12-31', 'editorial transliteration decision')`,
    [modelId, src],
  );
  await db.query(
    `INSERT INTO translations (entity_type, entity_id, field, locale_code, value)
     VALUES ('vehicle_model', $1, 'name', 'ar', 'فيكستشر ون')`,
    [modelId],
  );
  const aliasProv = await one(
    db,
    `INSERT INTO field_provenance
       (entity_type, entity_id, field_code, resolution_status, raw_value_text,
        source_id, source_url, retrieved_at, evidence_text)
     VALUES ('vehicle_model', $1, 'aliases', 'value_verified', 'Fixture Uno',
             $2, 'https://example.test/fixture-one', '2026-12-31', 'sold as Fixture Uno')
     RETURNING id`,
    [modelId, src],
  );
  await db.query(
    `INSERT INTO model_aliases
       (model_id, brand_id, alias_name, normalized_alias, alias_type, market, provenance_id)
     VALUES ($1, '10000000-0000-0000-0000-000000000002', 'Fixture Uno',
             normalize_model_alias('Fixture Uno'), 'market_name', 'EG', $2)`,
    [modelId, aliasProv.id],
  );
  await assert.rejects(
    db.query(
      `INSERT INTO model_aliases
         (model_id, brand_id, alias_name, normalized_alias, alias_type, provenance_id)
       VALUES ('10000000-0000-0000-0000-000000000013',
               '10000000-0000-0000-0000-000000000002', 'Fixture-One',
               normalize_model_alias('Fixture-One'), 'spelling_variant', $1)`,
      [aliasProv.id],
    ),
    /collides|uq_model_aliases|provenance/,
  );
  const hits = await db.query<Row>(
    `SELECT kind, entity_id FROM search_catalog(ARRAY['uno'], ARRAY[]::text[], 'all', 20)`,
  );
  assert.ok(hits.rows.some((r) => r.kind === 'model' && r.entity_id === modelId));
  assert.ok(hits.rows.some((r) => r.kind === 'vehicle'));

  // Rollback refuses while 0064 data exists.
  await assert.rejects(db.exec(downSql(FILE)), /0064 cannot be reversed/);
});

test('0064: empty-database down/up round trip', async (t) => {
  const db = await migratedDb('0064');
  t.after(() => db.close());
  await db.exec(downSql(FILE));
  const gone = await db.query<Row>(
    `SELECT count(*)::int AS n FROM information_schema.tables
      WHERE table_name IN ('field_provenance', 'model_aliases',
                           'model_identity_relations', 'car_spec_value_quarantine')`,
  );
  assert.equal(gone.rows[0].n, 0);
  await db.exec(upSql(FILE));
  const back = await db.query<Row>(
    `SELECT count(*)::int AS n FROM information_schema.tables
      WHERE table_name IN ('field_provenance', 'model_aliases',
                           'model_identity_relations', 'car_spec_value_quarantine')`,
  );
  assert.equal(back.rows[0].n, 4);
});

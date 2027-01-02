import assert from 'node:assert/strict';
import test from 'node:test';
import { downSql, migratedDb, upSql } from './pglite';

/**
 * 0071 attributes fitment claims to their declarer (separation of duties on
 * the shared definition); 0072 gives each dimension field one category.
 * Synthetic PGlite fixture only.
 */
test('0071/0072: attribution columns and single-category dimensions', async (t) => {
  const db = await migratedDb('0070');
  t.after(() => db.close());
  await db.exec(upSql('0071_fitment_creator_attribution.sql'));
  await db.exec(upSql('0072_dimensions_single_category.sql'));

  const columns = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_name = 'part_fitments'
        AND column_name IN ('created_by_user_id', 'source_note_by_user_id')`,
  );
  assert.equal(columns.rows[0].n, 2);

  const P = '40000000-0000-0000-0000-0000000000';
  const id = (s: string) => `${P}${s}`;
  await db.exec(`
    INSERT INTO manufacturers (id, name, slug) VALUES ('${id('01')}', 'Fixture Motors', 'fixture-motors');
    INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ('${id('02')}', '${id('01')}', 'Fixture', 'fixture');
    INSERT INTO vehicle_models (id, brand_id, name, slug) VALUES ('${id('03')}', '${id('02')}', 'Fixture One', 'fixture-one');
    INSERT INTO generations (id, model_id, code, start_year) VALUES ('${id('04')}', '${id('03')}', 'GEN1', 2020);
    INSERT INTO markets (id, code, name) VALUES ('${id('05')}', 'EG', 'Egypt');
    INSERT INTO production_years (id, generation_id, market_id, model_year, model_id)
      VALUES ('${id('06')}', '${id('04')}', '${id('05')}', 2024, '${id('03')}');
    INSERT INTO trims (id, production_year_id, name) VALUES ('${id('11')}', '${id('06')}', 'Base');
    INSERT INTO engines (id, engine_code, fuel_type) VALUES ('${id('21')}', 'FX1', 'petrol');
    INSERT INTO engine_configurations (id, engine_id, electrification) VALUES ('${id('31')}', '${id('21')}', 'none');
    INSERT INTO vehicle_configurations (id, trim_id, engine_configuration_id)
      VALUES ('${id('41')}', '${id('11')}', '${id('31')}');
    INSERT INTO dimensions (id, vehicle_configuration_id, length_mm)
      VALUES ('${id('51')}', '${id('41')}', 4500);
    INSERT INTO data_sources (id, name, url)
      VALUES ('${id('61')}', 'Fixture spec', 'https://example.test/spec');
    -- length_mm: verified value on dimensions AND documented unpublished on
    -- the configuration: one field, counted once as value.
    INSERT INTO field_provenance
      (entity_type, entity_id, field_code, resolution_status, raw_value_text,
       source_id, source_url, retrieved_at, evidence_text, measurement_definition)
    VALUES ('dimensions', '${id('51')}', 'length_mm', 'value_verified', '4500',
            '${id('61')}', 'https://example.test/spec', '2026-12-31',
            'printed', 'as printed');
    INSERT INTO field_provenance
      (entity_type, entity_id, field_code, resolution_status, source_id,
       source_url, retrieved_at, evidence_text, official_check_kind, official_check_scope)
    VALUES ('vehicle_configuration', '${id('41')}', 'length_mm',
            'not_published_by_source', '${id('61')}',
            'https://example.test/spec', '2026-12-31', 'absent',
            'manufacturer_spec_sheet', 'dimensions table');
    -- height_mm: verified value beside an open conflict: unresolved.
    INSERT INTO field_provenance
      (entity_type, entity_id, field_code, resolution_status, raw_value_text,
       source_id, source_url, retrieved_at, evidence_text, measurement_definition)
    VALUES ('dimensions', '${id('51')}', 'height_mm', 'value_verified', '1500',
            '${id('61')}', 'https://example.test/spec', '2026-12-31',
            'printed', 'as printed');
    INSERT INTO field_provenance
      (entity_type, entity_id, field_code, resolution_status, evidence_text)
    VALUES ('vehicle_configuration', '${id('41')}', 'height_mm',
            'conflict_open', 'two sheets disagree');
  `);
  const row = (
    await db.query<Record<string, unknown>>(
      'SELECT * FROM car_spec_dimensions_resolution WHERE vehicle_configuration_id = $1',
      [id('41')],
    )
  ).rows[0];
  assert.equal(row.dimension_fields, 8);
  assert.equal(row.value_fields, 1);
  assert.equal(row.not_published_fields, 0);
  assert.equal(row.unresolved_fields, 7);
  assert.equal(
    Number(row.value_fields) +
      Number(row.not_published_fields) +
      Number(row.not_applicable_fields) +
      Number(row.derived_fields) +
      Number(row.unresolved_fields),
    8,
  );
  assert.equal(row.officially_complete, false);
  assert.equal(row.resolution_complete, false);

  await db.exec(downSql('0072_dimensions_single_category.sql'));
  await db.exec(downSql('0071_fitment_creator_attribution.sql'));
  const after = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_name = 'part_fitments'
        AND column_name IN ('created_by_user_id', 'source_note_by_user_id')`,
  );
  assert.equal(after.rows[0].n, 0);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { downSql, migratedDb, upSql } from './pglite';

const FILE = '0067_dimensions_resolution_official_check.sql';
type Row = Record<string, unknown>;
const one = async (
  db: Awaited<ReturnType<typeof migratedDb>>,
  sql: string,
  params: unknown[] = [],
) => (await db.query<Row>(sql, params)).rows[0];

const P = '30000000-0000-0000-0000-0000000000';
const id = (suffix: string) => `${P}${suffix}`;
const DIMENSIONS = [
  'length_mm',
  'width_body_mm',
  'width_with_mirrors_mm',
  'height_mm',
  'wheelbase_mm',
  'front_track_mm',
  'rear_track_mm',
  'ground_clearance_mm',
];

/**
 * 0067 is the owner dimensions criterion for the 2000: a documented
 * not_published_by_source resolution after a specific official check
 * completes a dimension field, while officially-complete (every dimension
 * value-verified) stays a separate tier. Real chain to 0066, a legacy
 * undocumented unpublished row, then 0067. No catalogue data, no shared
 * database, no invented value.
 */
test('0067: documented unpublished resolves dimensions, undocumented does not', async (t) => {
  const db = await migratedDb('0066');
  t.after(() => db.close());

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
    INSERT INTO trims (id, production_year_id, name)
      VALUES ('${id('11')}', '${id('06')}', 'Base'),
             ('${id('12')}', '${id('06')}', 'Complete');
    INSERT INTO engines (id, engine_code, fuel_type)
      VALUES ('${id('21')}', 'FX1', 'petrol');
    INSERT INTO engine_configurations (id, engine_id, electrification)
      VALUES ('${id('31')}', '${id('21')}', 'none');
    INSERT INTO vehicle_configurations (id, trim_id, engine_configuration_id)
      VALUES ('${id('41')}', '${id('11')}', '${id('31')}'),
             ('${id('42')}', '${id('12')}', '${id('31')}');
    INSERT INTO dimensions (id, vehicle_configuration_id, length_mm, width_mm)
      VALUES ('${id('51')}', '${id('41')}', 4500, 1900),
             ('${id('52')}', '${id('42')}', 4600, 1910);
    INSERT INTO data_sources (id, name, url)
      VALUES ('${id('61')}', 'Fixture official spec sheet',
              'https://example.test/fixture-one-spec');
    -- Legacy shape: unpublished recorded before 0067, with source and
    -- evidence but no check kind or scope. It must not count resolved.
    INSERT INTO field_provenance
      (entity_type, entity_id, field_code, resolution_status, source_id,
       source_url, retrieved_at, evidence_text)
    VALUES ('dimensions', '${id('51')}', 'width_with_mirrors_mm',
            'not_published_by_source', '${id('61')}',
            'https://example.test/fixture-one-spec', '2026-12-31',
            'spec sheet read; no mirror width printed');
  `);

  await db.exec(upSql(FILE));

  const resolution = (cfg: string) =>
    one(db, `SELECT * FROM car_spec_dimensions_resolution WHERE vehicle_configuration_id = $1`, [
      cfg,
    ]);

  // Nothing resolved yet: seven fields have no record and the legacy
  // unpublished row is undocumented, so all eight are unresolved. The
  // legacy width_mm value on the row counts for nothing.
  let row = await resolution(id('41'));
  assert.equal(row.dimension_fields, 8);
  assert.equal(row.value_fields, 0);
  assert.equal(row.not_published_fields, 0);
  assert.equal(row.unresolved_fields, 8);
  assert.equal(row.officially_complete, false);
  assert.equal(row.resolution_complete, false);

  // A new unpublished record without the specific official check is refused,
  // as is one carrying a value and one naming an unknown document kind.
  await assert.rejects(
    db.query(
      `INSERT INTO field_provenance
         (entity_type, entity_id, field_code, resolution_status, source_id,
          source_url, retrieved_at, evidence_text)
       VALUES ('dimensions', $1, 'ground_clearance_mm',
               'not_published_by_source', $2,
               'https://example.test/fixture-one-spec', '2026-12-31',
               'looked at the page')`,
      [id('51'), id('61')],
    ),
    /ck_field_provenance_official_check/,
  );
  await assert.rejects(
    db.query(
      `INSERT INTO field_provenance
         (entity_type, entity_id, field_code, resolution_status, raw_value_text,
          source_id, source_url, retrieved_at, evidence_text,
          official_check_kind, official_check_scope)
       VALUES ('dimensions', $1, 'ground_clearance_mm',
               'not_published_by_source', '180 mm', $2,
               'https://example.test/fixture-one-spec', '2026-12-31',
               'absent from the dimensions table',
               'manufacturer_spec_sheet',
               'EG 2024 spec sheet, dimensions table')`,
      [id('51'), id('61')],
    ),
    /ck_field_provenance_unpublished_no_value/,
  );
  await assert.rejects(
    db.query(
      `INSERT INTO field_provenance
         (entity_type, entity_id, field_code, resolution_status, source_id,
          source_url, retrieved_at, evidence_text,
          official_check_kind, official_check_scope)
       VALUES ('dimensions', $1, 'ground_clearance_mm',
               'not_published_by_source', $2,
               'https://example.test/fixture-one-spec', '2026-12-31',
               'absent from the dimensions table', 'dealer_listing',
               'a listing page')`,
      [id('51'), id('61')],
    ),
    /official_check_kind/,
  );

  // Recording the specific check on the legacy row resolves that field;
  // the other seven resolve by verified values. Resolution-complete, but
  // not officially complete: the tiers stay separate.
  await db.query(
    `UPDATE field_provenance
        SET official_check_kind = 'manufacturer_spec_sheet',
            official_check_scope =
              'EG 2024 official spec sheet, dimensions table: length, body ' ||
              'width, height and wheelbase printed; no width with mirrors'
      WHERE entity_type = 'dimensions' AND entity_id = $1
        AND field_code = 'width_with_mirrors_mm'`,
    [id('51')],
  );
  for (const field of DIMENSIONS.filter((f) => f !== 'width_with_mirrors_mm')) {
    await db.query(
      `INSERT INTO field_provenance
         (entity_type, entity_id, field_code, resolution_status, raw_value_text,
          source_id, source_url, retrieved_at, evidence_text,
          measurement_definition)
       VALUES ('dimensions', $1, $2, 'value_verified', 'as printed', $3,
               'https://example.test/fixture-one-spec', '2026-12-31',
               'printed in the dimensions table', 'as the source defines it')`,
      [id('51'), field, id('61')],
    );
  }
  row = await resolution(id('41'));
  assert.equal(row.value_fields, 7);
  assert.equal(row.not_published_fields, 1);
  assert.equal(row.unresolved_fields, 0);
  assert.equal(row.resolution_complete, true);
  assert.equal(row.officially_complete, false);

  // Every dimension value-verified is the officially-complete tier.
  for (const field of DIMENSIONS) {
    await db.query(
      `INSERT INTO field_provenance
         (entity_type, entity_id, field_code, resolution_status, raw_value_text,
          source_id, source_url, retrieved_at, evidence_text,
          measurement_definition)
       VALUES ('vehicle_configuration', $1, $2, 'value_verified',
               'as printed', $3, 'https://example.test/fixture-one-spec',
               '2026-12-31', 'printed in the dimensions table',
               'as the source defines it')`,
      [id('42'), field, id('61')],
    );
  }
  row = await resolution(id('42'));
  assert.equal(row.value_fields, 8);
  assert.equal(row.unresolved_fields, 0);
  assert.equal(row.resolution_complete, true);
  assert.equal(row.officially_complete, true);

  // Rollback refuses while official-check evidence exists, then round-trips
  // once it is gone.
  await assert.rejects(db.exec(downSql(FILE)), /0067 rollback refused/);
  await db.query(`DELETE FROM field_provenance WHERE official_check_kind IS NOT NULL`);
  await db.exec(downSql(FILE));
  const columns = await one(
    db,
    `SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_name = 'field_provenance'
        AND column_name IN ('official_check_kind', 'official_check_scope')`,
  );
  assert.equal(columns.n, 0);
  await db.exec(upSql(FILE));
  row = await resolution(id('42'));
  assert.equal(row.officially_complete, true);
});

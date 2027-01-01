import assert from 'node:assert/strict';
import test from 'node:test';
import { downSql, migratedDb, upSql } from './pglite';

const FILE = '0070_search_active_brand_gate.sql';

/**
 * 0070 makes the admin manufacturer switch real in search: deactivating a
 * manufacturer (or its brand) removes its cars from brand/model/vehicle
 * search, matching list/detail/facets. Synthetic PGlite fixture only.
 */
test('0070: search excludes inactive brands and manufacturers', async (t) => {
  const db = await migratedDb('0069');
  t.after(() => db.close());
  await db.exec(upSql(FILE));
  await db.exec(`
    INSERT INTO manufacturers (id, name, slug) VALUES
      ('10000000-0000-0000-0000-000000000001', 'Fixture Motors', 'fixture-motors'),
      ('10000000-0000-0000-0000-000000000011', 'Dormant Motors', 'dormant-motors');
    INSERT INTO brands (id, manufacturer_id, name, slug) VALUES
      ('10000000-0000-0000-0000-000000000002',
       '10000000-0000-0000-0000-000000000001', 'Fixture', 'fixture'),
      ('10000000-0000-0000-0000-000000000012',
       '10000000-0000-0000-0000-000000000011', 'Dormant', 'dormant');
    INSERT INTO vehicle_models (id, brand_id, name, slug) VALUES
      ('10000000-0000-0000-0000-000000000003',
       '10000000-0000-0000-0000-000000000002', 'Fixture One', 'fixture-one'),
      ('10000000-0000-0000-0000-000000000013',
       '10000000-0000-0000-0000-000000000012', 'Dormant One', 'dormant-one');
    INSERT INTO generations (id, model_id, code, start_year) VALUES
      ('10000000-0000-0000-0000-000000000005',
       '10000000-0000-0000-0000-000000000003', 'GEN1', 2024),
      ('10000000-0000-0000-0000-000000000015',
       '10000000-0000-0000-0000-000000000013', 'GEN2', 2024);
    INSERT INTO markets (id, code, name)
      VALUES ('10000000-0000-0000-0000-000000000007', 'EG', 'Egypt');
    INSERT INTO production_years (id, generation_id, model_id, market_id, model_year) VALUES
      ('10000000-0000-0000-0000-000000000008',
       '10000000-0000-0000-0000-000000000005',
       '10000000-0000-0000-0000-000000000003',
       '10000000-0000-0000-0000-000000000007', 2024),
      ('10000000-0000-0000-0000-000000000018',
       '10000000-0000-0000-0000-000000000015',
       '10000000-0000-0000-0000-000000000013',
       '10000000-0000-0000-0000-000000000007', 2024);
    INSERT INTO trims (id, production_year_id, name, lifecycle) VALUES
      ('10000000-0000-0000-0000-00000000000a',
       '10000000-0000-0000-0000-000000000008', 'Sport', 'active'),
      ('10000000-0000-0000-0000-00000000001a',
       '10000000-0000-0000-0000-000000000018', 'Sport', 'active');
    INSERT INTO vehicle_configurations
      (id, trim_id, lifecycle, verification_status, body_style, source_system, source_record_id)
    VALUES
      ('10000000-0000-0000-0000-00000000000d',
       '10000000-0000-0000-0000-00000000000a', 'active', 'unverified', NULL, 'fixture', 'live-1'),
      ('10000000-0000-0000-0000-00000000001d',
       '10000000-0000-0000-0000-00000000001a', 'active', 'unverified', NULL, 'fixture', 'dormant-1');
  `);
  const vehicles = async () =>
    (
      await db.query<{ entity_id: string }>(
        `SELECT entity_id FROM search_catalog(ARRAY[]::text[], ARRAY['vehicle'], 'vehicles', 50)`,
      )
    ).rows.map((r) => r.entity_id);
  assert.equal((await vehicles()).length, 2, 'both active manufacturers searchable');

  await db.exec(
    `UPDATE manufacturers SET is_active = false
      WHERE id = '10000000-0000-0000-0000-000000000011'`,
  );
  assert.deepEqual(await vehicles(), ['10000000-0000-0000-0000-00000000000d']);
  const dormantHits = await db.query(
    `SELECT kind FROM search_catalog(ARRAY['dormant'], ARRAY[]::text[], 'all', 50)`,
  );
  assert.deepEqual(dormantHits.rows, [], 'inactive manufacturer absent from every branch');

  await db.exec(
    `UPDATE manufacturers SET is_active = true
      WHERE id = '10000000-0000-0000-0000-000000000011';
     UPDATE brands SET is_active = false
      WHERE id = '10000000-0000-0000-0000-000000000012'`,
  );
  assert.deepEqual(await vehicles(), ['10000000-0000-0000-0000-00000000000d']);

  await db.exec(downSql(FILE));
  assert.equal((await vehicles()).length, 2, 'down restores the 0069 search answer');
  await db.exec(upSql(FILE));
  assert.deepEqual(await vehicles(), ['10000000-0000-0000-0000-00000000000d']);
});

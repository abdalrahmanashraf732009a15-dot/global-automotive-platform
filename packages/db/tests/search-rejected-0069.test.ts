import assert from 'node:assert/strict';
import test from 'node:test';
import { downSql, migratedDb, upSql } from './pglite';

const FILE = '0069_search_rejected_gate.sql';

/**
 * 0069 closes the search side of the publish gate: rejected/deprecated
 * configurations and published products were already absent from catalogue
 * list/detail, but search_catalog still returned their names. Unverified
 * rows remain searchable. Synthetic PGlite fixture only.
 */
test('0069: search excludes rejected/deprecated cars and products', async (t) => {
  const db = await migratedDb('0068');
  t.after(() => db.close());
  await db.exec(upSql(FILE));

  await db.exec(`
    INSERT INTO manufacturers (id, name, slug)
      VALUES ('10000000-0000-0000-0000-000000000001', 'Fixture Motors', 'fixture-motors');
    INSERT INTO brands (id, manufacturer_id, name, slug)
      VALUES ('10000000-0000-0000-0000-000000000002',
              '10000000-0000-0000-0000-000000000001', 'Fixture', 'fixture');
    INSERT INTO vehicle_models (id, brand_id, name, slug) VALUES
      ('10000000-0000-0000-0000-000000000003',
       '10000000-0000-0000-0000-000000000002', 'Fixture One', 'fixture-one'),
      ('10000000-0000-0000-0000-000000000004',
       '10000000-0000-0000-0000-000000000002', 'Fixture Rejected', 'fixture-rejected');
    INSERT INTO generations (id, model_id, code, start_year) VALUES
      ('10000000-0000-0000-0000-000000000005',
       '10000000-0000-0000-0000-000000000003', 'GEN1', 2024),
      ('10000000-0000-0000-0000-000000000006',
       '10000000-0000-0000-0000-000000000004', 'GEN2', 2024);
    INSERT INTO markets (id, code, name)
      VALUES ('10000000-0000-0000-0000-000000000007', 'EG', 'Egypt');
    INSERT INTO production_years (id, generation_id, model_id, market_id, model_year) VALUES
      ('10000000-0000-0000-0000-000000000008',
       '10000000-0000-0000-0000-000000000005',
       '10000000-0000-0000-0000-000000000003',
       '10000000-0000-0000-0000-000000000007', 2024),
      ('10000000-0000-0000-0000-000000000009',
       '10000000-0000-0000-0000-000000000006',
       '10000000-0000-0000-0000-000000000004',
       '10000000-0000-0000-0000-000000000007', 2024);
    INSERT INTO trims (id, production_year_id, name, lifecycle) VALUES
      ('10000000-0000-0000-0000-00000000000a',
       '10000000-0000-0000-0000-000000000008', 'Sport', 'active'),
      ('10000000-0000-0000-0000-00000000000b',
       '10000000-0000-0000-0000-000000000009', 'Old', 'active');
    INSERT INTO vehicle_configurations
      (id, trim_id, lifecycle, verification_status, body_style, source_system, source_record_id)
    VALUES
      ('10000000-0000-0000-0000-00000000000d',
       '10000000-0000-0000-0000-00000000000a', 'active', 'unverified', NULL, 'fixture', 'live-1'),
      ('10000000-0000-0000-0000-00000000000e',
       '10000000-0000-0000-0000-00000000000b', 'active', 'rejected', NULL, 'fixture', 'rejected-1'),
      ('10000000-0000-0000-0000-00000000000f',
       '10000000-0000-0000-0000-00000000000a', 'active', 'deprecated', 'sedan', 'fixture', 'deprecated-1');

    INSERT INTO data_sources (id, name, url) VALUES
      ('40000000-0000-0000-0000-0000000000a3', 'Fixture source', 'https://example.test/fixture');
    INSERT INTO product_brands (id, name, slug) VALUES
      ('40000000-0000-0000-0000-000000000001', 'Fixture Parts', 'fixture-parts');
    INSERT INTO product_categories (id, code, name, source_id) VALUES
      ('40000000-0000-0000-0000-000000000002', 'fixture-parts', 'Fixture parts',
       '40000000-0000-0000-0000-0000000000a3');
    INSERT INTO products
      (id, product_brand_id, category_id, sku, name, slug, status, verification_status, source_id,
       source_url, source_fetched_at)
    VALUES
      ('40000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000001',
       '40000000-0000-0000-0000-000000000002', 'FIX-1', 'Fixture plug', 'fixture-plug',
       'published', 'unverified', '40000000-0000-0000-0000-0000000000a3',
       'https://example.test/fixture-plug', DATE '2026-12-31'),
      ('40000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001',
       '40000000-0000-0000-0000-000000000002', 'FIX-2', 'Fixture rejected plug',
       'fixture-rejected-plug', 'published', 'deprecated',
       '40000000-0000-0000-0000-0000000000a3',
       'https://example.test/fixture-rejected-plug', DATE '2026-12-31');
  `);

  const hits = await db.query<{ kind: string; entity_id: string }>(
    `SELECT kind, entity_id FROM search_catalog(ARRAY['fixture'], ARRAY['part'], 'all', 50)`,
  );
  assert.deepEqual(
    hits.rows.filter((r) => r.kind === 'vehicle').map((r) => r.entity_id),
    ['10000000-0000-0000-0000-00000000000d'],
  );
  assert.deepEqual(
    hits.rows.filter((r) => r.kind === 'model').map((r) => r.entity_id),
    ['10000000-0000-0000-0000-000000000003'],
  );
  assert.deepEqual(
    [...new Set(hits.rows.filter((r) => r.kind === 'part').map((r) => r.entity_id))],
    ['40000000-0000-0000-0000-000000000003'],
  );

  const bareVehicles = await db.query<{ entity_id: string }>(
    `SELECT entity_id FROM search_catalog(ARRAY[]::text[], ARRAY['vehicle'], 'vehicles', 50)`,
  );
  assert.deepEqual(
    bareVehicles.rows.map((r) => r.entity_id),
    ['10000000-0000-0000-0000-00000000000d'],
  );
  const bareParts = await db.query<{ entity_id: string }>(
    `SELECT entity_id FROM search_catalog(ARRAY[]::text[], ARRAY['part'], 'all', 50)`,
  );
  assert.deepEqual(
    [
      ...new Set(
        bareParts.rows.filter((r) => r.entity_id.startsWith('40000000')).map((r) => r.entity_id),
      ),
    ],
    ['40000000-0000-0000-0000-000000000003'],
  );

  await db.exec(downSql(FILE));
  const afterDown = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n
       FROM search_catalog(ARRAY[]::text[], ARRAY['vehicle'], 'vehicles', 50)`,
  );
  assert.equal(afterDown.rows[0].n, 3, 'down restores the 0064 search answer');

  await db.exec(upSql(FILE));
  const afterUp = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n
       FROM search_catalog(ARRAY[]::text[], ARRAY['vehicle'], 'vehicles', 50)`,
  );
  assert.equal(afterUp.rows[0].n, 1);
});

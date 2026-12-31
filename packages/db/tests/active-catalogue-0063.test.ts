import assert from 'node:assert/strict';
import test from 'node:test';
import { downSql, migratedDb, upSql } from './pglite';

const FILE = '0063_active_catalogue_search.sql';

/**
 * 0063 completes 0057's read side: search_catalog serves active trims and
 * configurations only, and brand/model hits need an active configuration
 * behind them. It also refuses half-written source provenance. The fixture is
 * synthetic and local (PGlite); it proves nothing about production rows.
 */
test('0063: search serves the active catalogue and provenance pairs stay whole', async (t) => {
  const db = await migratedDb('0062');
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
       '10000000-0000-0000-0000-000000000002', 'Fixture Retired', 'fixture-retired');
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
       '10000000-0000-0000-0000-000000000008', 'Touring', 'withdrawn'),
      ('10000000-0000-0000-0000-00000000000c',
       '10000000-0000-0000-0000-000000000009', 'Old', 'active');
    INSERT INTO vehicle_configurations
      (id, trim_id, lifecycle, body_style, source_system, source_record_id) VALUES
      ('10000000-0000-0000-0000-00000000000d',
       '10000000-0000-0000-0000-00000000000a', 'active', NULL, 'fixture', 'active-1'),
      ('10000000-0000-0000-0000-00000000000e',
       '10000000-0000-0000-0000-00000000000a', 'superseded', 'four-door', 'fixture', 'old-1'),
      ('10000000-0000-0000-0000-00000000000f',
       '10000000-0000-0000-0000-00000000000b', 'active', NULL, 'fixture', 'retired-trim-1'),
      ('10000000-0000-0000-0000-000000000010',
       '10000000-0000-0000-0000-00000000000c', 'withdrawn', NULL, 'fixture', 'retired-model-1');
  `);

  const hits = await db.query<{ kind: string; entity_id: string }>(
    `SELECT kind, entity_id FROM search_catalog(ARRAY['fixture'], ARRAY[]::text[], 'all', 50)`,
  );
  assert.deepEqual(
    hits.rows.filter((r) => r.kind === 'vehicle').map((r) => r.entity_id),
    ['10000000-0000-0000-0000-00000000000d'],
  );
  assert.deepEqual(
    hits.rows.filter((r) => r.kind === 'model').map((r) => r.entity_id),
    ['10000000-0000-0000-0000-000000000003'],
  );
  assert.equal(hits.rows.filter((r) => r.kind === 'brand').length, 1);

  const bare = await db.query<{ entity_id: string }>(
    `SELECT entity_id FROM search_catalog(ARRAY[]::text[], ARRAY['vehicle'], 'vehicles', 50)`,
  );
  assert.deepEqual(
    bare.rows.map((r) => r.entity_id),
    ['10000000-0000-0000-0000-00000000000d'],
  );

  await assert.rejects(
    db.query(
      `UPDATE vehicle_configurations SET source_record_id = NULL
        WHERE id = '10000000-0000-0000-0000-00000000000d'`,
    ),
    /ck_vcfg_source_record_pair/,
  );
  await assert.rejects(
    db.query(
      `UPDATE trims SET retrieved_at = DATE '2026-12-31'
        WHERE id = '10000000-0000-0000-0000-00000000000a'`,
    ),
    /ck_trims_retrieved_needs_source/,
  );
  await assert.rejects(
    db.query(
      `UPDATE generations SET retrieved_at = DATE '2026-12-31'
        WHERE id = '10000000-0000-0000-0000-000000000005'`,
    ),
    /ck_generations_retrieved_needs_source/,
  );
  await assert.rejects(
    db.query(
      `INSERT INTO catalog_aliases (old_kind, old_id, new_kind, new_id, reason, created_by)
       VALUES ('trim', '10000000-0000-0000-0000-00000000000a',
               'trim', '10000000-0000-0000-0000-00000000000a', 'same row', 'reviewer')`,
    ),
    /ck_catalog_aliases_not_self/,
  );

  await db.exec(downSql(FILE));
  const afterDown = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n
       FROM search_catalog(ARRAY[]::text[], ARRAY['vehicle'], 'vehicles', 50)`,
  );
  assert.equal(afterDown.rows[0].n, 4, 'down restores the pre-0063 search answer');

  await db.exec(upSql(FILE));
  const afterUp = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n
       FROM search_catalog(ARRAY[]::text[], ARRAY['vehicle'], 'vehicles', 50)`,
  );
  assert.equal(afterUp.rows[0].n, 1);
});

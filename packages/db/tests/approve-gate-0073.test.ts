import assert from 'node:assert/strict';
import test from 'node:test';
import { downSql, migratedDb, upSql } from './pglite';

const FILE = '0073_approve_verified_pending_only.sql';

/** 0073: the database approval door approves pending rows only, with a reason. */
test('0073: rejected/deprecated and empty reason refuse, pending approves', async (t) => {
  const db = await migratedDb('0072');
  t.after(() => db.close());
  await db.exec(upSql(FILE));
  await db.exec(`
    INSERT INTO users (id, email) VALUES
      ('00000000-0000-0000-0000-000000000001', 'reviewer@example.test');
    INSERT INTO manufacturers (id, name, slug) VALUES
      ('30000000-0000-0000-0000-000000000001', 'TestMaker', 'testmaker');
    INSERT INTO brands (id, manufacturer_id, name, slug) VALUES
      ('30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'TestBrand', 'testbrand');
    INSERT INTO vehicle_models (id, brand_id, name, slug) VALUES
      ('30000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000002', 'TestModel', 'testmodel');
    INSERT INTO generations (id, model_id, code, start_year) VALUES
      ('30000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000003', 'T1', 2020),
      ('30000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000003', 'T2', 2022),
      ('30000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000003', 'T3', 2024);
    INSERT INTO data_sources (id, name, url) VALUES
      ('40000000-0000-0000-0000-0000000000a3', 'Other source', 'https://example.test/other');
    INSERT INTO product_brands (id, name, slug) VALUES
      ('40000000-0000-0000-0000-000000000001', 'PB', 'pb');
    INSERT INTO product_categories (id, code, name, source_id) VALUES
      ('40000000-0000-0000-0000-000000000002', 'spark-plug', 'Spark plugs', '40000000-0000-0000-0000-0000000000a3');
    INSERT INTO products (id, product_brand_id, category_id, sku, name, slug, source_id) VALUES
      ('40000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000001',
       '40000000-0000-0000-0000-000000000002', 'X-1', 'Plug', 'plug',
       '40000000-0000-0000-0000-0000000000a3');
    INSERT INTO compatibility_records
      (id, product_id, generation_id, verification_status, source_id, source_url, source_fetched_at)
    VALUES
      ('50000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
       '30000000-0000-0000-0000-000000000004', 'rejected',
       '40000000-0000-0000-0000-0000000000a3', 'https://example.test/other#page=1', '2026-12-16'),
      ('50000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-000000000003',
       '30000000-0000-0000-0000-000000000005', 'deprecated',
       '40000000-0000-0000-0000-0000000000a3', 'https://example.test/other#page=2', '2026-12-16'),
      ('50000000-0000-0000-0000-00000000000c', '40000000-0000-0000-0000-000000000003',
       '30000000-0000-0000-0000-000000000006', 'in_review',
       '40000000-0000-0000-0000-0000000000a3', 'https://example.test/other#page=3', '2026-12-16');
  `);
  const actor = '00000000-0000-0000-0000-000000000001';
  const approve = (id: string, reason: string | null) =>
    db.query(`SELECT fn_approve_verified('compatibility_records', $1, 95, $2, $3)`, [
      id,
      actor,
      reason,
    ]);
  await assert.rejects(
    approve('50000000-0000-0000-0000-00000000000a', 'checked'),
    /not pending verification/,
  );
  await assert.rejects(
    approve('50000000-0000-0000-0000-00000000000b', 'checked'),
    /not pending verification/,
  );
  await assert.rejects(approve('50000000-0000-0000-0000-00000000000c', '  '), /reason is required/);
  await approve('50000000-0000-0000-0000-00000000000c', 'reviewer checked the page');
  const { rows } = await db.query<{ v: string }>(
    `SELECT verification_status AS v FROM compatibility_records
      WHERE id = '50000000-0000-0000-0000-00000000000c'`,
  );
  assert.equal(rows[0].v, 'verified');
  await db.exec(downSql(FILE));
});

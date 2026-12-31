import assert from 'node:assert/strict';
import test from 'node:test';
import { downSql, migratedDb, upSql } from './pglite';

const FILE = '0061_mark_transferred_fitment_claims.sql';
const NGK_URL =
  'https://www.ngkntk.com/fileadmin/general_content_all_countries/catalogues/2026/ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf';
const ATE_URL =
  'https://www.ate-brakes.com/media/6559/catalogue-ate-drum-brakes-trommelbremsen-2026.pdf';

/**
 * 0058 added is_reference_only with default false and never marked the rows
 * already there. 0061 marks the transferred NGK/ATE claims (7,260 + 2,261 =
 * 9,521 in the feeds) by provenance, leaves verified rows and the draft
 * products alone, and holds the invariant in the schema. This runs the real
 * migration chain to 0060, seeds one row of each kind, then applies 0061
 * twice to prove the marking and its idempotence on a real PostgreSQL.
 */
test('0061: transferred NGK/ATE claims are marked reference-only, nothing else moves', async (t) => {
  const db = await migratedDb('0060');
  t.after(() => db.close());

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
      ('40000000-0000-0000-0000-0000000000a1', 'NGK catalogue', '${NGK_URL}'),
      ('40000000-0000-0000-0000-0000000000a2', 'ATE catalogue', '${ATE_URL}'),
      ('40000000-0000-0000-0000-0000000000a3', 'Other source', 'https://example.test/other');
    INSERT INTO product_brands (id, name, slug) VALUES
      ('40000000-0000-0000-0000-000000000001', 'PB', 'pb');
    INSERT INTO product_categories (id, code, name, source_id) VALUES
      ('40000000-0000-0000-0000-000000000002', 'spark-plug', 'Spark plugs', '40000000-0000-0000-0000-0000000000a3');
    INSERT INTO products (id, product_brand_id, category_id, sku, name, slug, source_id) VALUES
      ('40000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000001',
       '40000000-0000-0000-0000-000000000002', 'NGK-0005', 'Plug', 'plug',
       '40000000-0000-0000-0000-0000000000a1'),
      ('40000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001',
       '40000000-0000-0000-0000-000000000002', 'ATE-1', 'Shoe', 'shoe',
       '40000000-0000-0000-0000-0000000000a2');
  `);

  const compat = async (
    id: string,
    product: string,
    generation: string,
    sourceId: string,
    sourceUrl: string | null,
    status = 'unverified',
  ) => {
    await db.query(
      `INSERT INTO compatibility_records
         (id, product_id, generation_id, verification_status, source_id, source_url, source_fetched_at)
       VALUES ($1, $2, $3, $4, $5, $6, '2026-12-16')`,
      [id, product, generation, status, sourceId, sourceUrl],
    );
  };
  const P1 = '40000000-0000-0000-0000-000000000003';
  const P2 = '40000000-0000-0000-0000-000000000004';
  const G1 = '30000000-0000-0000-0000-000000000004';
  const G2 = '30000000-0000-0000-0000-000000000005';
  const NGK = '40000000-0000-0000-0000-0000000000a1';
  const ATE = '40000000-0000-0000-0000-0000000000a2';
  const OTHER = '40000000-0000-0000-0000-0000000000a3';

  // a: NGK claim identified by its page url. b: ATE claim identified only by
  // source_id. c: NGK claim a reviewer already verified. d: another source.
  // e: NGK claim in a non-verified review state.
  await compat('50000000-0000-0000-0000-00000000000a', P1, G1, NGK, `${NGK_URL}#page=304`);
  await compat('50000000-0000-0000-0000-00000000000b', P2, G1, ATE, null);
  await compat('50000000-0000-0000-0000-00000000000c', P1, G2, NGK, `${NGK_URL}#page=305`);
  await compat(
    '50000000-0000-0000-0000-00000000000d',
    P2,
    G2,
    OTHER,
    'https://example.test/other#page=1',
  );
  await compat(
    '50000000-0000-0000-0000-00000000000e',
    P2,
    '30000000-0000-0000-0000-000000000006',
    NGK,
    `${NGK_URL}#page=306`,
    'rejected',
  );
  await db.query(
    `SELECT fn_approve_verified('compatibility_records', $1, 95, $2, 'reviewer checked the page')`,
    ['50000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000001'],
  );

  const state = async () => {
    const { rows } = await db.query<{ id: string; v: string; ref: boolean }>(
      `SELECT right(id::text, 1) AS id, verification_status AS v, is_reference_only AS ref
         FROM compatibility_records ORDER BY id`,
    );
    return Object.fromEntries(rows.map((r) => [r.id, `${r.v}/${r.ref}`]));
  };

  // Before 0061 every transferred claim sits at the 0058 default: unmarked.
  assert.deepEqual(await state(), {
    a: 'unverified/false',
    b: 'unverified/false',
    c: 'verified/false',
    d: 'unverified/false',
    e: 'rejected/false',
  });

  await db.exec(upSql(FILE));
  const afterFirst = await state();
  assert.deepEqual(afterFirst, {
    a: 'unverified/true', // NGK page url: marked
    b: 'unverified/true', // ATE source_id: marked
    c: 'verified/false', // already verified: never demoted, never marked
    d: 'unverified/false', // not a transferred catalogue claim
    e: 'rejected/true', // transferred and not verified: marked
  });

  // Idempotent: a second run changes nothing.
  await db.exec(upSql(FILE));
  assert.deepEqual(await state(), afterFirst);

  // The draft products are untouched.
  const products = await db.query<{ status: string; n: number }>(
    'SELECT status, count(*)::int AS n FROM products GROUP BY status',
  );
  assert.deepEqual(products.rows, [{ status: 'draft', n: 2 }]);

  // The schema holds the invariant, and approval is the way out of it:
  // verifying a marked claim succeeds and clears the flag in the same update.
  const constraint = await db.query<{ def: string }>(
    `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
      WHERE conname = 'ck_compat_reference_not_verified'`,
  );
  assert.match(constraint.rows[0].def, /is_reference_only/);
  assert.match(constraint.rows[0].def, /verified/);

  await db.query(
    `SELECT fn_approve_verified('compatibility_records', $1, 95, $2, 'reviewer checked the page')`,
    ['50000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001'],
  );
  assert.equal((await state()).a, 'verified/false');

  // Down removes the guards but deliberately keeps the marking; up re-applies.
  await db.exec(downSql(FILE));
  const gone = await db.query(
    `SELECT 1 FROM pg_constraint WHERE conname = 'ck_compat_reference_not_verified'`,
  );
  assert.equal(gone.rows.length, 0);
  assert.equal((await state()).b, 'unverified/true', 'the marking survives the down migration');
  await db.exec(upSql(FILE));
  assert.equal((await state()).b, 'unverified/true');
});

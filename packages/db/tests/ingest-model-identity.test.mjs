import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { upsertModel } from '../../../scripts/ingestion/ingest-nhtsa.ts';

/**
 * SYNTHETIC-LOCAL-ONLY: the ingestion path's model identity (import fix §6).
 *
 * `upsertModel` used `ON CONFLICT (slug)` and fell back to a lookup by slug alone. Under
 * 0046 the conflict target fails with 42P10 and the fallback would hand one brand another
 * brand's model row. The lookup is now brand-scoped and lookup-only: a model the brand
 * does not already hold is a refusal, never a creation (model-brand-lookup.test.ts
 * covers the same decision end to end; this file pins the ingestion entry point).
 *
 * Run by packages/db/scripts/run-db-tests.mjs on a fresh gap_test_* database, or by hand
 * from packages/db, which is where `pg` resolves:
 *
 *   VISION_TEST_DB=synthetic-local-only \
 *   DATABASE_URL=postgresql://…@127.0.0.1:54329/gap_test_nhtsa \
 *     node --import tsx --test packages/db/tests/ingest-model-identity.test.mjs
 */

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}
const parsed = new URL(url);
const localHost = ['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname);
const throwawayName = /^gap_test_[a-z0-9_]+$/.test(parsed.pathname.replace(/^\//, ''));
if (process.env.VISION_TEST_DB !== 'synthetic-local-only' || !localHost || !throwawayName) {
  console.error(
    'REFUSED: this is a review-only test that writes rows.\n' +
      'It runs only against a throwaway local database named gap_test_* with VISION_TEST_DB=synthetic-local-only.\n' +
      `got: host=${parsed.hostname} database=${parsed.pathname.slice(1)} VISION_TEST_DB=${process.env.VISION_TEST_DB ?? '<unset>'}`,
  );
  process.exit(2);
}

test('a held model is returned, and a miss refuses and creates nothing', async () => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  let manufacturerId = '';
  let brandId = '';
  try {
    const one = async (sql, params = []) => (await client.query(sql, params)).rows[0].id;
    manufacturerId = await one(
      `INSERT INTO manufacturers (name, slug) VALUES ('Nhtsa Fixture', 'nhtsa-fixture') RETURNING id`,
    );
    brandId = await one(
      `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, 'Fixture', 'nhtsa-fixture-brand') RETURNING id`,
      [manufacturerId],
    );

    await assert.rejects(
      () => upsertModel(client, brandId, 'Duster'),
      /no row named "duster" under brand .*: refused, nothing created/,
      'a model the brand does not hold is refused',
    );
    const empty = await client.query(
      `SELECT count(*)::int AS n FROM vehicle_models WHERE brand_id = $1`,
      [brandId],
    );
    assert.equal(empty.rows[0].n, 0, 'the refusal created nothing');

    const seededId = await one(
      `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1, 'Duster', 'duster') RETURNING id`,
      [brandId],
    );
    const [foundId, created] = await upsertModel(client, brandId, 'Duster');
    assert.equal(created, false, 'a held model is reused, never created');
    assert.equal(foundId, seededId, 'and it is the seeded row');
  } finally {
    if (brandId) await client.query('DELETE FROM vehicle_models WHERE brand_id = $1', [brandId]);
    if (brandId) await client.query('DELETE FROM brands WHERE id = $1', [brandId]);
    if (manufacturerId)
      await client.query('DELETE FROM manufacturers WHERE id = $1', [manufacturerId]);
    await client.end();
  }
});

test('two brands may hold one slug, and each gets its own row', async () => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  let manufacturerId = '';
  const brands = [];
  try {
    const one = async (sql, params = []) => (await client.query(sql, params)).rows[0].id;
    manufacturerId = await one(
      `INSERT INTO manufacturers (name, slug) VALUES ('Nhtsa Fixture 2', 'nhtsa-fixture-2') RETURNING id`,
    );
    const ids = [];
    for (const name of ['Renault', 'Dacia']) {
      const brandId = await one(
        `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, $2, $3) RETURNING id`,
        [manufacturerId, name, `nhtsa-${name.toLowerCase()}`],
      );
      brands.push(brandId);
      const seededId = await one(
        `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1, 'Duster', 'duster') RETURNING id`,
        [brandId],
      );
      const [modelId, created] = await upsertModel(client, brandId, 'Duster');
      assert.equal(created, false, `${name}'s Duster is reused, not created`);
      assert.equal(modelId, seededId, `${name} gets its own row`);
      ids.push(modelId);
    }
    assert.notEqual(ids[0], ids[1], 'the two brands do not share a model row');
  } finally {
    for (const brandId of brands)
      await client.query('DELETE FROM vehicle_models WHERE brand_id = $1', [brandId]);
    for (const brandId of brands) await client.query('DELETE FROM brands WHERE id = $1', [brandId]);
    if (manufacturerId)
      await client.query('DELETE FROM manufacturers WHERE id = $1', [manufacturerId]);
    await client.end();
  }
});

test('the same brand and name with a different slug reuses the row (uq_model_name)', async () => {
  /* uq_model_name is (brand_id, name): a record whose name is already there under
     another slug must find that row by name, not refuse or duplicate it. */
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  let manufacturerId = '';
  let brandId = '';
  try {
    const one = async (sql, params = []) => (await client.query(sql, params)).rows[0].id;
    manufacturerId = await one(
      `INSERT INTO manufacturers (name, slug) VALUES ('Nhtsa Fixture 3', 'nhtsa-fixture-3') RETURNING id`,
    );
    brandId = await one(
      `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, 'Fixture3', 'nhtsa-fixture-3-brand') RETURNING id`,
      [manufacturerId],
    );

    const firstId = await one(
      `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1, 'Duster', 'duster-original') RETURNING id`,
      [brandId],
    );

    /* Same brand, same name, a different slug on the held row. */
    const [reusedId, created] = await upsertModel(client, brandId, 'Duster');
    assert.equal(created, false, 'nothing new is inserted');
    assert.equal(reusedId, firstId, 'the row found by name is returned');

    const rows = await client.query(
      `SELECT count(*)::int AS n FROM vehicle_models WHERE brand_id = $1`,
      [brandId],
    );
    assert.equal(rows.rows[0].n, 1, 'still one model row for the brand');
  } finally {
    if (brandId) await client.query('DELETE FROM vehicle_models WHERE brand_id = $1', [brandId]);
    if (brandId) await client.query('DELETE FROM brands WHERE id = $1', [brandId]);
    if (manufacturerId)
      await client.query('DELETE FROM manufacturers WHERE id = $1', [manufacturerId]);
    await client.end();
  }
});

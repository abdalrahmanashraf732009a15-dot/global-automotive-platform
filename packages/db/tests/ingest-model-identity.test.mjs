import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { upsertModel } from '../../../scripts/ingestion/ingest-nhtsa.ts';

/**
 * REVIEW-ONLY, SYNTHETIC-LOCAL-ONLY: the ingestion path's model identity (import fix §6).
 *
 * `upsertModel` used `ON CONFLICT (slug)` and fell back to a lookup by slug alone. Under
 * 0046 the conflict target fails with 42P10 and the fallback would hand one brand another
 * brand's model row.
 *
 * Manual run, not CI: this file needs a PostgreSQL that the caller supplies, and the
 * repository's test jobs do not start one for it. It is run by hand against a throwaway
 * local database (gap_test_*), and the guard below refuses anything else. CI does not
 * execute it, and nothing here claims it does.
 *
 * Run from packages/db, which is where `pg` resolves:
 *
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

test('a new model is inserted, and the same brand and slug returns that row again', async () => {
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

    const [createdId, created] = await upsertModel(client, brandId, 'Duster', 'duster');
    assert.equal(created, true, 'the first call inserts');

    const [againId, againCreated] = await upsertModel(client, brandId, 'Duster', 'duster');
    assert.equal(againCreated, false, 'the second call reuses');
    assert.equal(againId, createdId, 'and reuses the same row');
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
      const [modelId, created] = await upsertModel(client, brandId, 'Duster', 'duster');
      assert.equal(created, true, `${name}'s Duster is its own row`);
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
  /* The realistic conflict the read-back exists for: uq_model_name is (brand_id, name), so a
     record whose name is already there under another slug cannot insert, and the lookup has
     to find it by name rather than hand back nothing. */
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

    /* Same brand, same name, a different slug: the insert conflicts on uq_model_name. */
    const [reusedId, created] = await upsertModel(client, brandId, 'Duster', 'duster-renamed');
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

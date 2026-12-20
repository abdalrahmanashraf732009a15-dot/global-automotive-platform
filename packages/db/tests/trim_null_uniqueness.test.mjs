import { test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { upsertTrim } from '../scripts/lib/import-identity.mjs';

/**
 * The trim lookup and the database rule (import fix §5).
 *
 * The bug was `name = $2` against a nullable column: NULL never matched, so every
 * import inserted another NULL-name trim and another configuration hanging off it.
 * These tests need a migrated database (0044 applies the partial unique index):
 *
 *   DATABASE_URL=postgresql://… node --test packages/db/tests/trim_null_uniqueness.test.mjs
 */

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

async function fixture(client) {
  const suffix = Math.random().toString(16).slice(2, 10);
  const mf = await client.query(
    'INSERT INTO manufacturers (name, slug) VALUES ($1, $2) RETURNING id',
    [`Test ${suffix}`, `test-${suffix}`],
  );
  const brand = await client.query(
    'INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, $2, $3) RETURNING id',
    [mf.rows[0].id, `Test ${suffix}`, `test-brand-${suffix}`],
  );
  const model = await client.query(
    'INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1, $2, $3) RETURNING id',
    [brand.rows[0].id, `Model ${suffix}`, `test-model-${suffix}`],
  );
  const gen = await client.query(
    'INSERT INTO generations (model_id, code, start_year) VALUES ($1, $2, $3) RETURNING id',
    [model.rows[0].id, `gen-${suffix}`, 2024],
  );
  const mk = await client.query(
    'INSERT INTO markets (code, name) VALUES ($1, $2) RETURNING id',
    [`T${suffix.slice(0, 4).toUpperCase()}`, `Market ${suffix}`],
  );
  const py = await client.query(
    'INSERT INTO production_years (generation_id, market_id, model_year) VALUES ($1, $2, $3) RETURNING id',
    [gen.rows[0].id, mk.rows[0].id, 2024],
  );
  return py.rows[0].id;
}

async function cleanup(client, productionYearId) {
  await client.query('DELETE FROM trims WHERE production_year_id = $1', [productionYearId]);
}

test('a NULL-name trim is found on the second lookup instead of inserted again', async () => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const py = await fixture(client);
    const first = await upsertTrim(client, py, null);
    const second = await upsertTrim(client, py, null);
    assert.equal(first, second, 'the same production year and NULL name must return one row');
    const { rows } = await client.query('SELECT count(*)::int AS n FROM trims WHERE production_year_id = $1', [py]);
    assert.equal(rows[0].n, 1);
    await cleanup(client, py);
  } finally {
    await client.end();
  }
});

test('two concurrent writers create one trim, not two', async () => {
  const a = new pg.Client({ connectionString: url });
  const b = new pg.Client({ connectionString: url });
  await a.connect();
  await b.connect();
  try {
    const py = await fixture(a);
    /* Both clients look first, both find nothing, both insert. The index refuses the
       second insert and the loser re-reads the winner's row. */
    const [ra, rb] = await Promise.all([upsertTrim(a, py, null), upsertTrim(b, py, null)]);
    assert.equal(ra, rb, 'both writers must end up with the same trim id');
    const { rows } = await a.query('SELECT count(*)::int AS n FROM trims WHERE production_year_id = $1', [py]);
    assert.equal(rows[0].n, 1, 'the database holds exactly one trim for this production year');
    await cleanup(a, py);
  } finally {
    await a.end();
    await b.end();
  }
});

test('the database refuses a second NULL-name trim written by hand', async () => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const py = await fixture(client);
    await client.query('INSERT INTO trims (production_year_id, name) VALUES ($1, NULL)', [py]);
    await assert.rejects(
      () => client.query('INSERT INTO trims (production_year_id, name) VALUES ($1, NULL)', [py]),
      (error) => error.code === '23505',
      'the partial unique index must refuse the duplicate',
    );
    await cleanup(client, py);
  } finally {
    await client.end();
  }
});

test('a named trim still behaves as before (no regression on uq_trim_name)', async () => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const py = await fixture(client);
    const first = await upsertTrim(client, py, '1.5 TSI 150');
    const second = await upsertTrim(client, py, '1.5 TSI 150');
    assert.equal(first, second);
    const other = await upsertTrim(client, py, '2.0 TSI 200');
    assert.notEqual(first, other, 'two named trims are two rows');
    await cleanup(client, py);
  } finally {
    await client.end();
  }
});

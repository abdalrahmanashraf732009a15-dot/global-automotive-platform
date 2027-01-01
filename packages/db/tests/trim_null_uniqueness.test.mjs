import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { upsertTrim } from '../scripts/lib/import-identity.mjs';

/**
 * REVIEW-ONLY, SYNTHETIC-LOCAL-ONLY test for the trim lookup and the database rule
 * (import fix §5).
 *
 * The bug was `name = $2` against a nullable column: NULL never matched, so every
 * import inserted another NULL-name trim and another configuration hanging off it.
 *
 * What this file proves, and what it does not:
 *   - proves: on a clean local database migrated to 0044, a NULL-name trim is found on
 *     the second lookup, two writers cannot both insert one, and the index refuses a
 *     hand-written duplicate;
 *   - does NOT prove: that 0044 can be applied to a database that already holds
 *     duplicates (its pre-check refuses instead), that it cleans anything, or anything
 *     at all about production. It is a local, synthetic check.
 *
 * Isolation: the test refuses to run unless the target is a throwaway local database
 * whose name starts with `gap_test_`, and unless VISION_TEST_DB says so explicitly.
 * It creates its own fixtures and deletes every one of them, in foreign-key order.
 *
 *   VISION_TEST_DB=synthetic-local-only \
 *   DATABASE_URL=postgresql://…@127.0.0.1:54329/gap_test_trim \
 *     node --test packages/db/tests/trim_null_uniqueness.test.mjs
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

/** Every row this file creates, so it can delete all of them again. */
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
  const mk = await client.query('INSERT INTO markets (code, name) VALUES ($1, $2) RETURNING id', [
    `T${suffix.slice(0, 4).toUpperCase()}`,
    `Market ${suffix}`,
  ]);
  /* 0053 made production_years.model_id NOT NULL: the fixture carries the
     generation's model, as every real row does. */
  const py = await client.query(
    'INSERT INTO production_years (generation_id, market_id, model_year, model_id) VALUES ($1, $2, $3, $4) RETURNING id',
    [gen.rows[0].id, mk.rows[0].id, 2024, model.rows[0].id],
  );
  return {
    productionYearId: py.rows[0].id,
    ids: {
      manufacturer: mf.rows[0].id,
      brand: brand.rows[0].id,
      model: model.rows[0].id,
      generation: gen.rows[0].id,
      market: mk.rows[0].id,
      productionYear: py.rows[0].id,
    },
  };
}

/** Delete everything fixture() created, children first. */
async function cleanup(client, f) {
  await client.query('DELETE FROM trims WHERE production_year_id = $1', [f.productionYearId]);
  await client.query('DELETE FROM production_years WHERE id = $1', [f.ids.productionYear]);
  await client.query('DELETE FROM generations WHERE id = $1', [f.ids.generation]);
  await client.query('DELETE FROM vehicle_models WHERE id = $1', [f.ids.model]);
  await client.query('DELETE FROM brands WHERE id = $1', [f.ids.brand]);
  await client.query('DELETE FROM manufacturers WHERE id = $1', [f.ids.manufacturer]);
  await client.query('DELETE FROM markets WHERE id = $1', [f.ids.market]);
}

/* Every client this file opens, so a fixture that throws before a test's
   finally can still be closed: an open client keeps the test process alive
   and the suite hangs instead of reporting the failure. */
const clients = [];
const connect = async () => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  clients.push(client);
  return client;
};
test.after(async () => {
  for (const client of clients) await client.end().catch(() => {});
});

test('a NULL-name trim is found on the second lookup instead of inserted again', async () => {
  const client = await connect();
  const f = await fixture(client);
  try {
    const first = await upsertTrim(client, f.productionYearId, null);
    const second = await upsertTrim(client, f.productionYearId, null);
    assert.equal(first, second, 'the same production year and NULL name must return one row');
    const { rows } = await client.query(
      'SELECT count(*)::int AS n FROM trims WHERE production_year_id = $1',
      [f.productionYearId],
    );
    assert.equal(rows[0].n, 1);
  } finally {
    await cleanup(client, f);
    await client.end();
  }
});

test('the collision is forced, not hoped for: both writers look before either inserts', async () => {
  /* A barrier, so the two SELECTs both return nothing and both INSERTs are attempted:
     without it, one writer can finish before the other starts and the test proves
     nothing about the race. */
  const a = await connect();
  const b = await connect();
  const f = await fixture(a);
  try {
    const lookA = await a.query(
      'SELECT id FROM trims WHERE production_year_id = $1 AND name IS NOT DISTINCT FROM NULL LIMIT 1',
      [f.productionYearId],
    );
    const lookB = await b.query(
      'SELECT id FROM trims WHERE production_year_id = $1 AND name IS NOT DISTINCT FROM NULL LIMIT 1',
      [f.productionYearId],
    );
    assert.equal(lookA.rows.length, 0, 'writer A must see nothing before inserting');
    assert.equal(lookB.rows.length, 0, 'writer B must see nothing before inserting');

    const insert = (c) =>
      c.query('INSERT INTO trims (production_year_id, name) VALUES ($1, NULL) RETURNING id', [
        f.productionYearId,
      ]);
    const [ra, rb] = await Promise.allSettled([insert(a), insert(b)]);
    const ok = [ra, rb].filter((r) => r.status === 'fulfilled');
    const failed = [ra, rb].filter((r) => r.status === 'rejected');
    assert.equal(ok.length, 1, 'exactly one insert may win');
    assert.equal(failed.length, 1, 'exactly one insert must be refused');
    assert.equal(failed[0].reason.code, '23505', 'the refusal is a unique violation');

    /* And the loser's recovery path — what upsertTrim does — finds the winner. */
    const winner = ok[0].value.rows[0].id;
    const recovered = await upsertTrim(failed === rb ? b : a, f.productionYearId, null);
    assert.equal(recovered, winner);
  } finally {
    await cleanup(a, f);
    await a.end();
    await b.end();
  }
});

test('local concurrency observation (nondeterministic): two upsertTrim calls agree', async () => {
  /* Not a proof of the race: the two calls may not overlap. The deterministic barrier
     test above is the one that forces it. This one records what the helper does when
     two callers run at the same time on this machine. */
  const a = await connect();
  const b = await connect();
  const f = await fixture(a);
  try {
    const [ra, rb] = await Promise.all([
      upsertTrim(a, f.productionYearId, null),
      upsertTrim(b, f.productionYearId, null),
    ]);
    assert.equal(ra, rb);
    const { rows } = await a.query(
      'SELECT count(*)::int AS n FROM trims WHERE production_year_id = $1',
      [f.productionYearId],
    );
    assert.equal(rows[0].n, 1);
  } finally {
    await cleanup(a, f);
    await a.end();
    await b.end();
  }
});

test('the database refuses a second NULL-name trim written by hand', async () => {
  const client = await connect();
  const f = await fixture(client);
  try {
    await client.query('INSERT INTO trims (production_year_id, name) VALUES ($1, NULL)', [
      f.productionYearId,
    ]);
    await assert.rejects(
      () =>
        client.query('INSERT INTO trims (production_year_id, name) VALUES ($1, NULL)', [
          f.productionYearId,
        ]),
      (error) => error.code === '23505',
      'the partial unique index must refuse the duplicate',
    );
  } finally {
    await cleanup(client, f);
    await client.end();
  }
});

test('a named trim still behaves as before (no regression on uq_trim_name)', async () => {
  const client = await connect();
  const f = await fixture(client);
  try {
    const first = await upsertTrim(client, f.productionYearId, '1.5 TSI 150');
    const second = await upsertTrim(client, f.productionYearId, '1.5 TSI 150');
    assert.equal(first, second);
    const other = await upsertTrim(client, f.productionYearId, '2.0 TSI 200');
    assert.notEqual(first, other, 'two named trims are two rows');
  } finally {
    await cleanup(client, f);
    await client.end();
  }
});

test('the migration pre-check refuses a database that already holds the duplicate', async () => {
  /* The rule can only be added to a clean table, and 0044 says so instead of choosing
     which of two trims to keep. This runs the migration's own pre-check block, verbatim,
     against a table that does hold the duplicate — inside a transaction that is rolled
     back, so the throwaway database is left as it was. */
  const client = await connect();
  const f = await fixture(client);
  const sql = readFileSync('packages/db/migrations/0044_trim_null_uniqueness.sql', 'utf8');
  const start = sql.indexOf('DO $$');
  const end = sql.indexOf('$$;', start) + 3;
  assert.ok(start >= 0 && end > start, 'the migration must carry its pre-check block');
  const preCheck = sql.slice(start, end);

  await client.query('BEGIN');
  try {
    /* Drop the rule inside the transaction so the duplicate can exist, which is the
       state a database that never got 0044 is in. */
    await client.query('DROP INDEX IF EXISTS uq_trim_name_null');
    await client.query('INSERT INTO trims (production_year_id, name) VALUES ($1, NULL)', [
      f.productionYearId,
    ]);
    await client.query('INSERT INTO trims (production_year_id, name) VALUES ($1, NULL)', [
      f.productionYearId,
    ]);
    await assert.rejects(
      () => client.query(preCheck),
      /carry more than one NULL-name trim/,
      'the pre-check must refuse, not pick a row to keep',
    );
  } finally {
    await client.query('ROLLBACK');
    await cleanup(client, f);
    await client.end();
  }
});

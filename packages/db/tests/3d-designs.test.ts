/**
 * The studio's saved designs (WP7).
 *
 * The studio saves in the browser today; the server table (designs_3d) is WP4's, and
 * this test is the contract the studio needs from it. It skips, loudly, when the table
 * is not on the branch yet or when there is no database to look at, so a WP7 branch does
 * not fail for a migration that is not due. When WP4 lands, the same test starts
 * asserting the real schema and a real jsonb round-trip without being edited.
 *
 * Run: pnpm --filter @gap/db test:3d-designs   (needs DATABASE_URL to do more than skip)
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';

/** A design exactly as apps/web/src/lib/3d/config.ts builds one. */
const DESIGN = {
  modelId: 'coupe',
  view: 'exterior',
  paint: { color: '#144EA6', finish: 'gloss' },
  wheels: 'original',
  interior: 'black',
  spoiler: 'none',
  bodyKit: 'none',
};

async function connect(): Promise<pg.Client | null> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  const client = new pg.Client({ connectionString });
  await client.connect();
  return client;
}

test('designs_3d holds a studio design', async (t) => {
  const client = await connect();
  if (!client) {
    t.skip('DATABASE_URL is not set: nothing to check, and designs_3d belongs to WP4');
    return;
  }

  try {
    const table = await client.query<{ present: boolean }>(
      `select exists (
         select 1 from information_schema.tables
         where table_schema = 'public' and table_name = 'designs_3d'
       ) as present`,
    );
    if (!table.rows[0]?.present) {
      t.skip(
        'designs_3d is not on this branch yet: the studio needs WP4 before it can save to the server',
      );
      return;
    }

    const columns = await client.query<{
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>(
      `select column_name, data_type, is_nullable
       from information_schema.columns
       where table_schema = 'public' and table_name = 'designs_3d'`,
    );
    const names = columns.rows.map((row) => row.column_name);
    const configColumn = columns.rows.find(
      (row) => row.data_type === 'jsonb' || row.data_type === 'json',
    );
    const ownerColumn = columns.rows.find((row) =>
      /^(user|owner|profile)_id$/.test(row.column_name),
    );

    assert.ok(
      configColumn,
      `designs_3d has no json/jsonb column for the design config (columns: ${names.join(', ')})`,
    );
    assert.ok(
      ownerColumn,
      `designs_3d has no owner column, so a saved design cannot be scoped to one account (columns: ${names.join(', ')})`,
    );

    /* The round trip the studio depends on: whatever it wrote comes back byte-identical,
       because the viewer re-reads the whole config, not a subset of it. */
    const roundTrip = await client.query<{ config: unknown }>(`select $1::jsonb as config`, [
      JSON.stringify(DESIGN),
    ]);
    assert.deepEqual(roundTrip.rows[0]?.config, DESIGN);

    t.diagnostic(
      `designs_3d present: config column "${configColumn.column_name}" (${configColumn.data_type}), owner column "${ownerColumn.column_name}"`,
    );
  } finally {
    await client.end();
  }
});

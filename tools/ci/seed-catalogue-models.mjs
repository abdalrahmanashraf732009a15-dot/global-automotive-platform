/* Seeds the models the committed catalogue snapshot names, and nothing else.
 *
 * Why this exists: the importer refuses a model the catalogue does not hold (#288 - a
 * lookup answers or refuses, it never creates). The snapshot import in the web-build job
 * therefore needs the models it will look up to exist already, and they have to come from
 * somewhere explicit rather than from the importer creating them on the way past.
 *
 * What it is not: not a source of catalogue data, not read by the application, not run
 * anywhere but an isolated CI database. It writes manufacturer, brand and model rows with
 * the name the snapshot prints and no specification, price, image or verification state.
 *
 * Isolation is checked on the connection before the first write: a server address that is
 * not loopback is refused, so this cannot be pointed at a deployed database.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... node tools/ci/seed-catalogue-models.mjs [fixture]
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const FIXTURE = fileURLToPath(
  new URL('../../data/fixtures/catalogue-models.json', import.meta.url),
);

/**
 * The address the connection actually reached must be loopback, or this refuses to write.
 * Exported so the rule itself has a test, and called before the first statement that
 * writes anything.
 */
export function assertLoopback(addr) {
  if (addr !== null && !['127.0.0.1', '::1'].includes(addr)) {
    throw new Error(
      `seed-catalogue-models: the connection reports server ${addr}, which is not loopback: refusing to write`,
    );
  }
}

/** The same slug rule the importer uses, so a seeded model is the row the lookup finds. */
function slug(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('seed-catalogue-models: DATABASE_URL is required');
    process.exit(1);
  }
  const fixture = JSON.parse(readFileSync(process.argv[2] ?? FIXTURE, 'utf8'));
  const rows = fixture.rows;
  if (!Array.isArray(rows) || rows.length === 0) {
    console.error('seed-catalogue-models: the fixture carries no rows');
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const { rows: where } = await client.query(
      'SELECT current_database() AS db, host(inet_server_addr()) AS addr',
    );
    const addr = where[0]?.addr ?? null;
    assertLoopback(addr);
    process.stdout.write(
      `seed-catalogue-models: target ${where[0].db} on ${addr ?? 'unix socket'} (loopback only)\n`,
    );

    await client.query('BEGIN');
    let models = 0;
    for (const row of rows) {
      const brandSlug = slug(row.brand);
      const modelSlug = slug(row.model);
      await client.query(
        `INSERT INTO manufacturers (name, slug) VALUES ($1::text, $2::text)
         ON CONFLICT (slug) DO NOTHING`,
        [row.brand, brandSlug],
      );
      await client.query(
        `INSERT INTO brands (manufacturer_id, name, slug)
         SELECT id, $1::text, $2::text FROM manufacturers WHERE slug = $2::text
         ON CONFLICT (slug) DO NOTHING`,
        [row.brand, brandSlug],
      );
      const inserted = await client.query(
        `INSERT INTO vehicle_models (brand_id, name, slug)
         SELECT id, $1::text, $2::text FROM brands WHERE slug = $3::text
         ON CONFLICT DO NOTHING RETURNING id`,
        [row.model, modelSlug, brandSlug],
      );
      if (inserted.rows[0]) models += 1;
    }
    await client.query('COMMIT');

    const { rows: counts } = await client.query(
      'SELECT (SELECT count(*) FROM brands)::int AS brands, (SELECT count(*) FROM vehicle_models)::int AS models',
    );
    process.stdout.write(
      `seed-catalogue-models: ${rows.length} fixture rows, ${models} model(s) created; database now holds ${counts[0].brands} brand(s) and ${counts[0].models} model(s)\n`,
    );
  } finally {
    await client.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error('seed-catalogue-models FAILED', error?.message ?? error);
    process.exit(1);
  });
}

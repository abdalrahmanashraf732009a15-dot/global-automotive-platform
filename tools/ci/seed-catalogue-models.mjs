/* Seeds the model keys the committed catalogue snapshot names, and nothing else.
 *
 * Why this exists: the importer answers or refuses a model lookup and never creates a
 * model (#288). The snapshot import in the web-build job therefore needs the models it
 * looks up to exist already, and they have to come from somewhere explicit rather than
 * from the importer creating them on the way past.
 *
 * What it writes: manufacturers, brands and vehicle_models — the keys only, with the name
 * the snapshot prints. No specification, price, image, generation, market or verification
 * state. Nothing in the application reads this fixture.
 *
 * Where it may write: one place, fixed here rather than declared by the caller - the
 * web-build job (checked against the runner's own GITHUB_ACTIONS and GITHUB_JOB), the
 * database gap_dev, the role gap, over loopback. The caller supplies DATABASE_URL and
 * nothing else: this refuses to write when the run is not that job, when the connection
 * is on a different database or role, or when the server address is not loopback. The
 * check runs before BEGIN and before any write: fail closed, never "close enough". The
 * fixture file is fixed too; a path argument is refused.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... node tools/ci/seed-catalogue-models.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const FIXTURE = fileURLToPath(
  new URL('../../data/fixtures/catalogue-models.json', import.meta.url),
);

const LOOPBACK = ['127.0.0.1', '::1'];

/**
 * The one place this fixture may write to, and the one job it may run in. Fixed here, not
 * taken from the caller: a caller can set DATABASE_URL, and that is the only thing it
 * controls. The job name is read from GITHUB_JOB, which the runner sets, not from an
 * environment variable the workflow step could also set.
 */
export const EXPECTED_FIXTURE = Object.freeze({
  job: 'web-build',
  database: 'gap_dev',
  role: 'gap',
});

/**
 * Why this connection may not be written to, or null when it may.
 *
 * Every refusal names the reason. A missing declaration is a refusal, not a default: an
 * unset target means the caller did not say where this is allowed to write.
 */
export function fixtureIdentityRefusal(observed, expected = EXPECTED_FIXTURE) {
  if (observed.actions !== 'true') {
    return 'this is not a GitHub Actions run, so the web-build job cannot be confirmed';
  }
  if (observed.job !== expected.job) {
    return `this fixture only runs in the ${expected.job} job, and the runner reports job "${observed.job ?? ''}"`;
  }
  if (observed.address !== null && !LOOPBACK.includes(observed.address)) {
    return `the connection reports server ${observed.address}, which is not loopback`;
  }
  if (observed.database !== expected.database) {
    return `the connection is on database "${observed.database}", not the fixture database "${expected.database}"`;
  }
  if (observed.role !== expected.role) {
    return `the connection runs as role "${observed.role}", not the fixture role "${expected.role}"`;
  }
  return null;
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
  /* No alternative fixture path: the file is fixed, so a run cannot be pointed at a
     different set of rows. */
  if (process.argv[2] !== undefined) {
    console.error(
      'seed-catalogue-models: this seeder reads data/fixtures/catalogue-models.json and takes no path',
    );
    process.exit(1);
  }
  const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  const rows = fixture.rows;
  if (!Array.isArray(rows) || rows.length === 0) {
    console.error('seed-catalogue-models: the fixture carries no rows');
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const { rows: where } = await client.query(
      'SELECT current_database() AS database, current_user AS role, host(inet_server_addr()) AS address',
    );
    const observed = {
      ...(where[0] ?? {}),
      job: process.env.GITHUB_JOB ?? '',
      actions: process.env.GITHUB_ACTIONS ?? '',
    };
    const refusal = fixtureIdentityRefusal(observed);
    if (refusal !== null) {
      throw new Error(`${refusal}: refusing to write`);
    }
    process.stdout.write(
      `seed-catalogue-models: target ${observed.database} as ${observed.role} on ${observed.address ?? 'unix socket'}, job ${observed.job}\n`,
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

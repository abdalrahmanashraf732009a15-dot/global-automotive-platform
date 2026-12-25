/**
 * The model lookup is brand-scoped, and a miss or an ambiguity is a refusal.
 *
 * This runs the real ingestion entry point (`upsertModel`, `isApprovedMake`) against a
 * real PostgreSQL: the repository's own migrations are applied to a throwaway database
 * on the server DATABASE_URL points at, so the unique keys that decide the answer are
 * the ones the catalogue actually carries — 0046 made (brand_id, slug) unique and
 * `uq_model_name` already made (brand_id, name) unique. No production data, no
 * production ingest, no shared database.
 *
 * The connection is checked before anything runs: a non-loopback host is refused, so
 * this file cannot be pointed at a deployed database by accident.
 *
 * Locally with no DATABASE_URL the file skips and says so. In CI a missing DATABASE_URL,
 * a non-loopback host, or any skip is a failure: the gate is worth nothing if the run it
 * gates did not happen.
 *
 * Run: pnpm --filter @gap/db test:model-lookup
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { migrate } from '../src/migrate.js';
import { createScratchDb } from '../src/scratch-db.js';
import {
  describeLookupRefusal,
  MAKE_MISMATCH,
  normalizeModelName,
  resolveModelLookup,
} from '../../../scripts/ingestion/model-lookup.js';
import {
  isApprovedMake,
  upsertModel,
  type TargetBrand,
} from '../../../scripts/ingestion/ingest-nhtsa.js';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '']);
const databaseUrl = process.env.DATABASE_URL;

function refuseUnlessIsolated(url: string): void {
  const host = new URL(url).hostname;
  if (!LOOPBACK.has(host)) {
    throw new Error(
      `model-brand-lookup: refusing to run against host "${host}": this test only runs on a loopback test database`,
    );
  }
}

if (!databaseUrl) {
  if (process.env.CI) {
    throw new Error(
      'model-brand-lookup: CI ran without DATABASE_URL, so the behavioural test did not execute',
    );
  }
  test('model-brand-lookup', { skip: 'no DATABASE_URL: behavioural database test not run' });
} else {
  refuseUnlessIsolated(databaseUrl);

  /** One migrated scratch database per test file, dropped when the file ends. */
  let scratch: Awaited<ReturnType<typeof createScratchDb>>;
  let db: pg.Client;

  test.before(async () => {
    scratch = await createScratchDb('model_lookup_test');
    await migrate(scratch.url, 'up');
    db = new pg.Client({ connectionString: scratch.url });
    await db.connect();
    process.stdout.write(
      `model-brand-lookup: migrated scratch database ${scratch.name} on ${new URL(scratch.url).hostname}\n`,
    );
  });

  test.after(async () => {
    await db?.end();
    await scratch?.drop();
  });

  /** Two real brands that both sell a Duster, and the rows that make the case. */
  async function seedBrands(): Promise<{ renault: string; dacia: string }> {
    await db.query('TRUNCATE vehicle_models, brands, manufacturers RESTART IDENTITY CASCADE');
    await db.query(`
      INSERT INTO manufacturers (name, slug)
        VALUES ('Renault Group', 'renault-group'), ('Stellantis', 'stellantis');
      INSERT INTO brands (manufacturer_id, name, slug)
        SELECT id, 'Renault', 'renault' FROM manufacturers WHERE slug = 'renault-group';
      INSERT INTO brands (manufacturer_id, name, slug)
        SELECT id, 'Dacia', 'dacia' FROM manufacturers WHERE slug = 'stellantis';
    `);
    const { rows } = await db.query<{ id: string; name: string }>('SELECT id, name FROM brands');
    const byName = new Map(rows.map((row) => [row.name, row.id]));
    return { renault: byName.get('Renault') as string, dacia: byName.get('Dacia') as string };
  }

  test('the same slug under two brands returns each brand its own row', async () => {
    const { renault, dacia } = await seedBrands();
    await db.query(`
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Duster', 'duster' FROM brands WHERE name = 'Renault';
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Duster', 'duster' FROM brands WHERE name = 'Dacia';
    `);
    const { rows } = await db.query<{ id: string; brand_id: string }>(
      "SELECT id, brand_id FROM vehicle_models WHERE slug = 'duster'",
    );
    assert.equal(rows.length, 2, 'the fixture holds one Duster under each brand');

    const [daciaId, daciaCreated] = await upsertModel(db as never, dacia, 'Duster', 'duster');
    const [renaultId, renaultCreated] = await upsertModel(db as never, renault, 'Duster', 'duster');

    assert.equal(daciaCreated, false);
    assert.equal(renaultCreated, false);
    assert.equal(daciaId, rows.find((row) => row.brand_id === dacia)?.id);
    assert.equal(renaultId, rows.find((row) => row.brand_id === renault)?.id);
    assert.notEqual(daciaId, renaultId, 'each brand got its own row, not the other brand’s');
  });

  test('a miss is refused, and no row is created or linked', async () => {
    const { renault } = await seedBrands();
    await db.query(`
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Clio', 'clio' FROM brands WHERE name = 'Renault';
    `);
    const before = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM vehicle_models');

    await assert.rejects(
      () => upsertModel(db as never, renault, 'Sandero', 'clio'),
      /no row named "sandero" under brand .*: refused, nothing created/,
    );

    const after = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM vehicle_models');
    assert.equal(after.rows[0].n, before.rows[0].n, 'a refused row creates nothing');
  });

  test('an ambiguous name is refused with its candidates and links nothing', async () => {
    const { renault } = await seedBrands();
    await db.query(`
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Duster', 'duster' FROM brands WHERE name = 'Renault';
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Duster.', 'duster-2' FROM brands WHERE name = 'Renault';
    `);
    const before = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM vehicle_models');

    await assert.rejects(
      () => upsertModel(db as never, renault, 'Duster', 'duster-3'),
      (error: Error) => {
        assert.match(error.message, /is ambiguous under brand/);
        assert.match(error.message, /refused, nothing linked/);
        return true;
      },
    );
    const after = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM vehicle_models');
    assert.equal(after.rows[0].n, before.rows[0].n, 'an ambiguous row links nothing and creates nothing');
  });

  test('an alias matches inside the brand, and a name outside it does not', () => {
    const rows = [{ id: 'row-1', name: 'Duster', aliases: ['Duster Oroch'] }];
    assert.deepEqual(resolveModelLookup('brand-1', 'duster-oroch', [], rows), {
      kind: 'found',
      modelId: 'row-1',
    });
    assert.equal(resolveModelLookup('brand-1', 'Duster Oroch', [], rows).kind, 'found');
    assert.equal(resolveModelLookup('brand-1', 'Logan', [], rows).kind, 'miss');
  });

  test('case, spacing, hyphens and NFKC do not decide a lookup', () => {
    assert.equal(normalizeModelName('  MERCEDES-BENZ  '), 'mercedes benz');
    assert.equal(normalizeModelName('C_Class'), 'c class');
    assert.equal(normalizeModelName('Ｃ－Ｃｌａｓｓ'), 'c class', 'NFKC folds the full-width form');
    const rows = [{ id: 'row-1', name: 'C-Class' }];
    assert.deepEqual(resolveModelLookup('brand-1', 'c class', [], rows), {
      kind: 'found',
      modelId: 'row-1',
    });
  });

  test('a make the brand does not own is a make_mismatch, before the lookup', () => {
    const renault: TargetBrand = { name: 'Renault', slug: 'renault', vpicMake: 'RENAULT' };
    const mercedes: TargetBrand = {
      name: 'Mercedes-Benz',
      slug: 'mercedes-benz',
      vpicMake: 'MERCEDES-BENZ',
      aliases: ['MERCEDES BENZ'],
    };
    assert.equal(isApprovedMake('RENAULT', renault), true);
    assert.equal(isApprovedMake('DACIA', renault), false);
    assert.equal(isApprovedMake('MERCEDES BENZ', mercedes), true);
    assert.equal(MAKE_MISMATCH, 'make_mismatch');
  });

  test('the refusal sentence names what was refused', () => {
    assert.match(
      describeLookupRefusal({ kind: 'miss', brandId: 'b1', normalizedName: 'duster' }),
      /no row named "duster" under brand b1/,
    );
    assert.match(
      describeLookupRefusal({
        kind: 'ambiguous',
        brandId: 'b1',
        normalizedName: 'duster',
        candidateIds: ['a', 'b'],
      }),
      /ambiguous under brand b1 \(a, b\)/,
    );
  });
}

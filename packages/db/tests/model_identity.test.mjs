import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { frozenCounters, seedBrandsModels } from './import-fixture.mjs';

/**
 * REVIEW-ONLY, SYNTHETIC-LOCAL-ONLY test for model identity (import fix §6).
 *
 * The bug: `vehicle_models.slug` was unique across the whole catalogue, and the
 * importer looked a model up by slug alone. Renault and Dacia both sell a Duster, so
 * the Dacia record was given the Renault model row and the car was filed under the
 * wrong brand. Nothing failed, and nothing said so.
 *
 * What this file proves, and what it does not:
 *   - proves: on a clean local database migrated to 0046, two brands can hold the same
 *     model slug as two rows, one brand cannot hold it twice, and the importer files
 *     each brand's car under its own model;
 *   - does NOT prove anything about production, and it does not touch the four rows the
 *     live catalogue already mis-filed under Renault and Seat — those need a decision
 *     about which brand each car belongs to, which the database cannot make.
 *
 * Isolation: refuses to run unless the target is a throwaway local database named
 * `gap_test_*` with VISION_TEST_DB=synthetic-local-only, and it truncates the tables the
 * importer writes before and after.
 *
 *   VISION_TEST_DB=synthetic-local-only \
 *   DATABASE_URL=postgresql://…@127.0.0.1:54329/gap_test_model \
 *     node --test packages/db/tests/model_identity.test.mjs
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
    'REFUSED: this is a review-only test that truncates and writes rows.\n' +
      'It runs only against a throwaway local database named gap_test_* with VISION_TEST_DB=synthetic-local-only.\n' +
      `got: host=${parsed.hostname} database=${parsed.pathname.slice(1)} VISION_TEST_DB=${process.env.VISION_TEST_DB ?? '<unset>'}`,
  );
  process.exit(2);
}

const IMPORTER = 'packages/db/scripts/import-cars-pass.mjs';
const IMPORTER_TABLES = [
  'vehicle_configurations',
  'engine_configurations',
  'trims',
  'production_years',
  'generations',
  'vehicle_models',
  'brands',
  'manufacturers',
  'markets',
  'engines',
  'transmissions',
  'drivetrains',
  'data_sources',
  'media_assets',
  'asset_licenses',
];

const connect = async () => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
};

async function reset(client) {
  await client.query(`TRUNCATE ${IMPORTER_TABLES.join(', ')} RESTART IDENTITY CASCADE`);
}

function record(id, make, model, overrides = {}) {
  return {
    id,
    make,
    model,
    trim: '1.4 TSI 150',
    year: 2024,
    body: 'SUV',
    market: 'DE',
    engine: {
      name: '1.4 TSI',
      displacement_cc: 1395,
      displacement_l: 1.4,
      cylinders: 4,
      layout: 'I4',
      fuel_type: 'Petrol',
      hybrid: null,
    },
    power_hp: 150,
    power_note: '110 kW (150 PS)',
    torque_nm: 250,
    torque_note: '250 Nm',
    transmission: '7-speed DSG',
    drivetrain: 'Front wheel drive',
    acceleration_0_100_s: 8.4,
    top_speed_kmh: 220,
    weight_kg: 1300,
    weight_type: 'Unladen weight without driver',
    seats: 5,
    doors: 4,
    fuel_type: 'Petrol',
    price: 30000,
    dimensions_mm: { length: 4500 },
    image: null,
    sources: { 'engine.displacement_cc': 'https://example.com/spec.pdf' },
    catalogue_eligible: true,
    ...overrides,
  };
}

function runImport(records) {
  const dir = mkdtempSync(join(tmpdir(), 'model-fixture-'));
  const file = join(dir, 'cars.json');
  writeFileSync(file, JSON.stringify({ ...frozenCounters(records), cars: records }, null, 1));
  const result = spawnSync(process.execPath, [IMPORTER, file], {
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: url },
  });
  return { status: result.status, stderr: result.stderr };
}

test('one model slug may exist under two brands, and only once under each', async () => {
  const client = await connect();
  try {
    const rule = await client.query(
      `SELECT conname FROM pg_constraint
        WHERE conrelid = 'vehicle_models'::regclass AND contype = 'u'
        ORDER BY conname`,
    );
    const names = rule.rows.map((r) => r.conname);
    assert.ok(
      names.includes('uq_model_slug_per_brand'),
      `expected the per-brand rule, got ${names.join(', ')}`,
    );
    assert.ok(!names.includes('vehicle_models_slug_key'), 'the global unique slug must be gone');

    await reset(client);
    const mf = await client.query(
      `INSERT INTO manufacturers (name, slug) VALUES ('TestMaker','testmaker') RETURNING id`,
    );
    const renault = await client.query(
      `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1,'Renault','renault-test') RETURNING id`,
      [mf.rows[0].id],
    );
    const dacia = await client.query(
      `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1,'Dacia','dacia-test') RETURNING id`,
      [mf.rows[0].id],
    );
    const a = await client.query(
      `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1,'Duster','duster') RETURNING id`,
      [renault.rows[0].id],
    );
    const b = await client.query(
      `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1,'Duster','duster') RETURNING id`,
      [dacia.rows[0].id],
    );
    assert.notEqual(a.rows[0].id, b.rows[0].id, 'two brands, two rows');

    await assert.rejects(
      () =>
        client.query(
          `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1,'Duster','duster')`,
          [renault.rows[0].id],
        ),
      (error) => error.code === '23505',
      'the same brand may not hold the same slug twice',
    );
  } finally {
    await reset(client);
    await client.end();
  }
});

test('the importer files each brand under its own model row', async () => {
  const client = await connect();
  try {
    await reset(client);
    const records = [
      record('test-renault-duster', 'Renault', 'Duster'),
      record('test-dacia-duster', 'Dacia', 'Duster'),
    ];
    /* The importer is lookup-only for models: each brand's Duster row must
       exist before the import, or the record is refused, never created. */
    await seedBrandsModels(client, records);
    const run = runImport(records);
    assert.equal(run.status, 0, run.stderr);

    /* 0053: production_years carries model_id directly and generation_id is
       nullable — a record with no stated generation imports with no
       generation row, so the model is read through py.model_id. */
    const rows = await client.query(
      `SELECT b.name AS brand, vm.name AS model, vm.slug, count(*)::int AS configs
         FROM vehicle_configurations vc
         JOIN trims t ON t.id = vc.trim_id
         JOIN production_years py ON py.id = t.production_year_id
         JOIN vehicle_models vm ON vm.id = py.model_id
         JOIN brands b ON b.id = vm.brand_id
        GROUP BY 1, 2, 3 ORDER BY 1`,
    );
    assert.deepEqual(rows.rows, [
      { brand: 'Dacia', model: 'Duster', slug: 'duster', configs: 1 },
      { brand: 'Renault', model: 'Duster', slug: 'duster', configs: 1 },
    ]);

    const models = await client.query(
      `SELECT count(*)::int AS n FROM vehicle_models WHERE slug = 'duster'`,
    );
    assert.equal(models.rows[0].n, 2, 'two model rows, one per brand');
  } finally {
    await reset(client);
    await client.end();
  }
});

test('a second run reuses each brand’s own model row', async () => {
  const client = await connect();
  try {
    await reset(client);
    const records = [
      record('test-renault-duster', 'Renault', 'Duster'),
      record('test-dacia-duster', 'Dacia', 'Duster'),
    ];
    await seedBrandsModels(client, records);
    assert.equal(runImport(records).status, 0);
    const after1 = await client.query(`SELECT count(*)::int AS n FROM vehicle_models`);
    assert.equal(runImport(records).status, 0);
    const after2 = await client.query(`SELECT count(*)::int AS n FROM vehicle_models`);
    assert.equal(after2.rows[0].n, after1.rows[0].n, 'a re-run must not add a model row');
  } finally {
    await reset(client);
    await client.end();
  }
});

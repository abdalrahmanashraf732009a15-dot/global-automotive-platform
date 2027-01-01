import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { frozenCounters, seedBrandsModels } from './import-fixture.mjs';

/**
 * REVIEW-ONLY, SYNTHETIC-LOCAL-ONLY test for import atomicity and record identity
 * (import fix §7).
 *
 * The bug: the importer wrapped each image staging step in its own BEGIN/COMMIT on the
 * same client as the catalogue writes, and it caught a refused record, recorded it, and
 * carried on. A run could therefore commit part of a catalogue and no column said which
 * snapshot record a row came from, so a re-run could only recognise its own work by
 * re-deriving the whole structure.
 *
 * What this file proves, and what it does not:
 *   - proves: on a clean local database migrated to 0045, a run whose last record is
 *     refused leaves every table exactly as it was before the run (compared table by
 *     table against the pre-run baseline, not just foreign keys), exits 1, and reports
 *     which record stopped it; a healthy run writes rows carrying
 *     (source_system, source_record_id) and a second identical run changes nothing;
 *   - does NOT prove: anything about production, about a database that already holds
 *     duplicates, or about rows imported before 0045 beyond the adoption path this test
 *     exercises indirectly. It is a local, synthetic check.
 *
 * Isolation: it refuses to run unless the target is a throwaway local database named
 * `gap_test_*` and VISION_TEST_DB=synthetic-local-only. It TRUNCATEs the tables the
 * importer writes before and after, which is why it must never point at real data.
 *
 *   VISION_TEST_DB=synthetic-local-only \
 *   DATABASE_URL=postgresql://…@127.0.0.1:54329/gap_test_import \
 *     node --test packages/db/tests/import_atomicity.test.mjs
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
const REPORT = '/tmp/import-report.json';
/* Every table the importer inserts into, children included through CASCADE. */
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

/** Count and content hash for every base table, so a rollback can be checked whole. */
async function fingerprint(client) {
  const { rows: tables } = await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name`,
  );
  const out = {};
  for (const { table_name: name } of tables) {
    const { rows } = await client.query(
      `SELECT count(*)::int AS n,
              md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) AS h
         FROM "${name}" t`,
    );
    out[name] = `${rows[0].n}:${rows[0].h}`;
  }
  return out;
}

function diff(a, b) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => a[k] !== b[k]).map((k) => `${k}: ${a[k]} → ${b[k]}`);
}

/* Every make/model this file imports. The importer refuses a record whose
   model has no row under its brand, so reset plants them after truncating —
   including the lock test's 1500 slow models, seeded in one batch. */
const SEED_RECORDS = [
  { make: 'Testmake One', model: 'Testmodel One' },
  { make: 'Testmake One', model: 'Testmodel Two' },
  { make: 'Testmake Two', model: 'Testmodel Three' },
  { make: 'Testmake Dup', model: 'Testmodel Dup' },
  { make: 'Testmake Comp', model: 'Testmodel Comp' },
  { make: 'Testmake Same', model: 'Testmodel One' },
  { make: 'Testmake Same', model: 'Testmodel Two' },
  { make: 'Testmake Lock', model: 'Testmodel Lock' },
  { make: 'Testmake Lock', model: 'Testmodel Lock Two' },
  { make: 'Testmake Rerun', model: 'Testmodel One' },
  { make: 'Testmake Rerun', model: 'Testmodel Two' },
  ...Array.from({ length: 1500 }, (_, i) => ({
    make: 'Testmake Slow',
    model: `Testmodel ${i}`,
  })),
];

async function reset(client) {
  await client.query(`TRUNCATE ${IMPORTER_TABLES.join(', ')} RESTART IDENTITY CASCADE`);
  await seedBrandsModels(client, SEED_RECORDS);
}

/** A record shaped like the real snapshot, with a synthetic id, make and model. */
function record(id, make, model, overrides = {}) {
  return {
    id,
    make,
    model,
    trim: '1.4 TSI 150',
    year: 2024,
    body: 'Sedan',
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

function runImport(file) {
  const result = spawnSync(process.execPath, [IMPORTER, file], {
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: url },
  });
  let report = null;
  try {
    report = JSON.parse(readFileSync(REPORT, 'utf8'));
  } catch {
    /* the run may have died before writing one; the assertions below say so */
  }
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, report };
}

function fixture(records) {
  const dir = mkdtempSync(join(tmpdir(), 'import-fixture-'));
  const file = join(dir, 'cars.json');
  writeFileSync(file, JSON.stringify({ ...frozenCounters(records), cars: records }, null, 1));
  return file;
}

test('a run refused at the last record leaves every table exactly as it was', async () => {
  const client = await connect();
  try {
    const columns = await client.query(
      `SELECT 1 FROM information_schema.columns
        WHERE table_name = 'vehicle_configurations' AND column_name = 'source_record_id'`,
    );
    assert.equal(columns.rowCount, 1, 'the database must be migrated to 0045 first');

    await reset(client);
    const before = await fingerprint(client);

    const file = fixture([
      record('test-good-1', 'Testmake One', 'Testmodel One'),
      record('test-good-2', 'Testmake One', 'Testmodel Two'),
      /* A year the smallint column refuses, placed last so earlier records are written
         before the failure: the run has real work to undo. */
      record('test-bad-1', 'Testmake Two', 'Testmodel Three', { year: 'not-a-year' }),
    ]);
    const run = runImport(file);

    assert.equal(run.status, 1, 'a rolled-back import must exit non-zero');
    assert.ok(run.report, 'the run must still write its report');
    assert.equal(run.report.rolled_back, true);
    assert.equal(run.report.rolled_back_at?.id, 'test-bad-1');
    assert.equal(
      run.report.database.configs,
      0,
      'the report reads the database after the rollback',
    );

    const after = await fingerprint(client);
    const changed = diff(before, after);
    assert.deepEqual(changed, [], `the rollback left changes behind: ${changed.join('; ')}`);
  } finally {
    await reset(client);
    await client.end();
  }
});

test('a healthy run writes rows with a source identity, and a second run changes nothing', async () => {
  const client = await connect();
  try {
    await reset(client);
    const empty = await fingerprint(client);

    const file = fixture([
      record('test-good-1', 'Testmake One', 'Testmodel One'),
      record('test-good-2', 'Testmake One', 'Testmodel Two'),
    ]);
    const first = runImport(file);
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.report.rolled_back, false);
    assert.equal(first.report.database.configs, 2);

    const written = await client.query(
      `SELECT source_system, source_record_id FROM vehicle_configurations ORDER BY source_record_id`,
    );
    assert.deepEqual(
      written.rows.map((r) => `${r.source_system}:${r.source_record_id}`),
      ['cars-pass:test-good-1', 'cars-pass:test-good-2'],
    );

    const afterFirst = await fingerprint(client);
    assert.notDeepEqual(afterFirst, empty, 'a healthy run must change the database');

    const second = runImport(file);
    assert.equal(second.status, 0, second.stderr);
    assert.equal(second.report.database.configs, 2, 'a re-run must not add configurations');
    assert.deepEqual(second.report.duplicate_structure, []);

    const afterSecond = await fingerprint(client);
    const changed = diff(afterFirst, afterSecond);
    assert.deepEqual(changed, [], `a re-run changed rows: ${changed.join('; ')}`);
  } finally {
    await reset(client);
    await client.end();
  }
});

test('two records with one structure: the first keeps the row, the second is reported', async () => {
  const client = await connect();
  try {
    await reset(client);
    const file = fixture([
      record('test-dup-1', 'Testmake Dup', 'Testmodel Dup'),
      record('test-dup-2', 'Testmake Dup', 'Testmodel Dup'),
    ]);
    const run = runImport(file);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.report.database.configs, 1);
    assert.equal(run.report.duplicate_structure.length, 1);
    assert.equal(run.report.duplicate_structure[0].record, 'test-dup-2');
    assert.equal(run.report.duplicate_structure[0].owned_by, 'cars-pass:test-dup-1');
  } finally {
    await reset(client);
    await client.end();
  }
});

test('two competing records over one pre-0045 row: one adopts, the other is reported', async () => {
  /* The backfill cannot be done from the database: the record id lives in the snapshot, not
     in any column. So an old row is adopted by the record whose structure matches it — once.
     This is the case that matters: two records whose structure is identical, both competing
     for one row that carries no identity. The first adopts it; the second is reported as
     duplicate_structure and gets no row of its own. */
  const client = await connect();
  try {
    await reset(client);
    const records = [
      record('test-comp-a', 'Testmake Comp', 'Testmodel Comp'),
      record('test-comp-b', 'Testmake Comp', 'Testmodel Comp'),
    ];
    const file = fixture(records);

    /* First run: A inserts the row, B is reported. Then the identity is cleared, which is
       what a row imported before 0045 looks like. */
    const first = runImport(file);
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.report.database.configs, 1);
    assert.equal(first.report.duplicate_structure.length, 1);
    assert.equal(first.report.source_identity.identity_writes.total, 1, 'one row is written');
    assert.equal(first.report.source_identity.rows_matching_run_record_ids, 1);

    const rows = await client.query(`SELECT id FROM vehicle_configurations`);
    const rowId = rows.rows[0].id;
    await client.query(
      `UPDATE vehicle_configurations SET source_system = NULL, source_record_id = NULL WHERE id = $1`,
      [rowId],
    );

    /* Second run: the same two records, one identity-less row. Exactly one adopts. */
    const second = runImport(file);
    assert.equal(second.status, 0, second.stderr);
    assert.equal(second.report.database.configs, 1, 'no second row is created');
    assert.equal(
      second.report.source_identity.identity_writes.total,
      1,
      'the adoption is the one write',
    );
    assert.equal(second.report.source_identity.rows_matching_run_record_ids, 1);
    assert.equal(second.report.duplicate_structure.length, 1, 'the other is reported');
    assert.equal(second.report.duplicate_structure[0].record, 'test-comp-b');
    assert.equal(second.report.duplicate_structure[0].owned_by, 'cars-pass:test-comp-a');

    const after = await client.query(
      `SELECT id, source_system, source_record_id FROM vehicle_configurations`,
    );
    assert.equal(after.rowCount, 1, 'still one row');
    assert.equal(after.rows[0].id, rowId, 'the old row itself was adopted');
    assert.equal(after.rows[0].source_record_id, 'test-comp-a');
  } finally {
    await reset(client);
    await client.end();
  }
});

test('a rollback reports what this run committed, not what the database holds', async () => {
  /* The trap: a second run over record ids an earlier run already wrote. After the rollback
     the database still holds those rows, so a bare count over the run's record ids would be
     two while the run itself committed nothing. The report separates the two and does not
     measure the database count at all when the run rolled back. */
  const client = await connect();
  try {
    await reset(client);
    const good = fixture([
      record('test-same-1', 'Testmake Same', 'Testmodel One'),
      record('test-same-2', 'Testmake Same', 'Testmodel Two'),
    ]);
    assert.equal(runImport(good).status, 0);

    const committed = await client.query('SELECT count(*)::int AS n FROM vehicle_configurations');
    assert.equal(committed.rows[0].n, 2);

    /* Same two record ids, and one of them now fails at the end of the run. */
    const bad = fixture([
      record('test-same-1', 'Testmake Same', 'Testmodel One'),
      record('test-same-2', 'Testmake Same', 'Testmodel Two', { year: 'not-a-year' }),
    ]);
    const rolled = runImport(bad);
    assert.equal(rolled.status, 1);
    assert.equal(rolled.report.rolled_back, true);
    assert.equal(
      rolled.report.source_identity.identity_writes.total,
      0,
      'the run committed nothing',
    );
    assert.equal(
      rolled.report.source_identity.rows_matching_run_record_ids,
      null,
      'the database count is not claimed for a rolled-back run',
    );
    assert.match(rolled.report.source_identity.rows_matching_run_record_ids_note, /rolled back/);

    const after = await client.query('SELECT count(*)::int AS n FROM vehicle_configurations');
    assert.equal(after.rows[0].n, 2, "the earlier run's rows are untouched");
  } finally {
    await reset(client);
    await client.end();
  }
});

test('the import lock is released on the ordinary paths and when the process is killed', async () => {
  const client = await connect();
  const lockCount = async () => {
    const { rows } = await client.query(
      `SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND granted`,
    );
    return rows[0].n;
  };
  try {
    await reset(client);
    const file = fixture([record('test-lock-1', 'Testmake Lock', 'Testmodel Lock')]);
    assert.equal(runImport(file).status, 0);
    assert.equal(await lockCount(), 0, 'a committed run leaves no advisory lock');

    const bad = fixture([
      record('test-lock-1', 'Testmake Lock', 'Testmodel Lock'),
      record('test-lock-2', 'Testmake Lock', 'Testmodel Lock Two', { year: 'not-a-year' }),
    ]);
    assert.equal(runImport(bad).status, 1);
    assert.equal(await lockCount(), 0, 'a rolled-back run leaves no advisory lock');

    /* And a run that is killed mid-flight: the lock dies with the connection, which is the
       guarantee the process handlers lean on. */
    /* A long run, so the window is wide enough to sample: the real snapshot imports in well
       under a second on this machine, and 1500 records take seconds. 300 was not enough — the
       child finished before the first poll and the test failed while the code was right. */
    const many = fixture(
      Array.from({ length: 1500 }, (_, i) =>
        record(`test-slow-${i}`, 'Testmake Slow', `Testmodel ${i}`),
      ),
    );
    const { spawn } = await import('node:child_process');
    const child = spawn(process.execPath, [IMPORTER, many], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: url },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let childStderr = '';
    child.stderr.on('data', (chunk) => {
      childStderr += chunk;
    });
    /* Poll instead of sleeping a fixed time: the run is long, but how long it takes to take
       the lock is not fixed, and a fixed sleep makes this test flaky. The importer
       validates all 1500 records before it connects, so on a slow machine the lock can
       legitimately take well over ten seconds to appear; poll until it does or the child
       exits, and say which happened. */
    let during = 0;
    for (let i = 0; i < 1800 && during === 0 && child.exitCode === null; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
      during = await lockCount();
    }
    child.kill('SIGKILL');
    await new Promise((r) => {
      if (child.exitCode !== null) return r();
      child.once('exit', r);
      setTimeout(r, 5000);
    });
    const after = await lockCount();
    assert.ok(
      during >= 1,
      `the killed run held the lock (saw ${during}, child exit ${child.exitCode}: ${childStderr.slice(-400)})`,
    );
    assert.equal(after, 0, 'killing the process released the advisory lock');
  } finally {
    await reset(client);
    await client.end();
  }
});

test('a re-run that recognises every record writes nothing', async () => {
  /* The measure that was wrong: a second run over unchanged data recognises all its records
     and writes none of them. Recognised is not written. */
  const client = await connect();
  try {
    await reset(client);
    const file = fixture([
      record('test-rerun-1', 'Testmake Rerun', 'Testmodel One'),
      record('test-rerun-2', 'Testmake Rerun', 'Testmodel Two'),
    ]);
    const first = runImport(file);
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.report.source_identity.identity_writes.total, 2);

    const second = runImport(file);
    assert.equal(second.status, 0, second.stderr);
    assert.equal(second.report.source_identity.identity_writes.total, 0, 'nothing is written');
    assert.equal(
      second.report.source_identity.records_recognized_without_writing,
      2,
      'both recognised',
    );
    assert.equal(second.report.database.configs, 2);
  } finally {
    await reset(client);
    await client.end();
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { engineImportKey, legacyEngineCode } from '../scripts/lib/engine-identity.mjs';
import { frozenCounters, seedBrandsModels } from './import-fixture.mjs';

/**
 * REVIEW-ONLY, SYNTHETIC-LOCAL-ONLY test for engine identity and the re-import (0051).
 *
 * The bug: `engines.engine_code` was NOT NULL, so the importer fabricated a code out of the
 * record's make, model and engine name and wrote it as if a factory had published it. The only
 * unique index is (manufacturer_id, engine_code), and `manufacturer_id` is NULL on every row the
 * importer writes, so for those rows nothing enforced anything: the fabricated string was the
 * whole identity. Two records whose engines merely look alike were also never told apart by
 * anything but that string.
 *
 * What this file proves, and what it does not:
 *   - proves, on a clean local database migrated through 0051, that: the repository's snapshot
 *     imports with every stated engine, capacity, power and torque stored; a second run creates
 *     no engine and no configuration and hits no constraint; a row an earlier import wrote is
 *     adopted by its record instead of duplicated and loses its fabricated code; two engines that
 *     differ only in capacity stay two; a stated factory code is stored and an absent one is NULL;
 *     an empty code is refused; and two writers racing on one import key end with one row;
 *   - does NOT prove: that 0051 can be applied to a database that already holds rows it refuses
 *     (its pre-checks stop instead), that it cleans the fabricated codes it cannot recognise, or
 *     anything at all about production or about the 45-car set the reviewer is adding, which is
 *     not in this repository. It is a local, synthetic check.
 *
 * Isolation: it refuses to run unless the target is a throwaway local database whose name starts
 * with `gap_test_`, unless VISION_TEST_DB says so explicitly, and unless that database is empty —
 * it imports the real snapshot and does not delete it afterwards.
 *
 *   VISION_TEST_DB=synthetic-local-only \
 *   DATABASE_URL=postgresql://…@127.0.0.1:54329/gap_test_engine \
 *     node --test packages/db/tests/engine_identity_reimport.test.mjs
 *
 * The tests run in file order: 2 uses the catalogue 1 imported, and 3-5 add their own rows to the
 * same throwaway database. Create a fresh `gap_test_*` database for each run.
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

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const IMPORTER = join(ROOT, 'packages/db/scripts/import-cars-pass.mjs');
const SNAPSHOT = join(ROOT, 'apps/web/src/data/cars-pass.json');
const REPORT = '/tmp/import-report.json';

const connect = async () => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
};

/** Run the real importer against the target database, and return what it reported. */
function runImport(file) {
  let failed = null;
  try {
    execFileSync(process.execPath, [IMPORTER, file], {
      cwd: ROOT,
      env: { ...process.env, DATABASE_URL: url },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    failed = error;
  }
  const report = JSON.parse(readFileSync(REPORT, 'utf8'));
  return { failed, report };
}

const snapshot = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
const eligible = snapshot.cars.filter((c) => c.catalogue_eligible !== false);
const statesEngine = (r) => {
  const e = r.engine ?? {};
  return Boolean(
    e.name ||
    e.code ||
    e.layout ||
    e.cylinders ||
    e.displacement_cc ||
    r.fuel_type_canonical ||
    r.fuel_type ||
    e.fuel_type ||
    r.power_hp != null ||
    r.torque_nm != null,
  );
};
const withEngine = eligible.filter(statesEngine);

test('0051 is applied: the code may be NULL, the import key is unique and a blank code is refused', async () => {
  const client = await connect();
  try {
    const { rows } = await client.query(
      `SELECT is_nullable FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'engines' AND column_name = 'engine_code'`,
    );
    assert.equal(rows[0]?.is_nullable, 'YES', 'engines.engine_code must be nullable (0051)');

    const key = await client.query(
      `SELECT indexdef FROM pg_indexes
        WHERE schemaname = 'public' AND tablename = 'engines' AND indexname = 'uq_engine_import_key'`,
    );
    assert.match(
      key.rows[0]?.indexdef ?? '',
      /^CREATE UNIQUE INDEX .* ON public\.engines USING btree \(import_key\)$/,
      'uq_engine_import_key must exist and be unique',
    );

    const check = await client.query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conname = 'ck_engines_engine_code_not_blank'`,
    );
    assert.match(check.rows[0]?.def ?? '', /btrim/, 'the blank-code rule must be in place');

    for (const blank of ['', '   ']) {
      await assert.rejects(
        () => client.query('INSERT INTO engines (engine_code) VALUES ($1)', [blank]),
        (error) => error.code === '23514',
        `an engine_code of ${JSON.stringify(blank)} must be refused by the check constraint`,
      );
    }
  } finally {
    await client.end();
  }
});

test('the snapshot imports with every stated engine figure, and a second run changes nothing', async () => {
  const client = await connect();
  try {
    const existing = await client.query(
      'SELECT (SELECT count(*) FROM vehicle_configurations)::int AS configs, (SELECT count(*) FROM engines)::int AS engines',
    );
    assert.deepEqual(
      existing.rows[0],
      { configs: 0, engines: 0 },
      'this test imports the whole snapshot and leaves it; point it at a fresh gap_test_* database',
    );
    /* The importer refuses a record whose model has no row under its brand,
       so the snapshot's brands/models are planted first, as the catalogue
       seed plants them for the real import. */
    await seedBrandsModels(client, eligible);
  } finally {
    await client.end();
  }

  const first = runImport(SNAPSHOT);
  assert.equal(
    first.failed,
    null,
    `first import failed: ${first.report?.rolled_back_at?.reason ?? ''}`,
  );
  assert.equal(first.report.imported, eligible.length, 'every eligible record must land');
  assert.equal(first.report.refused.length, 0, 'no record may be refused');
  assert.equal(first.report.rolled_back, false);
  assert.equal(first.report.configurations_created, eligible.length);

  const afterFirst = await counts();
  console.log(
    `first import: ${first.report.imported} records, ${afterFirst.configs} configurations, ` +
      `${afterFirst.engines} engines, ${afterFirst.engineConfigs} engine configurations`,
  );

  /* One engine per distinct import identity, never one per record and never one per shape. */
  const keys = new Set(withEngine.map((r) => engineImportKey(r, 'cars-pass')));
  assert.equal(
    afterFirst.engines,
    keys.size,
    'one engine per distinct import key, no more and no less',
  );
  assert.equal(
    afterFirst.enginesWithKey,
    afterFirst.engines,
    'every imported engine carries its key',
  );
  assert.equal(
    afterFirst.enginesWithoutCode,
    afterFirst.engines,
    'the snapshot states no factory code',
  );
  assert.equal(afterFirst.blankCodes, 0);
  assert.equal(afterFirst.duplicateKeys, 0);

  /* Every figure the record states is stored against the record's own configuration. */
  const client2 = await connect();
  try {
    const { rows } = await client2.query(
      `SELECT vc.source_record_id AS record,
              e.displacement_cc, e.engine_code, e.import_key,
              ec.power_hp, ec.torque_nm
         FROM vehicle_configurations vc
         LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
         LEFT JOIN engines e ON e.id = ec.engine_id
        WHERE vc.source_system = 'cars-pass' AND vc.source_record_id = ANY($1::text[])`,
      [withEngine.map((r) => r.id)],
    );
    const byRecord = new Map(rows.map((row) => [row.record, row]));
    assert.equal(byRecord.size, withEngine.length, 'every record that states an engine has a row');
    for (const r of withEngine) {
      const row = byRecord.get(r.id);
      assert.ok(row, `record ${r.id} has no configuration`);
      assert.ok(row.import_key, `record ${r.id} has no engine`);
      assert.equal(row.engine_code, null, `record ${r.id} must not carry a fabricated code`);
      if (r.engine?.displacement_cc != null) {
        assert.equal(row.displacement_cc, r.engine.displacement_cc, `displacement for ${r.id}`);
      }
      if (r.power_hp != null) {
        assert.equal(Number(row.power_hp), Number(r.power_hp), `power for ${r.id}`);
      }
      if (r.torque_nm != null) {
        assert.equal(Number(row.torque_nm), Number(r.torque_nm), `torque for ${r.id}`);
      }
    }
  } finally {
    await client2.end();
  }

  const second = runImport(SNAPSHOT);
  assert.equal(second.failed, null, 'the second import must succeed');
  assert.equal(second.report.configurations_created, 0, 'a re-import creates no configuration');
  assert.equal(second.report.refused.length, 0, 'a re-import refuses nothing');
  assert.deepEqual(second.report.duplicate_structure, [], 'a re-import collides with nothing');
  assert.equal(second.report.engine_identity.adopted_from_before_0051.length, 0);

  const afterSecond = await counts();
  assert.deepEqual(
    afterSecond,
    afterFirst,
    'the second run must leave the engine tables unchanged',
  );
  console.log(
    `second import: 0 new configurations, ${afterSecond.engines} engines before and after, ` +
      `${afterSecond.duplicateKeys} duplicate import keys`,
  );
});

test('a row an earlier import wrote is adopted by its record, not duplicated, and loses its fabricated code', async () => {
  const client = await connect();
  try {
    const record = withEngine.find((r) => r.engine?.displacement_cc != null && r.engine?.name);
    assert.ok(record, 'the snapshot must have a record with a named engine');

    /* Put one engine row back into its pre-0051 shape: the fabricated code it used to carry,
       and no import key, because the column did not exist. */
    const before = await client.query(
      `SELECT ec.engine_id AS id, e.displacement_cc
         FROM vehicle_configurations vc
         JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
         JOIN engines e ON e.id = ec.engine_id
        WHERE vc.source_record_id = $1`,
      [record.id],
    );
    const engineId = before.rows[0].id;
    const fabricated = legacyEngineCode(record);
    await client.query('UPDATE engines SET import_key = NULL, engine_code = $2 WHERE id = $1', [
      engineId,
      fabricated,
    ]);

    const totalsBefore = await counts();
    const run = runImport(SNAPSHOT);
    assert.equal(run.failed, null, 'the adopting import must succeed');
    assert.equal(run.report.configurations_created, 0, 'adoption must not create a configuration');
    assert.equal(run.report.engine_identity.adopted_from_before_0051.length, 1);

    const after = await client.query(
      'SELECT engine_code, import_key, displacement_cc FROM engines WHERE id = $1',
      [engineId],
    );
    assert.equal(after.rows[0].engine_code, null, 'the fabricated code must be cleared');
    assert.equal(after.rows[0].import_key, engineImportKey(record, 'cars-pass'));
    assert.equal(
      after.rows[0].displacement_cc,
      before.rows[0].displacement_cc,
      'the row keeps its capacity',
    );

    const totalsAfter = await counts();
    assert.deepEqual(
      { engines: totalsAfter.engines, configs: totalsAfter.configs },
      { engines: totalsBefore.engines, configs: totalsBefore.configs },
      'adoption adds no row',
    );
  } finally {
    await client.end();
  }
});

test('two records whose engines differ only in capacity stay two engines, on the first run and the second', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gap-engine-'));
  const file = join(dir, 'twin-shape.json');
  const base = {
    make: 'Engine Test',
    model: 'Twin',
    market: 'Egypt',
    year: 2026,
    fuel_type: 'Petrol',
    engine: { displacement_cc: 1598, cylinders: 4, layout: 'I4', fuel_type: 'Petrol' },
    power_hp: 120,
    torque_nm: 200,
    catalogue_eligible: true,
    image: null,
  };
  /* Same capacity, same fuel, same aspiration, no engine name: the only difference is the trim,
     which is what the record states as its engine. A shape-based importer would store one engine
     here; this one must store two, and must not merge them on the way back. */
  const records = [
    { ...base, id: 'engine-test-twin-base', trim: 'Base' },
    { ...base, id: 'engine-test-twin-sport', trim: 'Sport' },
  ];
  writeFileSync(file, JSON.stringify({ ...frozenCounters(records), cars: records }));

  const client = await connect();
  try {
    await seedBrandsModels(client, records);
    const first = runImport(file);
    assert.equal(first.failed, null, 'the synthetic import must succeed');
    assert.equal(first.report.imported, 2);

    const engines = await client.query(
      `SELECT e.id, e.engine_code, e.import_key, e.displacement_cc
         FROM vehicle_configurations vc
         JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
         JOIN engines e ON e.id = ec.engine_id
        WHERE vc.source_record_id = ANY($1::text[])
        ORDER BY vc.source_record_id`,
      [records.map((r) => r.id)],
    );
    assert.equal(engines.rows.length, 2, 'two records, two engines');
    assert.notEqual(engines.rows[0].id, engines.rows[1].id, 'the two engines must not be one row');
    assert.equal(engines.rows[0].displacement_cc, 1598);
    assert.equal(engines.rows[1].displacement_cc, 1598);
    assert.equal(engines.rows[0].engine_code, null);
    assert.equal(engines.rows[1].engine_code, null);
    assert.notEqual(engines.rows[0].import_key, engines.rows[1].import_key);

    const second = runImport(file);
    assert.equal(second.failed, null);
    assert.equal(second.report.configurations_created, 0, 'the second run creates nothing');
    const again = await client.query(
      `SELECT count(*)::int AS n FROM vehicle_configurations WHERE source_record_id = ANY($1::text[])`,
      [records.map((r) => r.id)],
    );
    assert.equal(again.rows[0].n, 2, 'the second run keeps two configurations, not four');
  } finally {
    await client.end();
  }
});

test('a stated factory code is stored as stated, and a code too long for the column is refused', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gap-engine-'));
  const stated = join(dir, 'stated-code.json');
  const record = {
    id: 'engine-test-stated-code',
    make: 'Engine Test',
    model: 'Stated Code',
    market: 'Egypt',
    year: 2026,
    trim: 'Base',
    fuel_type: 'Petrol',
    engine: { name: '2.0 T-GDI', code: '  G4KH  ', displacement_cc: 1998 },
    power_hp: 245,
    torque_nm: 353,
    catalogue_eligible: true,
    image: null,
  };
  writeFileSync(stated, JSON.stringify({ ...frozenCounters([record]), cars: [record] }));

  const client = await connect();
  try {
    await seedBrandsModels(client, [record]);
    const run = runImport(stated);
    assert.equal(run.failed, null, 'the import must succeed');
    const row = await client.query(
      `SELECT e.engine_code FROM vehicle_configurations vc
         JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
         JOIN engines e ON e.id = ec.engine_id
        WHERE vc.source_record_id = $1`,
      [record.id],
    );
    assert.equal(
      row.rows[0].engine_code,
      'G4KH',
      'the stated code is stored verbatim, trimmed of padding',
    );
  } finally {
    await client.end();
  }

  const tooLong = join(dir, 'too-long-code.json');
  writeFileSync(
    tooLong,
    JSON.stringify({
      ...frozenCounters([record]),
      cars: [
        {
          ...record,
          id: 'engine-test-long-code',
          engine: { ...record.engine, code: 'X'.repeat(41) },
        },
      ],
    }),
  );
  const refused = runImport(tooLong);
  assert.notEqual(refused.failed, null, 'a 41-character code must fail the run, not be cut');
  assert.equal(refused.report.rolled_back, true);
  assert.match(refused.report.rolled_back_at.reason, /41 characters/);
  const none = await client2Query(
    `SELECT count(*)::int AS n FROM vehicle_configurations WHERE source_record_id = 'engine-test-long-code'`,
  );
  assert.equal(none, 0, 'the refused record left nothing behind');
});

test('two engines may state no factory code, and two writers racing on one import key end with one row', async () => {
  const c1 = await connect();
  const c2 = await connect();
  const key = `cars-pass:race-${Math.random().toString(16).slice(2, 10)}`;
  try {
    /* Two rows with no code are two rows: NULL is not an identity (0051's index is plain, not
       NULLS NOT DISTINCT, so this must hold). */
    const a = await c1.query('INSERT INTO engines (engine_code) VALUES (NULL) RETURNING id');
    const b = await c1.query('INSERT INTO engines (engine_code) VALUES (NULL) RETURNING id');
    assert.notEqual(a.rows[0].id, b.rows[0].id);

    /* The statement the importer uses, run twice at once: the second waits on the unique index
       and then updates the row the first wrote instead of inserting a second one. */
    await c1.query('BEGIN');
    await c2.query('BEGIN');
    const insert = `INSERT INTO engines (import_key, engine_code) VALUES ($1, NULL)
                    ON CONFLICT (import_key) DO UPDATE SET import_key = EXCLUDED.import_key
                    RETURNING id`;
    const first = await c1.query(insert, [key]);
    const racing = c2.query(insert, [key]);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await c1.query('COMMIT');
    const second = await racing;
    await c2.query('COMMIT');

    assert.equal(first.rows[0].id, second.rows[0].id, 'both writers must end on one row');
    const rows = await c1.query('SELECT count(*)::int AS n FROM engines WHERE import_key = $1', [
      key,
    ]);
    assert.equal(rows.rows[0].n, 1);
    for (const id of [a.rows[0].id, b.rows[0].id]) {
      await c1.query('DELETE FROM engines WHERE id = $1', [id]);
    }
    await c1.query('DELETE FROM engines WHERE import_key = $1', [key]);
  } finally {
    await c1.end();
    await c2.end();
  }
});

/** The engine-table numbers the idempotency claims are read from. */
async function counts() {
  const client = await connect();
  try {
    const { rows } = await client.query(
      `SELECT (SELECT count(*) FROM vehicle_configurations)::int AS configs,
              (SELECT count(*) FROM engine_configurations)::int AS "engineConfigs",
              (SELECT count(*) FROM engines)::int AS engines,
              (SELECT count(*) FROM engines WHERE import_key IS NOT NULL)::int AS "enginesWithKey",
              (SELECT count(*) FROM engines WHERE engine_code IS NULL)::int AS "enginesWithoutCode",
              (SELECT count(*) FROM engines WHERE engine_code = '')::int AS "blankCodes",
              (SELECT count(*) FROM (
                 SELECT import_key FROM engines WHERE import_key IS NOT NULL
                  GROUP BY 1 HAVING count(*) > 1) d)::int AS "duplicateKeys"`,
    );
    return rows[0];
  } finally {
    await client.end();
  }
}

async function client2Query(sql) {
  const client = await connect();
  try {
    const { rows } = await client.query(sql);
    return rows[0].n;
  } finally {
    await client.end();
  }
}

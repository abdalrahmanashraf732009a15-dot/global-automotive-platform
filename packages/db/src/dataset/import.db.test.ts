/**
 * The import pipeline, against a database.
 *
 * The two test files beside this one check the plan a row becomes and the manifest a batch is
 * checked against. Neither can check what the pipeline does to a database, and every promise
 * the pipeline makes is about that: a second run updates instead of duplicating, one bad row
 * does not drop the file it came in, a refusal is recorded with its reason, and a failure
 * part-way leaves nothing behind.
 *
 * So each test below drives the real CLI as a child process against a scratch database created
 * for this file, with GAP_DATA_DIR pointed at fixtures the test writes itself. The committed
 * dataset is never the input, and the only database touched is the throwaway one.
 *
 * Needs a PostgreSQL server in DATABASE_URL (CI provides one as a service container) and no
 * data in it: this file creates `gap_import_test_<hex>`, migrates it, and drops it afterwards.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { fileURLToPath } from 'node:url';
import { migrate } from '../migrate.js';
import { createScratchDb } from '../scratch-db.js';

const dbPackageRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const importer = join(dbPackageRoot, 'src', 'dataset', 'import.ts');
const sourceUrl = 'https://example.com/fixture';

/** One row the pipeline accepts. Deliberately small: two spec fields and a year. */
function fixture(over: Record<string, unknown> = {}, variantOver: Record<string, unknown> = {}) {
  return {
    id: 'fixture',
    make: 'chery',
    model: 'Fixture One',
    market: 'Egypt',
    sources: [{ url: sourceUrl, retrieved_at: '2026-12-09', publisher: 'Fixture' }],
    variants: [
      {
        name: 'Base',
        fields: {
          model_year: { value: 2026, source_url: sourceUrl, retrieved_at: '2026-12-09' },
          fuel_type: { value: 'Petrol', source_url: sourceUrl, retrieved_at: '2026-12-09' },
        },
        ...variantOver,
      },
    ],
    ...over,
  };
}

type Summary = {
  dryRun: boolean;
  files: number;
  inserted: number;
  updated: number;
  unchanged: number;
  rejected: number;
  runId: string | null;
  rejections: { file: string; variant: string; reasonCode: string; reason: string }[];
};

let db: { name: string; url: string; drop(): Promise<void> };
let client: pg.Client;
let scratchRoot: string;

/** Writes a data tree (schema + the files given) and returns its path. */
function dataTree(files: Record<string, unknown | string>): string {
  const root = mkdtempSync(join(scratchRoot, 'data-'));
  mkdirSync(join(root, 'schema'), { recursive: true });
  writeFileSync(
    join(root, 'schema', 'fields.json'),
    JSON.stringify({ fields: ['model_year', 'fuel_type'] }),
  );
  for (const [path, body] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}

/** Runs the CLI the way CI does, against the scratch database, and returns what it printed. */
function runImport(
  dataDir: string,
  args: string[],
): { status: number | null; summary: Summary | null; stderr: string } {
  const result = spawnSync(process.execPath, ['--import', 'tsx', importer, ...args], {
    cwd: dbPackageRoot,
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: db.url, GAP_DATA_DIR: dataDir, NODE_OPTIONS: '' },
  });
  const stdout = result.stdout ?? '';
  const start = stdout.indexOf('{');
  let summary: Summary | null = null;
  if (start >= 0) {
    try {
      summary = JSON.parse(stdout.slice(start)) as Summary;
    } catch {
      summary = null;
    }
  }
  return { status: result.status, summary, stderr: result.stderr ?? '' };
}

const count = async (sql: string, params: unknown[] = []): Promise<number> => {
  const res = await client.query<{ n: string }>(sql, params);
  return Number(res.rows[0].n);
};

before(async () => {
  scratchRoot = mkdtempSync(join(tmpdir(), 'gap-import-test-'));
  db = await createScratchDb('gap_import_test');
  await migrate(db.url, 'up');
  client = new pg.Client({ connectionString: db.url });
  await client.connect();
});

after(async () => {
  await client?.end().catch(() => undefined);
  await db?.drop().catch(() => undefined);
  if (scratchRoot) rmSync(scratchRoot, { recursive: true, force: true });
});

describe('import pipeline, against a database', () => {
  it('imports a file, then a second run of the same file writes nothing and reports it unchanged', () => {
    const dir = dataTree({ 'vehicles/chery/fixture.json': fixture({ id: 'idem' }) });
    const first = runImport(dir, ['--file', join(dir, 'vehicles/chery/fixture.json')]);
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.summary?.inserted, 1);
    assert.equal(first.summary?.rejected, 0);

    const second = runImport(dir, ['--file', join(dir, 'vehicles/chery/fixture.json')]);
    assert.equal(second.status, 0, second.stderr);
    assert.equal(second.summary?.inserted, 0, 'a second run must not insert a duplicate');
    assert.equal(second.summary?.updated, 0, 'nothing changed, so nothing is an update');
    assert.equal(second.summary?.unchanged, 1);
    assert.equal(second.summary?.rejected, 0);
  });

  it('takes verified away from a configuration and a re-import does not bring it back', async () => {
    const dir = dataTree({
      'vehicles/chery/config-status.json': fixture({
        id: 'config-status',
        model: 'Fixture Config',
      }),
    });
    const file = join(dir, 'vehicles/chery/config-status.json');
    const first = runImport(dir, ['--file', file]);
    assert.equal(first.status, 0, first.stderr);

    const configuration = async (): Promise<string> => {
      const res = await client.query<{ id: string; verification_status: string }>(
        `SELECT c.id, c.verification_status
           FROM vehicle_configurations c
           JOIN trims t ON t.id = c.trim_id
           JOIN production_years py ON py.id = t.production_year_id
           JOIN generations g ON g.id = py.generation_id
           JOIN vehicle_models vm ON vm.id = g.model_id
          WHERE vm.name = 'Fixture Config'`,
      );
      assert.equal(res.rows.length, 1, 'one configuration for the fixture');
      return res.rows[0].verification_status;
    };

    // Written unverified: one source is not a confirmation (rule 5).
    assert.equal(await configuration(), 'unverified', 'the importer never writes verified');

    // A row from before decision 1. The card reads this column, so the claim has to go.
    await client.query(
      `UPDATE vehicle_configurations SET verification_status = 'verified'
        WHERE id = (SELECT c.id FROM vehicle_configurations c
                      JOIN trims t ON t.id = c.trim_id
                      JOIN production_years py ON py.id = t.production_year_id
                      JOIN generations g ON g.id = py.generation_id
                      JOIN vehicle_models vm ON vm.id = g.model_id
                     WHERE vm.name = 'Fixture Config')`,
    );
    assert.equal(await configuration(), 'verified');

    const second = runImport(dir, ['--file', file]);
    assert.equal(second.status, 0, second.stderr);
    assert.equal(second.summary?.updated, 1, 'the status changed, so the row is an update');
    assert.equal(await configuration(), 'unverified', 'the re-import takes the claim away');

    const third = runImport(dir, ['--file', file]);
    assert.equal(third.status, 0, third.stderr);
    assert.equal(third.summary?.updated, 0, 'nothing left to change');
    assert.equal(third.summary?.unchanged, 1);
    assert.equal(await configuration(), 'unverified');
  });

  it('dry run reports what it would write and writes nothing', async () => {
    const dir = dataTree({
      'vehicles/chery/dry.json': fixture({ id: 'dry', model: 'Fixture Dry' }),
    });
    const before = await count('SELECT count(*) AS n FROM vehicle_models');
    const run = runImport(dir, ['--file', join(dir, 'vehicles/chery/dry.json'), '--dry-run']);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.summary?.dryRun, true);
    assert.equal(run.summary?.inserted, 1);
    assert.equal(run.summary?.runId, null, 'a dry run has no run row');
    assert.equal(await count('SELECT count(*) AS n FROM vehicle_models'), before);
  });

  it('a file that is not JSON is refused by name and the file beside it still imports', () => {
    const dir = dataTree({
      'vehicles/chery/good.json': fixture({ id: 'beside-good', model: 'Fixture Beside' }),
      'vehicles/chery/empty.json': '',
    });
    const run = runImport(dir, ['--make', 'chery']);
    assert.equal(run.summary?.inserted, 1, 'the readable file is imported');
    assert.equal(run.summary?.rejected, 1, 'the empty one is rejected, not silently skipped');
    const rejection = run.summary?.rejections.find((r) => r.file.endsWith('empty.json'));
    assert.equal(rejection?.reasonCode, 'file_unreadable');
  });

  it('a row with no identity is rejected, and the reason is recorded on the run', async () => {
    const dir = dataTree({ 'vehicles/chery/noid.json': fixture({ id: 'noid', model: '' }) });
    const run = runImport(dir, ['--file', join(dir, 'vehicles/chery/noid.json')]);
    assert.equal(run.summary?.inserted, 0);
    assert.equal(run.summary?.rejected, 1);
    assert.equal(run.summary?.rejections[0]?.reasonCode, 'identity_missing');
    const recorded = await count(
      `SELECT count(*) AS n FROM dataset_import_rejections WHERE run_id = $1 AND reason_code = 'identity_missing'`,
      [run.summary?.runId],
    );
    assert.equal(recorded, 1, 'the refusal is in the database, not only on stdout');
  });

  it('a brand that is not one of the approved ones is refused rather than created', async () => {
    const dir = dataTree({
      'vehicles/ferrari/fixture.json': fixture({
        id: 'brand',
        make: 'ferrari',
        model: 'Fixture Brand',
      }),
    });
    const run = runImport(dir, ['--file', join(dir, 'vehicles/ferrari/fixture.json')]);
    assert.equal(run.summary?.rejected, 1);
    assert.equal(run.summary?.rejections[0]?.reasonCode, 'brand_not_approved');
    assert.equal(await count(`SELECT count(*) AS n FROM brands WHERE slug = 'ferrari'`), 0);
  });

  it('a file with no source url is refused: a value without a source is not imported', () => {
    const dir = dataTree({
      'vehicles/chery/nosrc.json': fixture({
        id: 'nosrc',
        model: 'Fixture No Source',
        sources: [],
      }),
    });
    const run = runImport(dir, ['--file', join(dir, 'vehicles/chery/nosrc.json')]);
    assert.equal(run.summary?.rejected, 1);
    assert.equal(run.summary?.rejections[0]?.reasonCode, 'source_missing');
  });

  it('a market the aliases do not name is refused, not guessed', () => {
    const dir = dataTree({
      'vehicles/chery/nomarket.json': fixture({
        id: 'nomarket',
        model: 'Fixture No Market',
        market: 'Atlantis',
      }),
    });
    const run = runImport(dir, ['--file', join(dir, 'vehicles/chery/nomarket.json')]);
    assert.equal(run.summary?.rejected, 1);
    assert.equal(run.summary?.rejections[0]?.reasonCode, 'market_unknown');
  });

  it('a year that is not a number is imported with the year unknown, never invented', async () => {
    const dir = dataTree({
      'vehicles/chery/badyear.json': fixture(
        { id: 'badyear', model: 'Fixture Bad Year' },
        {
          fields: {
            model_year: {
              value: 'twenty twenty-six',
              source_url: sourceUrl,
              retrieved_at: '2026-12-09',
            },
          },
        },
      ),
    });
    const run = runImport(dir, ['--file', join(dir, 'vehicles/chery/badyear.json')]);
    assert.equal(
      run.summary?.inserted,
      1,
      `the car is real; only the year is unreadable: ${JSON.stringify(run.summary)}`,
    );
    assert.equal(run.summary?.rejected, 0);
    const years = await count(
      `SELECT count(*) AS n FROM production_years py
         JOIN generations g ON g.id = py.generation_id
         JOIN vehicle_models vm ON vm.id = g.model_id
        WHERE vm.name = 'Fixture Bad Year' AND py.model_year IS NOT NULL`,
    );
    assert.equal(years, 0, 'no production year row is invented for an unreadable year');
  });

  it('a spec field the schema does not list is not written as a spec', async () => {
    const dir = dataTree({
      'vehicles/chery/unknownfield.json': fixture(
        { id: 'unknownfield', model: 'Fixture Unknown Field' },
        {
          fields: {
            model_year: { value: 2026, source_url: sourceUrl, retrieved_at: '2026-12-09' },
            banana_count: { value: 3, source_url: sourceUrl, retrieved_at: '2026-12-09' },
          },
        },
      ),
    });
    const run = runImport(dir, ['--file', join(dir, 'vehicles/chery/unknownfield.json')]);
    assert.equal(run.summary?.inserted, 1);
    assert.equal(
      await count(
        `SELECT count(*) AS n FROM specification_definitions WHERE code = 'banana_count'`,
      ),
      0,
    );
  });

  it('the same car in two markets is two rows, not one', () => {
    const dir = dataTree({
      'vehicles/chery/eg.json': fixture({
        id: 'market-eg',
        model: 'Fixture Two Markets',
        market: 'Egypt',
      }),
      'vehicles/chery/sa.json': fixture({
        id: 'market-sa',
        model: 'Fixture Two Markets',
        market: 'Saudi Arabia',
      }),
    });
    const run = runImport(dir, ['--make', 'chery']);
    assert.equal(run.summary?.inserted, 2, 'two markets, two rows');
    assert.equal(run.summary?.rejected, 0);
  });

  it('the same record twice in one run is refused as a duplicate', () => {
    const dir = dataTree({
      'vehicles/chery/dup-a.json': fixture({ id: 'dup', model: 'Fixture Duplicate' }),
      'vehicles/chery/dup-b.json': fixture({ id: 'dup', model: 'Fixture Duplicate' }),
    });
    const run = runImport(dir, ['--make', 'chery']);
    assert.equal(run.summary?.inserted, 1);
    assert.equal(run.summary?.rejected, 1);
    assert.equal(run.summary?.rejections[0]?.reasonCode, 'duplicate_in_batch');
  });

  // Last on purpose: it drops a table to inject a failure the pipeline cannot absorb row by
  // row, which is the only way to reach the run-level rollback. Nothing after it needs the
  // rejections table.
  it('a failure part-way rolls every row back and records the run as failed', async () => {
    await client.query('DROP TABLE dataset_import_rejections');
    const dir = dataTree({
      'vehicles/chery/ok.json': fixture({ id: 'rollback-ok', model: 'Fixture Rollback' }),
      'vehicles/chery/bad.json': fixture({ id: 'rollback-bad', model: '' }),
    });
    const run = runImport(dir, ['--make', 'chery']);
    assert.notEqual(run.status, 0, 'the process must fail loudly');
    const failed = await client.query<{ status: string }>(
      `SELECT status FROM dataset_import_runs ORDER BY started_at DESC LIMIT 1`,
    );
    assert.equal(failed.rows[0]?.status, 'failed', 'the run row survives and says it failed');
    assert.equal(
      await count(`SELECT count(*) AS n FROM vehicle_models WHERE name = 'Fixture Rollback'`),
      0,
      'the row that had already been written is rolled back with the failure',
    );
  });
});

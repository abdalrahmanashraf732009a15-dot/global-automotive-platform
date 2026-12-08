/**
 * Row identity, through the real importer.
 *
 * Two things the constraint suite cannot show, because they are the importer's behaviour and
 * not the database's:
 *   1. a corrected value updates the row it belongs to: same row id, new value, no new row,
 *      the old value gone;
 *   2. a genuine duplicate inside one batch is refused with duplicate_in_batch.
 *
 * It runs the CLI the way a person does, on a scratch database built only by the migrations,
 * against a fixture batch written to a temp directory. The batch manifest is regenerated from
 * the file's own bytes on every step: the manifest hash is what stops a hand-edited file from
 * being imported, so a correction has to arrive as a new manifest, which is exactly how a real
 * correction is meant to arrive.
 *
 * Run: pnpm --filter @gap/db test:row-identity
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from './migrate.js';
import { createScratchDb } from './scratch-db.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const sourceFile = join(repoRoot, 'data', 'vehicles', 'toyota', 'corolla-eg.json');
const work = mkdtempSync('/tmp/gap-row-identity-');
const vehiclePath = join(work, 'vehicle.json');
const dataDir = join(work, 'data');
mkdirSync(join(dataDir, 'schema'), { recursive: true });
mkdirSync(join(dataDir, 'batches'), { recursive: true });
cpSync(join(repoRoot, 'data', 'schema', 'fields.json'), join(dataDir, 'schema', 'fields.json'));

type Dataset = {
  make: string;
  model: string;
  market: string;
  variants: { name: string; fields: Record<string, { value: unknown; unit?: string }> }[];
  sources: { url?: string }[] | string[];
};
const dataset = JSON.parse(readFileSync(sourceFile, 'utf8')) as Dataset;

function writeBatch(): void {
  const body = JSON.stringify(dataset, null, 2);
  writeFileSync(vehiclePath, body);
  const manifest = {
    id: 'identity-fixture',
    description: 'fixture batch for the row identity test',
    createdAt: '2026-12-08',
    files: [
      {
        path: relative(repoRoot, vehiclePath),
        sha256: createHash('sha256').update(readFileSync(vehiclePath)).digest('hex'),
        make: dataset.make,
        model: dataset.model,
        market: dataset.market,
        retrievedAt: '2026-12-08',
        sources: ['https://toyota.com.eg/en/models/corolla'],
        rows: dataset.variants.length,
      },
    ],
  };
  writeFileSync(
    join(dataDir, 'batches', 'identity-fixture.json'),
    JSON.stringify(manifest, null, 2),
  );
}

type Summary = { inserted: number; updated: number; unchanged: number; rejected: number };

function runImport(url: string): Summary {
  const out = execFileSync(
    join(repoRoot, 'packages/db/node_modules/.bin/tsx'),
    [
      join(repoRoot, 'packages/db/src/dataset/import.ts'),
      '--file',
      vehiclePath,
      '--batch',
      'identity-fixture',
    ],
    {
      cwd: repoRoot,
      env: { ...process.env, DATABASE_URL: url, GAP_DATA_DIR: dataDir },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const start = out.indexOf('{');
  if (start < 0) throw new Error(`no summary in the importer output: ${out}`);
  return JSON.parse(out.slice(start)) as Summary;
}

const failures: string[] = [];
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) console.log(`ok   ${name}`);
  else {
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ''}`);
    failures.push(name);
  }
}

const db = await createScratchDb('gap_row_identity');
const client = new pg.Client({ connectionString: db.url });
try {
  await migrate(db.url, 'up');
  await client.connect();

  const trim = dataset.variants[0].name;
  const rowQuery = `SELECT vc.id, p.amount_min, p.amount_max
                      FROM vehicle_configurations vc
                      JOIN trims t ON t.id = vc.trim_id
                      LEFT JOIN vehicle_prices p ON p.vehicle_configuration_id = vc.id
                     WHERE t.name = $1`;

  // ---- 1. the batch lands ----
  writeBatch();
  const first = runImport(db.url);
  check(
    'a fresh batch inserts every row',
    first.inserted === dataset.variants.length,
    JSON.stringify(first),
  );
  const before = await client.query(rowQuery, [trim]);
  check(
    'the trim has one configuration after the first run',
    before.rowCount === 1,
    String(before.rowCount),
  );
  const rowId = before.rows[0]?.id as string;
  const rerun = runImport(db.url);
  check(
    'a second run with nothing changed touches nothing',
    rerun.unchanged === dataset.variants.length &&
      rerun.inserted + rerun.updated + rerun.rejected === 0,
    JSON.stringify(rerun),
  );
  const oldPrice = before.rows[0]?.amount_min as string | null;

  // ---- 2. a corrected value updates the row it belongs to ----
  const comma = (n: number) => n.toLocaleString('en-US');
  // A correction carries its evidence with it: the importer checks that the printed line and
  // the value agree, so a price that moves without its evidence line is refused, correctly.
  // Both ends of the range move together: the price row keeps amount_min <= amount_max.
  const correct = (key: string): number => {
    const field = dataset.variants[0].fields[key] as
      { value: unknown; evidence?: string } | undefined;
    if (!field) return 0;
    const was = Number(field.value);
    const now = was + 1;
    field.value = now;
    if (field.evidence?.includes(comma(was))) {
      field.evidence = field.evidence.replace(comma(was), comma(now));
    }
    return now;
  };
  const corrected = correct('price_min');
  if (!corrected) throw new Error(`no price_min on "${trim}" to correct`);
  correct('price_max');
  writeBatch();
  const second = runImport(db.url);

  check(
    'the corrected row is updated, not inserted',
    second.updated === 1 && second.inserted === 0,
    JSON.stringify(second),
  );
  check(
    'the other rows are untouched',
    second.unchanged === dataset.variants.length - 1,
    JSON.stringify(second),
  );
  const after = await client.query(rowQuery, [trim]);
  check('still one configuration on that trim', after.rowCount === 1, String(after.rowCount));
  check('same row id', after.rows[0]?.id === rowId, `${String(after.rows[0]?.id)} vs ${rowId}`);
  check(
    'new value stored',
    Number(after.rows[0]?.amount_min) === corrected,
    String(after.rows[0]?.amount_min),
  );
  check(
    'old value gone',
    Number(after.rows[0]?.amount_min) !== Number(oldPrice),
    `${String(after.rows[0]?.amount_min)} vs ${String(oldPrice)}`,
  );
  const total = await client.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM vehicle_configurations',
  );
  check(
    'no row was added to the catalogue',
    total.rows[0].n === dataset.variants.length,
    String(total.rows[0].n),
  );

  // ---- 3. a genuine duplicate inside one batch is refused ----
  dataset.variants.push(JSON.parse(JSON.stringify(dataset.variants[0])));
  writeBatch();
  const third = runImport(db.url);

  check('the duplicate is refused', third.rejected === 1, JSON.stringify(third));
  check('and nothing is inserted for it', third.inserted === 0, JSON.stringify(third));
  const rejection = await client.query<{ reason_code: string }>(
    `SELECT reason_code FROM dataset_import_rejections ORDER BY created_at DESC LIMIT 1`,
  );
  check(
    'refused as duplicate_in_batch',
    rejection.rows[0]?.reason_code === 'duplicate_in_batch',
    String(rejection.rows[0]?.reason_code),
  );

  // ---- 4. two rows with identical values on different trims both stay ----
  // dataset_row_id is a fingerprint of the values, so these two share it. That must not stop
  // them existing: they are different cars (different trim names, different identities).
  dataset.variants.pop();
  const twin = JSON.parse(JSON.stringify(dataset.variants[0])) as Dataset['variants'][number];
  twin.name = 'Active Twin';
  dataset.variants.push(twin);
  writeBatch();
  const fourth = runImport(db.url);
  check(
    'a second trim carrying identical values is inserted, not refused',
    fourth.inserted === 1 && fourth.rejected === 0,
    JSON.stringify(fourth),
  );
  const shared = await client.query<{ n: number }>(
    `SELECT count(*)::int AS n
       FROM vehicle_configurations vc
      WHERE vc.dataset_row_id = (SELECT dataset_row_id FROM vehicle_configurations WHERE id = $1)`,
    [rowId],
  );
  check('both rows carry the same fingerprint', shared.rows[0]?.n === 2, String(shared.rows[0]?.n));
  const twins = await client.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM trims WHERE name IN ($1,'Active Twin')`,
    [trim],
  );
  check('both trims are there', twins.rows[0]?.n === 2, String(twins.rows[0]?.n));
} finally {
  await client.end();
  await db.drop();
}

if (failures.length) {
  console.error(`\nrow identity: ${failures.length} failed: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nrow identity: all checks passed');

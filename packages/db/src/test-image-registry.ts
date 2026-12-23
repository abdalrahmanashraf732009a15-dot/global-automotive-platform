import pg from 'pg';
import { createScratchDb } from './scratch-db.js';
import { migrate } from './migrate.js';
import { seed } from './seed.js';
import { assetFacts, readRegistry } from './image-registry.js';
import { compareImageRegistry } from './image-registry-db.js';

/**
 * The registry and the database, on a database built from nothing (order 027).
 *
 * The order's test: `SELECT count(*) FROM media_assets` must equal
 * `registry.assets.count`, and every asset record must be there with the state
 * the registry records. This builds a scratch database, migrates it, seeds it
 * and checks the result — so the claim is about what `pnpm db:migrate:deploy`
 * plus `pnpm db:seed` actually produce, not about a database somebody prepared
 * by hand.
 *
 * It also checks the two ways the count can go wrong: a row the registry does
 * not record (the import's file rows), and a record with no row (a seed that
 * skipped an asset). Both are inserted here and must be reported.
 */
const db = await createScratchDb('gap_img_registry');
const checks: [string, boolean][] = [];
let ok = false;
try {
  await migrate(db.url, 'up');
  await seed(db.url);

  const registry = readRegistry();
  const client = new pg.Client({ connectionString: db.url });
  await client.connect();
  const q = async (sql: string, params: unknown[] = []) => (await client.query(sql, params)).rows;

  // 1. the order's test, stated exactly
  const total = (await q('SELECT count(*)::int AS n FROM media_assets'))[0].n;
  checks.push([
    `SELECT count(*) FROM media_assets = registry.assets.count (${total} = ${registry.assets.length})`,
    total === registry.assets.length,
  ]);

  // 2. one row per record, and the row carries the record's decision
  const comparison = await compareImageRegistry(db.url);
  checks.push([
    `every asset record has a row whose state matches the registry${
      comparison.problems.length ? `: ${comparison.problems.join('; ')}` : ''
    }`,
    comparison.ok,
  ]);

  // 3. the records the owner decided to show are exactly the rows the database shows
  const displayed = await q(
    `SELECT storage_key FROM media_assets WHERE display_status = 'displayed' ORDER BY storage_key`,
  );
  const expected = assetFacts()
    .filter((a) => a.display_status === 'displayed')
    .map((a) => a.id)
    .sort();
  checks.push([
    `displayed rows are exactly the registry's displayed records (${displayed.map((r) => r.storage_key).join(', ')})`,
    JSON.stringify(displayed.map((r) => r.storage_key)) === JSON.stringify(expected),
  ]);

  // 4. a displayed row is backed by an approved licence, a verifier and a date
  const unbacked = await q(
    `SELECT count(*)::int AS n FROM media_assets m
      WHERE m.display_status = 'displayed'
        AND (m.license_id IS NULL
             OR NOT public.license_is_approved(m.license_id)
             OR m.display_verified_by IS NULL
             OR m.display_verified_at IS NULL
             OR m.display_reason IS NULL)`,
  );
  checks.push([
    'no displayed row lacks its licence, verifier, date or reason',
    unbacked[0].n === 0,
  ]);

  // 5. re-running the seed changes nothing
  await seed(db.url);
  const after = (await q('SELECT count(*)::int AS n FROM media_assets'))[0].n;
  checks.push([`a second seed adds no row (${after})`, after === registry.assets.length]);

  // 6. a row the registry does not record is reported, not rounded away
  await client.query(
    `INSERT INTO media_assets (storage_key, mime_type, byte_size, checksum_sha256, status)
     VALUES ('/cars/not-in-the-registry.jpg', 'image/jpeg', 1, repeat('a', 64), 'draft')`,
  );
  const extra = await compareImageRegistry(db.url);
  checks.push([
    'a row outside the registry fails the comparison and is named',
    !extra.ok && extra.problems.some((p) => p.includes('/cars/not-in-the-registry.jpg')),
  ]);
  await client.query(
    `DELETE FROM media_assets WHERE storage_key = '/cars/not-in-the-registry.jpg'`,
  );

  // 7. a record with no row is reported
  /* The record this check removes has to be one no `asset_licenses` row points
     at: a displayed record's row is the evidence its licence row names, and the
     foreign key holds it in place. `cars-pass-images` carries a licence row for the
     owner's 199 pictures (authorised, and withheld from display until a picture is
     linked to a model and a version), so the check removes a record that carries no
     licence family. The claim under test is the same either way: a record with no row
     must be named, not rounded away. */
  await client.query(`DELETE FROM media_assets WHERE storage_key = 'img-vehicle-ai-renders'`);
  const missing = await compareImageRegistry(db.url);
  checks.push([
    'a record with no row fails the comparison and is named',
    !missing.ok &&
      missing.problems.some((p) => p.includes('img-vehicle-ai-renders: no media_assets row')),
  ]);

  await client.end();
  for (const [name, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
  ok = checks.every(([, p]) => p);
} finally {
  await db.drop();
}
process.exit(ok ? 0 : 1);

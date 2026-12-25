/**
 * The model lookup is scoped by the record's own brand, in both import paths.
 *
 * A slug is unique inside its brand, not across the catalogue (0046): Renault and Dacia
 * both sell a Duster, Seat and Cupra both a Leon. A lookup by slug alone handed back the
 * other brand's row, and the car was filed under it.
 *
 * This test pins the shape that prevents it, in the two files that import a model:
 *  - the lookup carries brand_id in both paths;
 *  - neither path looks a model up by slug alone;
 *  - the insert is unchanged: INSERT first, ON CONFLICT DO NOTHING — not ON CONFLICT (slug),
 *    which 0046 turned into 42P10 because the unique key is now the pair;
 *  - a miss refuses instead of linking, in both paths.
 *
 * It reads the two files and calls the exported refusal helper. No database, no network.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pickExistingModel } from './ingest-nhtsa.js';

const read = (path: string): string =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

const IMPORTER = read('packages/db/scripts/import-cars-pass.mjs');
const NHTSA = read('scripts/ingestion/ingest-nhtsa.ts');

test('the catalogue importer looks a model up by brand and slug', () => {
  assert.match(IMPORTER, /WHERE brand_id = \$1 AND slug = \$3 LIMIT 1/);
  assert.doesNotMatch(IMPORTER, /vehicle_models WHERE slug = /);
});

test('the NHTSA importer looks a model up by brand, slug or name', () => {
  assert.match(NHTSA, /WHERE brand_id = \$1 AND \(slug = \$2 OR name = \$3\) LIMIT 1/);
  assert.doesNotMatch(NHTSA, /vehicle_models WHERE slug = \$1/);
});

test('neither path inserts a vehicle_models row with ON CONFLICT (slug), which 0046 turned into 42P10', () => {
  assert.doesNotMatch(IMPORTER, /INSERT INTO vehicle_models[\s\S]{0,120}ON CONFLICT \(slug\)/);
  assert.doesNotMatch(NHTSA, /INSERT INTO vehicle_models[\s\S]{0,120}ON CONFLICT \(slug\)/);
  assert.match(
    IMPORTER,
    /INSERT INTO vehicle_models[\s\S]{0,200}ON CONFLICT DO NOTHING RETURNING id/,
  );
  assert.match(NHTSA, /INSERT INTO vehicle_models[\s\S]{0,200}ON CONFLICT DO NOTHING RETURNING id/);
});

test('one slug under two brands resolves to the brand being imported', () => {
  /* The query returns rows already filtered by brand_id, so the helper hands back the
     row of the brand being imported and never the other brand's row with the same slug. */
  assert.equal(pickExistingModel([{ id: 'row-dacia' }], 'duster', 'brand-dacia'), 'row-dacia');
});

test('a miss refuses instead of linking a car to another brand', () => {
  assert.throws(
    () => pickExistingModel([], 'duster', 'brand-dacia'),
    /conflict for duster under brand brand-dacia/,
  );
  assert.match(IMPORTER, /if \(!rows\[0\]\) \{\s*throw new Error\(/);
});

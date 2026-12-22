/**
 * The two import paths resolve a vehicle_models row by slug AND the record's own brand.
 *
 * A slug-only lookup handed back a row another brand held (Renault and Dacia both sell a
 * Duster), so the car was filed under the wrong brand. This test pins the shape that
 * prevents it in both files: the lookup carries brand_id, there is no slug-only lookup,
 * the insert is unchanged (INSERT first, ON CONFLICT (slug)), and a miss refuses.
 *
 * It reads the two files; it needs no database and no network.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path: string): string =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

const IMPORTER = read('packages/db/scripts/import-cars-pass.mjs');
const NHTSA = read('scripts/ingestion/ingest-nhtsa.ts');

test('the catalogue importer looks a model up by brand and slug', () => {
  assert.match(IMPORTER, /WHERE brand_id = \$1 AND slug = \$3 LIMIT 1/);
  assert.doesNotMatch(IMPORTER, /vehicle_models WHERE slug = /);
});

test('the NHTSA importer looks a model up by brand and slug', () => {
  assert.match(NHTSA, /WHERE brand_id = \$1 AND slug = \$2 LIMIT 1/);
  assert.doesNotMatch(NHTSA, /vehicle_models WHERE slug = \$1/);
});

test('both paths keep the insert unchanged: INSERT first, ON CONFLICT (slug)', () => {
  assert.match(
    IMPORTER,
    /INSERT INTO vehicle_models[\s\S]{0,200}ON CONFLICT \(slug\) DO NOTHING RETURNING id/,
  );
  assert.match(
    NHTSA,
    /INSERT INTO vehicle_models[\s\S]{0,200}ON CONFLICT \(slug\) DO NOTHING RETURNING id/,
  );
});

test('both paths refuse when the lookup finds no row, and link nothing', () => {
  assert.match(IMPORTER, /if \(!created\) \{\s*throw new Error\(/);
  assert.match(NHTSA, /if \(!row\) \{\s*throw new Error\(/);
  assert.match(
    IMPORTER,
    /no row for slug "\$\{s\}" under brand \$\{brandId\} and the insert created none: not linked/,
  );
  assert.match(
    NHTSA,
    /no row for slug "\$\{slug\}" under brand \$\{brandId\} and the insert created none: not linked/,
  );
});

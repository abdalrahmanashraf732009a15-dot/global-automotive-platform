import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('home and compare degrade honestly when the catalogue API is unavailable', () => {
  const home = read('../src/app/[locale]/page.tsx');
  const compare = read('../src/app/[locale]/cars/compare/page.tsx');
  assert.match(home, /catalogueUnavailable = vehiclesAnswer\.status === 'rejected'/);
  assert.match(home, /states\('unavailableTitle'\)/);
  assert.doesNotMatch(home, /const vehicles = await getAllVehicles\(\);/);
  assert.match(compare, /getAllVehiclesResult\(\)\.catch/);
  assert.match(compare, /states\('unavailableTitle'\)/);
});

test('authenticated API network failure becomes 502, not a page crash', () => {
  const auth = read('../src/lib/server-auth.ts');
  assert.match(auth, /status: 502/);
  assert.match(auth, /catch \{\s*return false;\s*\}/);
});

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

test('the list cap is stated or narrowed away, never silent', () => {
  const home = read('../src/app/[locale]/page.tsx');
  const markets = read('../src/app/[locale]/markets/page.tsx');
  const car = read('../src/app/[locale]/cars/[id]/page.tsx');
  /* Home and markets count/choose from the walked list, so they read the
     capped result and state the real numbers when it is capped. */
  assert.match(home, /getAllVehiclesResult\(\)/);
  assert.match(
    home,
    /ui\('catalogueCapped', \{ shown: vehicles\.length, total: catalogueTotal \}\)/,
  );
  assert.match(markets, /getAllVehiclesResult\(\)/);
  assert.match(
    markets,
    /t\('catalogueCapped', \{ shown: vehicles\.length, total: catalogue\.total \}\)/,
  );
  /* Markets stays locked while closed, before any catalogue read. */
  assert.ok(
    markets.indexOf('if (!FEATURES.MARKETS) {') < markets.indexOf('getAllVehiclesResult()'),
    'markets locked page precedes the catalogue read',
  );
  assert.match(markets, /LockedSurface/);
  /* The car page only prerenders a slice, so it asks for that slice instead
     of walking the capped list and discarding the rest. */
  assert.match(car, /queryVehicles\(\{ take: PRERENDERED_CARS \}\)/);
  assert.doesNotMatch(car, /getAllVehicles/);
  assert.doesNotMatch(home, /getAllVehicles\(\)/);
  assert.doesNotMatch(markets, /getAllVehicles\(\)/);
});

/**
 * The catalogue client reads the API, and nothing else (order 058/060, WP50).
 *
 * These are the tests that would have caught the bug this package removes: one
 * page reading a committed snapshot while another read the database, so the same
 * car could be a different car depending on which page a visitor opened. They run
 * against a live API — the one the site reads — because a test that stubs the
 * answer cannot tell a working API from a broken one, and "the API is down" is
 * exactly the state a silent file fallback used to hide.
 *
 * Run: node --import tsx --test apps/web/tests/catalog.test.ts
 * with API_URL set (CI: the web build job, where the API is up on :4000).
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { getAllVehicles, getVehicleById, searchVehicles } from '../src/lib/catalog';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
/** The snapshot itself, kept in the repository for the record. It is data, not a
 *  reader, so the grep below does not count it. */
const SNAPSHOT = join(SRC, 'data', 'cars-pass.json');

test('the API returns a real catalogue list', async () => {
  const vehicles = await getAllVehicles();
  assert.ok(vehicles.length > 0, 'the API answered with an empty catalogue');
  const ids = new Set(vehicles.map((v) => v.id));
  assert.equal(ids.size, vehicles.length, 'the list returns the same vehicle twice');
  for (const v of vehicles) {
    assert.ok(v.id, 'a vehicle came back without an id');
    assert.ok(v.make && v.model, `vehicle ${v.id} came back without a make or a model`);
    assert.ok(v.market, `vehicle ${v.id} came back without a market`);
  }
});

test('an unknown id returns null', async () => {
  assert.equal(await getVehicleById(randomUUID()), null);
});

test('a search returns results', async () => {
  const [first] = await getAllVehicles();
  const answer = await searchVehicles(first.make);
  assert.ok(answer.items.length > 0, `the search for "${first.make}" returned nothing`);
  assert.ok(answer.total >= answer.items.length, 'the total is smaller than the page it returned');
});

test('nothing under apps/web/src reads the committed snapshot', () => {
  const readers: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) {
        walk(path);
        continue;
      }
      if (path === SNAPSHOT) continue;
      if (readFileSync(path, 'utf8').includes('cars-pass.json')) readers.push(path);
    }
  };
  walk(SRC);
  assert.deepEqual(readers, [], `still reading cars-pass.json: ${readers.join(', ')}`);
});

test('the client has no fallback when the API is down', async () => {
  const before = process.env.API_URL;
  /* A port nothing listens on: the request fails at once instead of waiting out
     the 5 s timeout, and the client must reject rather than serve a file. */
  process.env.API_URL = 'http://127.0.0.1:1';
  try {
    await assert.rejects(getAllVehicles(), undefined, 'getAllVehicles() served a fallback');
  } finally {
    if (before === undefined) delete process.env.API_URL;
    else process.env.API_URL = before;
  }
});

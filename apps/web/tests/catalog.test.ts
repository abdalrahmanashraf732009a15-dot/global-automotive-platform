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

import {
  getAllVehicles,
  getVehicleById,
  searchVehicles,
  type VehicleSummary,
} from '../src/lib/catalog';
import { toCatalogueItem } from '../src/lib/catalogue-item';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
/** The snapshot itself, kept in the repository for the record. It is data, not a
 *  reader, so the grep below does not count it. */
const SNAPSHOT = join(SRC, 'data', 'cars-pass.json');

test('the API returns a real catalogue list', async () => {
  const vehicles = await getAllVehicles();
  assert.ok(vehicles.length > 0, 'the API answered with an empty catalogue');
  /* The seed alone holds five cars; the catalogue itself is imported from the
     snapshot the site used to read (pnpm db:import:catalogue). A list of five is
     a database with no catalogue in it. */
  assert.ok(vehicles.length > 5, `the catalogue holds only ${vehicles.length} vehicles`);
  const ids = new Set(vehicles.map((v) => v.id));
  assert.equal(ids.size, vehicles.length, 'the list returns the same vehicle twice');
  for (const v of vehicles) {
    assert.ok(v.id, 'a vehicle came back without an id');
    assert.ok(v.make && v.model, `vehicle ${v.id} came back without a make or a model`);
    /* No market is asserted: the API answers one catalogue for one market (order
       060 WP55) and carries no market field at all. */
  }
});

test('the figures the catalogue carried reach the API, per field', async () => {
  /* Order 062: seats, doors, top speed, the engine's name and the model's segment
     were in the snapshot, the import dropped them, and moving the site onto the
     database lost them. This is the guard: the API has to carry all five, and a
     figure a record does not state has to stay null rather than become a zero. */
  const vehicles = await getAllVehicles();
  const carries = (pick: (v: VehicleSummary) => unknown) =>
    vehicles.some((v) => pick(v) != null && pick(v) !== '');
  assert.ok(
    carries((v) => v.seats),
    'no vehicle carries a seat count',
  );
  assert.ok(
    carries((v) => v.doors),
    'no vehicle carries a door count',
  );
  assert.ok(
    carries((v) => v.topSpeedKmh),
    'no vehicle carries a top speed',
  );
  assert.ok(
    carries((v) => v.engineName),
    'no vehicle carries an engine name',
  );
  assert.ok(
    carries((v) => v.segment),
    'no vehicle carries a segment',
  );
  for (const v of vehicles) {
    for (const [field, value] of [
      ['seats', v.seats],
      ['doors', v.doors],
      ['topSpeedKmh', v.topSpeedKmh],
    ] as const) {
      assert.ok(
        value == null || (Number.isInteger(value) && value > 0),
        `vehicle ${v.id} carries ${field} = ${String(value)}`,
      );
    }
  }
});

test('an unknown id returns null', async () => {
  assert.equal(await getVehicleById(randomUUID()), null);
});

test('a catalogue card carries the segment the record holds', async () => {
  /* Order 062's follow-up: toCatalogueItem hardcoded segment to null, so the grid's
     sports and luxury tabs matched nothing while the API was returning the value. */
  const vehicles = await getAllVehicles();
  const withSegment = vehicles.find((v) => v.segment);
  assert.ok(withSegment, 'no vehicle carries a segment, so the category tabs cannot work');
  const card = toCatalogueItem(withSegment, {});
  assert.equal(card.segment, withSegment.segment, 'the card drops the segment the record holds');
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

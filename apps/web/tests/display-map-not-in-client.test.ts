/**
 * The display record stays on the server.
 *
 * `media_assets` carries, for every picture, its `display_status`, the licence
 * behind it, who verified it, when, and why. A page needs one bit of that: may
 * this picture be shown. The pages used to hand the whole record down to the
 * client components, which put every key and every field into the page's own
 * payload — including the records of pictures the site is not allowed to show.
 *
 * The routes that draw pictures now decide the bit on the server and pass it with
 * the picture itself, and the components that receive it never see the record.
 * This test states that contract three ways, so a re-introduced pass fails here
 * instead of shipping:
 *
 *   1. the fixture below is a real two-record state — one the rule shows, one it
 *      refuses — and the test fails if it is empty, so it can never pass by
 *      having nothing to check;
 *   2. what a page sends for it serialises to a boolean, and the serialised value
 *      carries no field name and no asset key from the record;
 *   3. no route hands a client component the record, and no client component is
 *      able to receive it.
 *
 * The fixture is synthetic and lives here only: the keys, the verifier and the
 * dates are made up for this test, and no value from any real record appears.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/display-map-not-in-client.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ASSET_CARS, ASSET_VEHICLE_RENDERS, isDisplayed } from '../src/lib/image-display.ts';
import type { DisplayState } from '../src/lib/image-display.ts';

/* Two records, and only two: the first is displayed under a displayable family
   with a verifier, a date and a reason that names the family; the second is the
   same record with the status that withholds it. A state with nothing in it would
   make every assertion below true for the wrong reason, so the first test refuses
   to run against one. */
const SHOWN_KEY = 'synth-shown.jpg';
const HIDDEN_KEY = 'synth-hidden.jpg';
const REASON = 'OWNER-GENERATED: synthetic record, written for this test';
const STATE: DisplayState = {
  [SHOWN_KEY]: {
    display_status: 'displayed',
    licence: 'OWNER-GENERATED',
    reason: REASON,
    verified_by: 'synthetic-verifier',
    verified_at: '2026-01-01T00:00:00Z',
  },
  [HIDDEN_KEY]: {
    display_status: 'withheld',
    licence: 'OWNER-GENERATED',
    reason: REASON,
    verified_by: 'synthetic-verifier',
    verified_at: '2026-01-01T00:00:00Z',
  },
};

/* The field names of a record, as the database holds them. None of these may
   reach a page's payload. */
const RECORD_FIELDS = ['display_status', 'verified_by', 'verified_at', 'licence', 'reason'];

const webRoot = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string) => readFileSync(`${webRoot}${path}`, 'utf8');

/** Every file under `dir` whose first line marks it as a client component. */
function clientFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      found.push(...clientFiles(path));
      continue;
    }
    if (!/\.(tsx|ts)$/.test(entry.name)) continue;
    if (/^'use client'/.test(readFileSync(path, 'utf8'))) found.push(path);
  }
  return found;
}

/* The routes that draw a picture. None of them may send a folder-level gate: the
   decision travels with the picture, which `carPhoto` and `vehiclePhoto` already
   judged by its own record. */
const ROUTES = [
  'src/app/[locale]/page.tsx',
  'src/app/[locale]/cars/page.tsx',
  'src/app/[locale]/search/page.tsx',
  'src/app/[locale]/cars/compare/page.tsx',
  'src/app/[locale]/cars/[id]/page.tsx',
  'src/app/[locale]/markets/page.tsx',
];

/* The client components that draw a picture: each decides from the picture it was
   handed, never from a folder. */
const PICTURE_CLIENTS = [
  'src/components/FeaturedVehicles.tsx',
  'src/components/VehicleCard.tsx',
  'src/components/CompareBoard.tsx',
];

/* The grid that only forwards cards: it decides nothing and takes no gate. */
const FORWARDERS = ['src/components/CarsBrowser.tsx'];

test('the fixture is not empty, and the rule answers both ways on it', () => {
  const keys = Object.keys(STATE);
  assert.equal(keys.length, 2, 'the fixture must carry two records, not none');
  assert.ok(
    isDisplayed(STATE, SHOWN_KEY),
    'the displayed record is shown: without this the rest of the test proves nothing',
  );
  assert.equal(
    isDisplayed(STATE, HIDDEN_KEY),
    false,
    'the withheld record is refused: the gate has to be able to say no',
  );
  /* And a page that could not read the record shows nothing at all. */
  assert.equal(isDisplayed({}, SHOWN_KEY), false);
  assert.equal(isDisplayed(null, SHOWN_KEY), false);
});

test('what a page sends for the record is a boolean, and carries no field of it', () => {
  for (const asset of [ASSET_CARS, ASSET_VEHICLE_RENDERS]) {
    const decided = isDisplayed(STATE, asset);
    assert.equal(typeof decided, 'boolean', `${asset}: the decision is a boolean`);
    const payload = JSON.stringify({ displayed: decided });
    for (const field of RECORD_FIELDS) {
      assert.ok(!payload.includes(field), `${asset}: the payload carries ${field}`);
    }
    assert.ok(!payload.includes(SHOWN_KEY), `${asset}: the payload carries an asset key`);
    assert.ok(!payload.includes(HIDDEN_KEY), `${asset}: the payload carries an asset key`);
    assert.ok(!payload.includes(REASON), `${asset}: the payload carries a reason`);
  }
});

test('no route hands a client component the display record, or a folder gate', () => {
  for (const path of ROUTES) {
    const source = read(path);
    assert.ok(!/=\{\s*display\s*\}/.test(source), `${path}: passes the display record as a prop`);
    assert.ok(
      !/\sdisplay=\{/.test(source),
      `${path}: has a prop named display; the record belongs on the server`,
    );
    assert.ok(
      !/isDisplayed\(display,\s*ASSET_CARS\)/.test(source),
      `${path}: passes the folder-level catalogue gate`,
    );
    assert.ok(
      !/isDisplayed\(display,\s*ASSET_VEHICLE_RENDERS\)/.test(source),
      `${path}: passes the folder-level render gate`,
    );
    for (const field of RECORD_FIELDS) {
      assert.ok(!source.includes(`=${field}`), `${path}: passes ${field} as a prop`);
    }
  }
});

test('a client component cannot receive the record', () => {
  for (const path of [...PICTURE_CLIENTS, ...FORWARDERS]) {
    const source = read(path);
    assert.ok(!source.includes('DisplayState'), `${path}: the record's type reaches the client`);
    assert.ok(!/import[^;]*\bisDisplayed\b/.test(source), `${path}: imports the display rule`);
    assert.ok(
      !/\bdisplay\??:\s*DisplayState/.test(source),
      `${path}: still takes the display record`,
    );
  }
});

test('the decision travels with the picture, never with the folder', () => {
  for (const path of PICTURE_CLIENTS) {
    const source = read(path);
    assert.ok(
      /displayed=\{[^}]*\.photo\s*!=\s*null\s*\}/.test(source),
      `${path}: the gate is not the picture's own record`,
    );
    assert.ok(!/displayed=\{isDisplayed\(/.test(source), `${path}: still applies a folder gate`);
  }
  for (const path of FORWARDERS) {
    const source = read(path);
    assert.ok(!/\bdisplayed\b/.test(source), `${path}: still carries a gate it cannot decide`);
  }
});

test('no client component anywhere imports the display rule or its record', () => {
  const files = clientFiles(fileURLToPath(new URL('../src', import.meta.url)));
  assert.ok(files.length > 0, 'no client component was found to check');
  for (const path of files) {
    const source = readFileSync(path, 'utf8');
    const imported = [
      ...source.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'@\/lib\/image-display'/g),
    ]
      .flatMap((m) => m[1]!.split(','))
      .map((name) => name.trim())
      .filter(Boolean);
    for (const name of imported) {
      assert.ok(
        name.startsWith('ASSET_'),
        `${path}: a client component imports ${name} from image-display`,
      );
    }
    assert.ok(
      !source.includes('DisplayState'),
      `${path}: the display record's type reaches a client component`,
    );
  }
});

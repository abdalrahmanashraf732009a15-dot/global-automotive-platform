/**
 * The published workshop directory as data: ids unique, Arabic-named
 * rows reachable under a slug that names them, every pre-change id
 * still resolving to the same workshop, the operator searchable, and
 * the services counts drawn from the same rows the directory shows.
 *
 * Run: node --conditions=react-server --import tsx --test apps/web/tests/workshops-data.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  PRESENT_SERVICES,
  WORKSHOPS,
  WORKSHOP_ID_ALIASES,
  serviceWorkshopCounts,
  workshopById,
} from '../src/lib/workshops.ts';

test('every published workshop id is unique', () => {
  const ids = WORKSHOPS.map((w) => w.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length > 100);
});

test('Arabic-named workshops slug with their name and canonical city', () => {
  const karnak = WORKSHOPS.find((w) => w.name === 'الكرنك');
  assert.equal(karnak?.id, 'nissan-الكرنك-qena');
  const sabaa = WORKSHOPS.filter((w) => w.name === 'السبع أوتوموتيف');
  assert.deepEqual(sabaa.map((w) => w.id).sort(), [
    'nissan-السبع-أوتوموتيف-cairo',
    'nissan-السبع-أوتوموتيف-dakahlia',
  ]);
  /* No id is a bare brand or a position ordinal any more. */
  for (const w of WORKSHOPS) {
    assert.ok(!/^(nissan|kia|renault)(-\d+)?$/.test(w.id), w.id);
  }
});

test('links minted before the Arabic-aware slug still resolve', () => {
  assert.equal(workshopById('nissan')?.name, 'الكرنك');
  assert.equal(workshopById('nissan-2')?.name, 'السبع أوتوموتيف');
  assert.equal(workshopById('nissan-ifg')?.name, 'IFG');
  assert.equal(workshopById('nissan-الكرنك-qena')?.name, 'الكرنك');
  /* A copied percent-encoded Arabic slug resolves too. */
  assert.equal(workshopById(encodeURIComponent('nissan-الكرنك-qena'))?.name, 'الكرنك');
  assert.equal(workshopById('no-such-workshop'), null);
  for (const [legacy, current] of WORKSHOP_ID_ALIASES) {
    assert.equal(workshopById(legacy)?.id, current, legacy);
    assert.ok(!WORKSHOPS.some((w) => w.id === legacy), legacy);
  }
});

test('the operator is part of the directory search haystack', () => {
  const browser = readFileSync(
    new URL('../src/components/WorkshopsBrowser.tsx', import.meta.url),
    'utf8',
  );
  assert.match(browser, /w\.operator \?\? ''/);
  assert.ok(WORKSHOPS.some((w) => w.operator));
});

test('service counts come from WORKSHOPS and PRESENT_SERVICES only', () => {
  const counts = serviceWorkshopCounts();
  assert.deepEqual(counts.map((c) => c.key).sort(), [...PRESENT_SERVICES].sort());
  for (const { key, count } of counts) {
    assert.equal(count, WORKSHOPS.filter((w) => w.services.includes(key)).length, key);
    assert.ok(count > 0, key);
  }
  const page = readFileSync(
    new URL('../src/app/[locale]/services/page.tsx', import.meta.url),
    'utf8',
  );
  assert.match(page, /serviceWorkshopCounts\(\)/);
  assert.doesNotMatch(page, /data\/workshops\.json/);
});

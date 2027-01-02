/**
 * Workshop place/contact helpers: same-place city spellings merge so the
 * exact-match city filter stops hiding rows, and only a diallable number
 * becomes a tel: link.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/workshop-place.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { canonicalCity, phoneHref } from '../src/lib/workshop-place.ts';

test('same-place spellings merge, unknown values pass through', () => {
  assert.equal(canonicalCity('القاهرة'), 'Cairo');
  assert.equal(canonicalCity('Qene'), 'Qena');
  assert.equal(canonicalCity('قنا'), 'Qena');
  assert.equal(canonicalCity('Aswen'), 'Aswan');
  assert.equal(canonicalCity('South Sainai'), 'South Sinai');
  assert.equal(canonicalCity('Cairo'), 'Cairo');
  assert.equal(canonicalCity('Tanta'), 'Tanta');
  assert.equal(canonicalCity(null), null);
});

test('the collected rows no longer fragment one place into several cities', () => {
  const rows = JSON.parse(
    readFileSync(new URL('../src/data/workshops.json', import.meta.url), 'utf8'),
  ) as { city: string | null }[];
  const cities = new Set(rows.map((r) => canonicalCity(r.city)).filter(Boolean));
  for (const gone of ['القاهرة', 'Qene', 'قنا', 'السويس', 'الغردقة', 'Aswen', 'Assuit']) {
    assert.ok(!cities.has(gone), gone);
  }
  assert.equal(rows.filter((r) => canonicalCity(r.city) === 'Cairo').length, 35);
});

test('only a diallable E.164 number becomes a tel: href', () => {
  assert.equal(phoneHref('+201203004904'), 'tel:+201203004904');
  assert.equal(phoneHref('+20 120 300 4904'), 'tel:+201203004904');
  /* Two numbers glued into 23 digits: shown as text, never a dead link. */
  assert.equal(phoneHref('+2022623470001111080888'), null);
  assert.equal(phoneHref('01203004904'), null);
  assert.equal(phoneHref(null), null);
  assert.equal(phoneHref(''), null);
});

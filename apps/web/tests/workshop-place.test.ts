/**
 * Workshop place/contact helpers: same-place city spellings merge so the
 * exact-match city/governorate filter stops hiding rows, every place
 * reads and searches in Arabic beside its English filter value, and only
 * a diallable number becomes a tel: link.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/workshop-place.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  canonicalCity,
  phoneHref,
  placeLabel,
  placeSearchTerms,
} from '../src/lib/workshop-place.ts';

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

test('a place reads and searches in Arabic beside its English filter value', () => {
  assert.equal(placeLabel('Cairo', 'ar'), 'القاهرة');
  assert.equal(placeLabel('Cairo', 'en'), 'Cairo');
  /* City and governorate stay separate values: طنطا is not folded into
     الغربية, and neither value is split or dropped. */
  assert.equal(placeLabel('Tanta', 'ar'), 'طنطا');
  assert.equal(placeLabel('Gharbia', 'ar'), 'الغربية');
  assert.equal(placeLabel('Mansoura', 'ar'), 'المنصورة');
  assert.equal(placeLabel('Dakahlia', 'ar'), 'الدقهلية');
  assert.equal(placeLabel('Nowhere', 'ar'), 'Nowhere');
  assert.equal(placeLabel(null, 'ar'), null);
  assert.deepEqual(placeSearchTerms('Cairo'), ['Cairo', 'القاهرة']);
  assert.deepEqual(placeSearchTerms('Gharbia'), ['Gharbia', 'الغربية']);
  assert.deepEqual(placeSearchTerms('Nowhere'), ['Nowhere']);
  assert.deepEqual(placeSearchTerms(null), []);
});

test('every collected place value has an Arabic name, cities and governorates alike', () => {
  const rows = JSON.parse(
    readFileSync(new URL('../src/data/workshops.json', import.meta.url), 'utf8'),
  ) as { city: string | null }[];
  const cities = new Set(rows.map((r) => canonicalCity(r.city)).filter(Boolean));
  for (const city of cities) {
    assert.notEqual(placeLabel(city, 'ar'), city, city as string);
    assert.equal(placeSearchTerms(city).length, 2, city as string);
  }
  /* Both halves of each city/governorate pair survive as filter values. */
  for (const kept of ['Tanta', 'Gharbia', 'Mansoura', 'Dakahlia', 'Hurghada', 'Red Sea']) {
    assert.ok(cities.has(kept), kept);
  }
});

test('the filter and the body-and-paint category say what the rows state', () => {
  const ar = JSON.parse(readFileSync(new URL('../messages/ar.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../messages/en.json', import.meta.url), 'utf8'));
  assert.equal(ar.pages.workshops.city, 'المدينة/المحافظة');
  assert.equal(en.pages.workshops.city, 'City / governorate');
  assert.equal(ar.pages.workshops.anyCity, 'كل المدن/المحافظات');
  assert.equal(en.pages.workshops.anyCity, 'Any city / governorate');
  /* The key stays exterior_styling; only its label changes, because every
     row carrying it states Body & Paint and nothing about styling. */
  assert.equal(ar.pages.workshops.service.exterior_styling, 'سمكرة ودهان');
  assert.equal(en.pages.workshops.service.exterior_styling, 'Body & paint');
  const rows = JSON.parse(
    readFileSync(new URL('../src/data/workshops.json', import.meta.url), 'utf8'),
  ) as { services: Record<string, boolean> | null; services_stated: string[] | null }[];
  const bodyPaint = rows.filter((r) => r.services?.exterior_styling);
  assert.equal(bodyPaint.length, 10);
  for (const row of bodyPaint) {
    assert.ok((row.services_stated ?? []).includes('Body & Paint'));
  }
});

test('only a diallable number becomes a tel: href', () => {
  /* Egyptian mobile: +20 and 10 digits. Landline: +20 and 9. */
  assert.equal(phoneHref('+201203004904'), 'tel:+201203004904');
  assert.equal(phoneHref('+20 120 300 4904'), 'tel:+201203004904');
  assert.equal(phoneHref('+20233838204'), 'tel:+20233838204');
  /* 13 digits in all — 11 after +20 — is no Egyptian line: plain text
     until the source is re-verified, never a dead call link. */
  assert.equal(phoneHref('+2020235393061'), null);
  /* Too few digits after +20 is not a line either. */
  assert.equal(phoneHref('+2012030049'), null);
  /* Two numbers glued into 22 digits: shown as text, never a dead link. */
  assert.equal(phoneHref('+2022623470001111080888'), null);
  /* Another country code keeps the plain E.164 shape. */
  assert.equal(phoneHref('+442071234567'), 'tel:+442071234567');
  assert.equal(phoneHref('01203004904'), null);
  assert.equal(phoneHref(null), null);
  assert.equal(phoneHref(''), null);
});

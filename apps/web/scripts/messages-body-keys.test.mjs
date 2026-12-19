// Every body type the catalogue can show has a label in both locales.
//
// Why this exists. The car page and the catalogue filter render the body pill as
// `ui(`body_${body_type}`)`. A row whose body_type has no message key does not
// fall back to the raw value: next-intl throws MISSING_MESSAGE, the page breaks,
// and the only place it surfaced was the Admin console e2e run (ui.body_mpv, ar
// and en) after nine MPVs entered the pass data. The values live in three places
// - the pass rows the car page reads, their canonical form, and the seed's
// bodyStyle - so the test reads all three rather than a hand-kept list that the
// next batch of cars would outgrow.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const read = (p) => JSON.parse(readFileSync(here(p), 'utf8'));

const pass = read('../src/data/cars-pass.json');
const rows = pass.cars ?? pass;
const seed = read('../../../packages/db/seed/vehicles.json');

const bodyTypes = new Set();
for (const row of rows) {
  for (const field of ['body_type', 'body_type_canonical']) {
    const v = row[field];
    if (typeof v === 'string' && v.trim()) bodyTypes.add(v.trim().toLowerCase());
  }
}
for (const v of seed.vehicles) {
  const style = v?.model?.bodyStyle;
  if (typeof style === 'string' && style.trim()) bodyTypes.add(style.trim().toLowerCase());
}

const ar = read('../messages/ar.json').ui;
const en = read('../messages/en.json').ui;

test('the catalogue has body types to check', () => {
  assert.ok(bodyTypes.size >= 4, `only ${bodyTypes.size} body types found`);
});

test('every body type in the data has a label in ar and en', () => {
  const missing = [];
  for (const v of [...bodyTypes].sort()) {
    if (typeof ar[`body_${v}`] !== 'string') missing.push(`ar: body_${v}`);
    if (typeof en[`body_${v}`] !== 'string') missing.push(`en: body_${v}`);
  }
  assert.deepEqual(missing, [], `body types with no label: ${missing.join(', ')}`);
});

test('the two locales carry the same body labels', () => {
  const keys = (m) =>
    Object.keys(m)
      .filter((k) => k.startsWith('body_'))
      .sort();
  assert.deepEqual(keys(ar), keys(en), 'ar and en disagree on which body labels exist');
});

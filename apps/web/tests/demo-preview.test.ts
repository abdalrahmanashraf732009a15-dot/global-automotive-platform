/**
 * Demo preview isolation: off by default, never in production, ten
 * sample parts per basic type, filters working on the sample.
 * Run: node --conditions=react-server --import tsx --test tests/demo-preview.test.ts
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEMO_OFFERS,
  DEMO_PART_TYPE_CODES,
  demoPreviewEnabled,
  filterDemoOffers,
} from '../src/lib/demo-preview.ts';

test('demo preview is off by default and hard-off in production', () => {
  assert.equal(demoPreviewEnabled({}), false);
  assert.equal(demoPreviewEnabled({ VISION_DEMO_PREVIEW: 'open' }), true);
  assert.equal(
    demoPreviewEnabled({ VISION_DEMO_PREVIEW: 'open', VERCEL_ENV: 'production' }),
    false,
  );
  assert.equal(demoPreviewEnabled({ VISION_DEMO_PREVIEW: 'open', GAP_PHASE: 'public' }), false);
  assert.equal(demoPreviewEnabled({ VISION_DEMO_PREVIEW: 'open', GAP_PHASE: 'private' }), true);
});

test('ten different sample parts for every basic type', () => {
  assert.equal(DEMO_OFFERS.length, DEMO_PART_TYPE_CODES.length * 10);
  for (const code of DEMO_PART_TYPE_CODES) {
    const rows = DEMO_OFFERS.filter((offer) => offer.typeCode === code);
    assert.equal(rows.length, 10, code);
    assert.equal(new Set(rows.map((r) => r.id)).size, 10, code);
  }
});

test('filters work on the sample', () => {
  const typeNames = Object.fromEntries(DEMO_PART_TYPE_CODES.map((c) => [c, [c]]));
  const cityNames = { demoCityCairo: 'Cairo' };
  assert.equal(filterDemoOffers({ type: 'brake-pad' }, typeNames, cityNames).length, 10);
  assert.ok(
    filterDemoOffers({ type: 'brake-pad', condition: 'used' }, typeNames, cityNames).every(
      (o) => o.condition === 'used',
    ),
  );
  assert.ok(
    filterDemoOffers({ carBrand: 'Toyota', year: 2018 }, typeNames, cityNames).every(
      (o) => o.carBrand === 'Toyota' && o.yearFrom <= 2018 && o.yearTo >= 2018,
    ),
  );
  assert.equal(filterDemoOffers({ q: 'no-such-thing' }, typeNames, cityNames).length, 0);
});

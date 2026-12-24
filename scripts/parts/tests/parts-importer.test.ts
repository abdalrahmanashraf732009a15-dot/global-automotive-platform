import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CATEGORIES } from '../categories.js';
import { normalisePart, slugify, validateFeed, type FeedPart } from '../parts-importer.js';

const good: FeedPart = {
  sku: 'SKU-1',
  name: 'Front brake pad set',
  brand: 'Bosch',
  category: CATEGORIES[0]!.code,
  priceAmount: 1850,
  currency: 'EGP',
  sourceKey: 'wikipedia-en',
  sourceUrl: 'https://en.wikipedia.org/wiki/Brake_pad',
  fetchedAt: '2026-12-15',
};

describe('the parts importer', () => {
  it('normalises a row that has everything', () => {
    const row = normalisePart(good);
    assert.equal(row.sku, 'SKU-1');
    assert.equal(row.priceAmount, 1850);
    assert.equal(row.currency, 'EGP');
    assert.equal(row.sourceKey, 'wikipedia-en');
    assert.equal(row.slug, slugify('Bosch-Front brake pad set-SKU-1'));
  });

  it('refuses a category that is not one of the seeded hundred', () => {
    assert.throws(
      () => normalisePart({ ...good, category: 'flux-capacitors' }),
      /not one of the seeded 100/,
    );
  });

  it('refuses a price with no currency, and a currency with no price is simply null', () => {
    assert.throws(() => normalisePart({ ...good, currency: undefined }), /three-letter currency/);
    const noPrice = normalisePart({ ...good, priceAmount: undefined, currency: undefined });
    assert.equal(noPrice.priceAmount, null);
    assert.equal(noPrice.currency, null);
  });

  it('refuses a zero or negative price', () => {
    assert.throws(() => normalisePart({ ...good, priceAmount: 0 }), /positive amount/);
    assert.throws(() => normalisePart({ ...good, priceAmount: -5 }), /positive amount/);
  });

  it('refuses a row with no source, no fetch day or a relative url', () => {
    assert.throws(() => normalisePart({ ...good, sourceUrl: '' }), /no source url/);
    assert.throws(() => normalisePart({ ...good, fetchedAt: '2026-02-30' }), /real YYYY-MM-DD/);
    assert.throws(() => normalisePart({ ...good, sourceUrl: '/parts/brake' }), /must be http/);
  });

  it('refuses the same sku twice in one feed, and keeps the first', () => {
    const report = validateFeed([good, { ...good, name: 'Other name' }]);
    assert.equal(report.ok, false);
    assert.equal(report.accepted.length, 1);
    assert.ok(report.refused.some((row) => row.reason.includes('twice')));
  });

  it('slugifies without leaving punctuation or accents behind', () => {
    assert.equal(slugify('Brembo "GT" kit / 4-piston'), 'brembo-gt-kit-4-piston');
  });
});

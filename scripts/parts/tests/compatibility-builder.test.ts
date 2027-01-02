import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { normaliseClaim, validateClaims, type FitmentClaim } from '../compatibility-builder.js';

const claim: FitmentClaim = {
  sku: 'SKU-1',
  brand: 'Toyota',
  model: 'Corolla',
  generation: 'E210',
  sourceKey: 'wikipedia-en',
  sourceUrl: 'https://en.wikipedia.org/wiki/Brake_pad',
  fetchedAt: '2026-12-15',
};

describe('the compatibility builder', () => {
  it('normalises a generation-wide claim', () => {
    const row = normaliseClaim(claim);
    assert.equal(row.generation, 'E210');
    assert.equal(row.modelYear, null);
  });

  it('refuses a model-year claim instead of widening it to the generation', () => {
    assert.throws(() => normaliseClaim({ ...claim, modelYear: 2022 }), /model-year claim/);
  });

  it('every claim it normalises is reference-only until a reviewer verifies it', () => {
    assert.equal(normaliseClaim(claim).isReferenceOnly, true);
    const report = validateClaims([claim]);
    assert.equal(report.accepted[0]?.isReferenceOnly, true);
  });

  it('refuses a claim that fits nothing in particular', () => {
    assert.throws(
      () => normaliseClaim({ ...claim, generation: undefined, modelYear: undefined }),
      /fits nothing in particular/,
    );
  });

  it('refuses any model year, valid or not, at generation scope', () => {
    for (const modelYear of [1880, 2022, 2099]) {
      assert.throws(() => normaliseClaim({ ...claim, modelYear }), /model-year claim/);
    }
  });

  it('refuses a trim claim instead of widening it to the generation', () => {
    assert.throws(() => normaliseClaim({ ...claim, trim: 'Sport' }), /trim-specific/);
  });

  it('refuses a claim with no source page', () => {
    assert.throws(() => normaliseClaim({ ...claim, sourceUrl: '' }), /no source url/);
  });

  it('refuses the same fitment twice in one batch', () => {
    const report = validateClaims([claim, { ...claim, note: 'second copy' }]);
    assert.equal(report.ok, false);
    assert.equal(report.accepted.length, 1);
    assert.ok(report.refused.some((row) => row.reason.includes('twice')));
  });
});

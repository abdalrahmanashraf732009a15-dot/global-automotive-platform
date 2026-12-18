import assert from 'node:assert/strict';
import test from 'node:test';
import { IncompleteGateInput, toGateInput } from './gate-input.mjs';
import { evaluate } from './gate.mjs';
import { blockedBrand } from './brand.mjs';

/**
 * Order 083, item 6: the gate is only as good as its input, and its input was empty.
 *
 * These tests are the negative ones the order asks for — a blocked brand, a licence the
 * policy refuses, and a row with no visual review — plus the mapping that makes a complete
 * row reach the gate at all.
 */

const CC0 = {
  slug: 'cc0',
  label: 'CC0',
  url: 'https://creativecommons.org/publicdomain/zero/1.0/',
};

const inspection = {
  meshCount: 12,
  materialCount: 6,
  imageCount: 4,
  emptyPrimitives: 0,
  animations: 0,
  ok: true,
  sha256: 'a'.repeat(64),
  hasInterior: true,
  triangles: 180000,
  watermarks: [],
};

const review = {
  watermark: 'clear',
  mesh: 'clean',
  interior: 'present',
  stock: 'stock',
  realistic: 'realistic',
  sha256: 'a'.repeat(64),
};

const row = (over = {}) => ({
  id: 'peugeot-206--single',
  name: '2000 Peugeot 206',
  tags: ['road car', 'hatchback', 'peugeot'],
  description: 'A stock 2000 Peugeot 206, read from the catalogue page',
  viewCount: 6000,
  staffPicked: false,
  genericBody: false,
  source: { author: 'tonielpro520', url: 'https://sketchfab.com/models/x' },
  licence: 'CC Attribution',
  licenceType: 'cc-by',
  license_url: 'https://creativecommons.org/licenses/by/4.0/',
  modelYear: 2000,
  inspection,
  review,
  ...over,
});

test('a complete row reaches the gate with every field it reads, and is judged on the ratio', () => {
  const input = toGateInput(row());
  assert.equal(input.metadata.title, '2000 Peugeot 206');
  assert.deepEqual(input.metadata.tags, ['road car', 'hatchback', 'peugeot']);
  assert.equal(input.metadata.author, 'tonielpro520');
  assert.equal(input.licence.slug, 'cc-by');
  assert.equal(input.licence.url, 'https://creativecommons.org/licenses/by/4.0/');
  const verdict = evaluate(input);
  /* Order 084, decision 1: the gate judges the ratio of what was measured, and reports the
     absolute beside it. This row earns 51 of 80 measurable — 64% — so it is short of 70%. */
  /* Measured: licence, geometry, metadata, interior and source trust — 84 of 94, 89%
     coverage. Brand risk is neutral here (a named marque), so it is out of both sides. */
  assert.equal(verdict.normalized, 85);
  assert.equal(verdict.measuredWeight, 84);
  assert.equal(verdict.absolute, 71);
  assert.equal(verdict.coverage, 0.894);
  assert.equal(verdict.studioTier, 'full');
  assert.equal(verdict.status, 'accepted');
});

test('a row with no visual review never reaches the gate', () => {
  assert.throws(
    () => toGateInput(row({ review: undefined })),
    (error) => error instanceof IncompleteGateInput && /review/.test(error.message),
  );
});

test('a row with no source url never reaches the gate', () => {
  assert.throws(
    () => toGateInput(row({ source: { author: 'tonielpro520' } })),
    (error) => error instanceof IncompleteGateInput && /metadata\.sourceUrl/.test(error.message),
  );
});

test('a row with no tags or description never reaches the gate', () => {
  assert.throws(
    () => toGateInput(row({ tags: undefined, description: undefined })),
    (error) =>
      error instanceof IncompleteGateInput &&
      error.missing.includes('metadata.tags') &&
      error.missing.includes('metadata.description'),
  );
});

test('a row with a licence string and no type or url never reaches the gate', () => {
  assert.throws(
    () => toGateInput(row({ licenceType: undefined, license_url: undefined })),
    (error) => error instanceof IncompleteGateInput && /licence\.url/.test(error.message),
  );
});

/* Decision 064 lifted the one brand the block-list carried, so the list is empty and no
   real marque is refused today. What is still worth proving is the mechanism: the rule
   reads the *mapped* title, which is the field that used to be empty. */
test('a brand rule reads the mapped title, not a title the row does not have', () => {
  const rules = [{ id: 'mercedes', pattern: /mercedes/i }];
  const mapped = toGateInput(row({ name: 'Mercedes-Benz GLS' }));
  const hit = blockedBrand(mapped.metadata, rules);
  assert.equal(hit.blocked, true);
  assert.equal(hit.where, 'title');
  assert.equal(blockedBrand({ title: '', tags: [], description: '' }, rules).blocked, false);
});

test('a licence the 3D policy refuses is refused', () => {
  const input = toGateInput(
    row({
      licence: 'CC Attribution-NonCommercial',
      licenceType: 'cc-by-nc',
      license_url: 'https://creativecommons.org/licenses/by-nc/4.0/',
    }),
  );
  const verdict = evaluate(input);
  assert.equal(verdict.status, 'rejected');
  assert.ok(verdict.reasons.some((r) => r.code === 'licence'));
});

test('an unmeasured component leaves the denominator instead of scoring zero', () => {
  const input = toGateInput(
    row({ likeCount: undefined, viewCount: undefined, staffPicked: undefined, genericBody: false }),
  );
  const verdict = evaluate(input);
  /* Licence 14 + geometry 20 + metadata 15 + brandRisk 10 are measurable; source trust is not,
     so the weight is 59 of 94 — 63% coverage, below the 70% floor. The row is not rejected: it
     was not measured enough to judge, and the status says that instead. */
  assert.equal(verdict.measuredWeight, 69);
  assert.equal(verdict.coverage, 0.734);
  assert.equal(verdict.normalized, 100);
  assert.ok(
    verdict.unmeasured.some((u) => u.startsWith('sourceTrust')),
    `source trust must be named as unmeasured: ${JSON.stringify(verdict.unmeasured)}`,
  );
  assert.ok(!verdict.reasons.some((r) => r.code === 'insufficient-data'));
});

test('a row that did measure its source is refused for its score when the score is short', () => {
  /* A body over the triangle ceiling earns 12 of the 20 geometry points, which is enough to
     fall below 70% once everything is measured. */
  const input = toGateInput(
    row({
      likeCount: 0,
      viewCount: 0,
      staffPicked: false,
      genericBody: false,
      /* Over the triangle ceiling and no interior: 41 of the 84 measurable. */
      inspection: { ...inspection, triangles: 400000, hasInterior: false },
    }),
  );
  const verdict = evaluate(input);
  assert.equal(verdict.status, 'rejected');
  assert.ok(
    verdict.reasons.some((r) => r.code === 'score'),
    `expected a score refusal, got ${JSON.stringify(verdict.reasons)}`,
  );
  assert.ok(!verdict.reasons.some((r) => r.code === 'score-unmeasured'));
});

test('a row whose review says the car is modified is refused', () => {
  const input = toGateInput(row({ review: { ...review, stock: 'modified' } }));
  const verdict = evaluate(input);
  assert.equal(verdict.status, 'rejected');
  assert.ok(verdict.reasons.some((r) => r.code === 'stock'));
});

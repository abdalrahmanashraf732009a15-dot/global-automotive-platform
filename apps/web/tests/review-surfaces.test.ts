/**
 * Review-only surfaces (META-016 section 5).
 *
 * A surface the product keeps switched off - the dealer directory today - can be
 * opened for one review deployment by naming it in GAP_REVIEW_SURFACES. These
 * cases pin the boundary: the list opens a surface in a review deployment, and it
 * cannot open one in production.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/review-surfaces.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isOn, reviewSurfaces } from '../src/lib/features.ts';

test('without the variable nothing is opened', () => {
  assert.equal(reviewSurfaces({}).size, 0);
  assert.equal(isOn('DEALERS', {}), false);
});

test('a named surface is opened for that deployment', () => {
  assert.deepEqual([...reviewSurfaces({ GAP_REVIEW_SURFACES: 'DEALERS' })], ['DEALERS']);
  assert.equal(isOn('DEALERS', { GAP_REVIEW_SURFACES: 'dealers' }), true);
});

test('a surface the product already serves stays on', () => {
  assert.equal(isOn('WORKSHOPS', {}), true);
});

test('a production build ignores the list', () => {
  const env = { GAP_REVIEW_SURFACES: 'DEALERS', GAP_PHASE: 'public' };
  assert.equal(isOn('DEALERS', env), false);
  const vercel = { GAP_REVIEW_SURFACES: 'DEALERS', VERCEL_ENV: 'production' };
  assert.equal(isOn('DEALERS', vercel), false);
});

test('the list is read as names, not as a substring', () => {
  assert.equal(isOn('DEALERS', { GAP_REVIEW_SURFACES: 'STORE,DEALERS' }), true);
  assert.equal(isOn('DEALERS', { GAP_REVIEW_SURFACES: 'DEALERSX' }), false);
});

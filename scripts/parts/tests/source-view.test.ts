/**
 * The three source states (META-016 section 5).
 *
 * Allowed, blocked and missing are different facts and must not be able to render
 * alike. These cases are synthetic on purpose: no database, no network, just the
 * rule.
 *
 * Run: node --import tsx --test scripts/parts/tests/source-view.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sourceView } from '../../../apps/api/src/parts/source-view.ts';

const ALLOWED = 'NGK Spark Plug & Glow Plug Catalogue 2026-2027 (Niterra)';
const read = new Date('2026-12-27T00:00:00.000Z');

test('an allowed source shows its name, link and date', () => {
  const v = sourceView(ALLOWED, ALLOWED, 'https://example.test/catalogue', read);
  assert.deepEqual(v, {
    state: 'shown',
    name: ALLOWED,
    url: 'https://example.test/catalogue',
    fetchedAt: '2026-12-27T00:00:00.000Z',
  });
});

test('a blocked source shows nothing at all, not even the date', () => {
  const v = sourceView(null, 'Some Vendor Price List 2026', 'https://vendor.test/x', read);
  assert.deepEqual(v, { state: 'blocked', name: null, url: null, fetchedAt: null });
});

test('a row with no source is missing, not blocked', () => {
  const v = sourceView(null, null, null, null);
  assert.deepEqual(v, { state: 'missing', name: null, url: null, fetchedAt: null });
});

test('a link never travels without its name', () => {
  const v = sourceView(null, 'Registered But Not Showable (test fixture)', 'https://x.test', read);
  assert.equal(v.state, 'blocked');
  assert.equal(v.url, null);
  assert.equal(v.fetchedAt, null);
});

test('an allowed source with no recorded link still says it is shown', () => {
  const v = sourceView(ALLOWED, ALLOWED, null, null);
  assert.equal(v.state, 'shown');
  assert.equal(v.url, null);
  assert.equal(v.fetchedAt, null);
});

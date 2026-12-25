// The car page's "one source" badge: exactly one recorded document, and a live status.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import test from 'node:test';
import { sourceBadgeKey } from '../src/lib/source-badge.ts';

test('one recorded source on a live record prints the badge', () => {
  for (const status of ['unverified', 'in_review', 'verified']) {
    assert.equal(sourceBadgeKey(1, status), 'oneSource', status);
  }
});

test('no recorded source prints nothing', () => {
  assert.equal(sourceBadgeKey(0, 'verified'), null);
});

test('two or more recorded sources print nothing', () => {
  assert.equal(sourceBadgeKey(2, 'verified'), null);
  assert.equal(sourceBadgeKey(4, 'unverified'), null);
});

test('a rejected record prints nothing, even with one source', () => {
  assert.equal(sourceBadgeKey(1, 'rejected'), null);
});

test('a deprecated record prints nothing, even with one source', () => {
  assert.equal(sourceBadgeKey(1, 'deprecated'), null);
});

test('a record that states no status prints nothing', () => {
  assert.equal(sourceBadgeKey(1, undefined), null);
  assert.equal(sourceBadgeKey(1, null), null);
  assert.equal(sourceBadgeKey(1, ''), null);
});

test('a status the badge does not know prints nothing', () => {
  assert.equal(sourceBadgeKey(1, 'pending'), null);
  assert.equal(sourceBadgeKey(1, 'VERIFIED'), null);
});

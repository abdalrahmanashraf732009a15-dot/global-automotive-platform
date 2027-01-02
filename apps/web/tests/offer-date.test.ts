import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatValidDate, validDate } from '../src/lib/offer-date.ts';

test('malformed offer dates read as absent, never Invalid Date/NaN', () => {
  assert.equal(validDate('not-a-date'), null);
  assert.equal(validDate(''), null);
  assert.equal(validDate(null), null);
  assert.equal(validDate(42), null);
  assert.equal(formatValidDate('garbage', 'ar'), null);
  assert.ok(validDate('2027-01-02T00:00:00Z'));
  assert.ok(formatValidDate('2027-01-02T00:00:00Z', 'en'));
});

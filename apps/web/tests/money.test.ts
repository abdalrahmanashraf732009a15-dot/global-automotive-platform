import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPriceAmount } from '../src/lib/money.ts';

test('price amounts get thousands separators in both locales', () => {
  assert.equal(formatPriceAmount('1450000.00', 'en'), '1,450,000');
  assert.match(formatPriceAmount('1450000.50', 'ar'), /١٬٤٥٠٬٠٠٠/);
  assert.equal(formatPriceAmount('not-a-price', 'en'), 'not-a-price');
});

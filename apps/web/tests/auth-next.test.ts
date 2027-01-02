import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeNext } from '../src/lib/auth-next.ts';

test('safeNext keeps only same-locale site paths', () => {
  assert.equal(safeNext('/ar/cars', 'ar'), '/ar/cars');
  assert.equal(safeNext('/en/cars', 'ar'), '/ar/account');
  assert.equal(safeNext('//example.test/ar/cars', 'ar'), '/ar/account');
  assert.equal(safeNext('https://example.test/ar/cars', 'ar'), '/ar/account');
  assert.equal(safeNext(null, 'en'), '/en/account');
});

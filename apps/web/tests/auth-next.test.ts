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

test('safeNext never lands back on an auth page', () => {
  assert.equal(safeNext('/ar/sign-in', 'ar'), '/ar/account');
  assert.equal(safeNext('/ar/sign-up?next=/ar/cars', 'ar'), '/ar/account');
  assert.equal(safeNext('/en/login', 'en'), '/en/account');
  assert.equal(safeNext('/ar/cars?next=/ar/sign-in', 'ar'), '/ar/cars?next=/ar/sign-in');
});

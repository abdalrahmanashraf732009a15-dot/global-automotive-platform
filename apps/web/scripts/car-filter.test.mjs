// Unit tests for the ?make= filter behind the cars list.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import test from 'node:test';
import { filterByMake, normalizeMarket } from '../src/lib/car-filter.ts';

const cars = [
  { id: '1', make: 'Honda', model: 'Civic' },
  { id: '2', make: 'Toyota', model: 'Corolla' },
  { id: '3', make: 'Honda', model: 'Accord' },
];

test('no filter means every car', () => {
  assert.deepEqual(
    filterByMake(cars, null).map((c) => c.id),
    ['1', '2', '3'],
  );
  assert.deepEqual(
    filterByMake(cars, '').map((c) => c.id),
    ['1', '2', '3'],
  );
});

test('a make keeps only that make, case-insensitively on the vehicle side', () => {
  assert.deepEqual(
    filterByMake(cars, 'honda').map((c) => c.id),
    ['1', '3'],
  );
});

test('a make with no cars is an empty list, not every car', () => {
  assert.deepEqual(filterByMake(cars, 'ferrari'), []);
});

test('the input array is not mutated', () => {
  const before = cars.map((c) => c.id);
  filterByMake(cars, 'honda');
  assert.deepEqual(
    cars.map((c) => c.id),
    before,
  );
});

test('a documented market code is accepted in any case and with padding', () => {
  assert.equal(normalizeMarket('EG'), 'EG');
  assert.equal(normalizeMarket('eg'), 'EG');
  assert.equal(normalizeMarket('eG'), 'EG');
  assert.equal(normalizeMarket(' eg '), 'EG');
  assert.equal(normalizeMarket('sa'), 'SA');
  assert.equal(normalizeMarket('Ae'), 'AE');
  assert.equal(normalizeMarket('om'), 'OM');
});

test('a value that is not a documented market code is not a filter', () => {
  assert.equal(normalizeMarket('xx'), undefined);
  assert.equal(normalizeMarket(undefined), undefined);
  assert.equal(normalizeMarket(''), undefined);
  assert.equal(normalizeMarket('   '), undefined);
  assert.equal(normalizeMarket('all'), undefined);
  assert.equal(normalizeMarket('EGY'), undefined);
});

test('a lower-case ?market= value still finds that market\u2019s cars', () => {
  const rows = [
    { id: '1', market: 'EG' },
    { id: '2', market: 'SA' },
  ];
  const code = normalizeMarket('eg');
  assert.deepEqual(
    rows.filter((r) => normalizeMarket(r.market) === code).map((r) => r.id),
    ['1'],
  );
});

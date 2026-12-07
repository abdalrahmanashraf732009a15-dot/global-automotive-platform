// Unit tests for the ?make= filter behind the cars list.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import test from 'node:test';
import { filterByMake } from '../src/lib/car-filter.ts';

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

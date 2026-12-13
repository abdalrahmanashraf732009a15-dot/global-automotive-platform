import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_YEARS,
  TARGET_BRANDS,
  emptyCounts,
  normalizeMake,
  parseYears,
  slugify,
} from './ingest-nhtsa.js';

test('slugs are lower case, hyphenated and trimmed', () => {
  assert.equal(slugify('Mercedes-Benz'), 'mercedes-benz');
  assert.equal(slugify('X5 SDRIVE40I'), 'x5-sdrive40i');
  assert.equal(slugify('  3 Series  '), '3-series');
  assert.equal(slugify('CR-V'), 'cr-v');
});

test('makes are compared with their punctuation removed', () => {
  assert.equal(normalizeMake('Mercedes-Benz'), 'MERCEDESBENZ');
  assert.equal(normalizeMake('MERCEDES BENZ'), 'MERCEDESBENZ');
});

test('the target list is exactly the ten ordered brands', () => {
  assert.deepEqual(
    TARGET_BRANDS.map((brand) => brand.name),
    [
      'BMW',
      'Mercedes-Benz',
      'Audi',
      'Toyota',
      'Honda',
      'Nissan',
      'Hyundai',
      'Kia',
      'Chevrolet',
      'Lexus',
    ],
  );
  assert.equal(new Set(TARGET_BRANDS.map((brand) => brand.slug)).size, 10);
});

test('years default and parse, and nonsense is refused', () => {
  assert.deepEqual(parseYears(undefined), DEFAULT_YEARS);
  assert.deepEqual(parseYears('2023, 2024'), [2023, 2024]);
  assert.throws(() => parseYears('nineteen'), /at least one year/);
});

test('counters start at zero for the three tables the pipeline writes', () => {
  const counts = emptyCounts();
  assert.equal(counts.total_created, 0);
  assert.deepEqual(Object.keys(counts.by_table).sort(), [
    'brands',
    'manufacturers',
    'vehicle_models',
  ]);
});

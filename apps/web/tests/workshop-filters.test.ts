/**
 * The workshops directory's URL state: filters round-trip through the
 * address (shareable, back-button friendly), and an unknown filter value
 * is reported by name instead of silently dropped into an unfiltered list.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/workshop-filters.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EMPTY_WORKSHOP_FILTERS,
  parseWorkshopFilters,
  parseWorkshopSearch,
  workshopFiltersQuery,
} from '../src/lib/workshop-filters.ts';
import type { ServiceKey } from '../src/lib/workshops.ts';

const VALID = {
  services: ['mechanical_maintenance', 'electrical_diagnostic', 'ac_cooling'] as ServiceKey[],
  cities: ['Cairo', 'Giza'],
  brands: ['Toyota', 'Hyundai'],
};

test('an empty address is the empty filter set, and serializes empty', () => {
  const parsed = parseWorkshopFilters({}, VALID);
  assert.deepEqual(parsed.filters, EMPTY_WORKSHOP_FILTERS);
  assert.deepEqual(parsed.invalid, []);
  assert.equal(workshopFiltersQuery(parsed.filters, parsed.invalid), '');
});

test('the services page link shape (?service=) still parses', () => {
  const parsed = parseWorkshopFilters({ service: 'mechanical_maintenance' }, VALID);
  assert.deepEqual(parsed.filters.services, ['mechanical_maintenance']);
  assert.deepEqual(parsed.invalid, []);
});

test('every filter round-trips through the query string', () => {
  const filters = {
    city: 'Cairo',
    brand: 'Toyota',
    query: 'القاهرة تويوتا',
    services: ['mechanical_maintenance', 'ac_cooling'] as ServiceKey[],
    page: 3,
  };
  const qs = workshopFiltersQuery(filters);
  const back = parseWorkshopSearch(`?${qs}`, VALID);
  assert.deepEqual(back.filters, filters);
  assert.deepEqual(back.invalid, []);
});

test('repeated and comma-joined services both parse, without duplicates', () => {
  const parsed = parseWorkshopFilters(
    { service: ['mechanical_maintenance,ac_cooling', 'ac_cooling'] },
    VALID,
  );
  assert.deepEqual(parsed.filters.services, ['mechanical_maintenance', 'ac_cooling']);
});

test('an unknown service is reported, never silently dropped', () => {
  const parsed = parseWorkshopFilters({ service: 'warp_drive' }, VALID);
  assert.deepEqual(parsed.filters.services, []);
  assert.deepEqual(parsed.invalid, [{ field: 'service', value: 'warp_drive' }]);
  /* Sharing the link reproduces the same notice, not a healed list. */
  assert.equal(workshopFiltersQuery(parsed.filters, parsed.invalid), 'service=warp_drive');
});

test('a known category with no rows yet is a real filter, not invalid', () => {
  const parsed = parseWorkshopFilters({ service: 'electrical_diagnostic' }, VALID);
  assert.deepEqual(parsed.filters.services, ['electrical_diagnostic']);
  assert.deepEqual(parsed.invalid, []);
});

test('unknown city and brand are reported and do not filter', () => {
  const parsed = parseWorkshopFilters({ city: 'Atlantis', brand: 'Nope' }, VALID);
  assert.equal(parsed.filters.city, '');
  assert.equal(parsed.filters.brand, '');
  assert.deepEqual(parsed.invalid, [
    { field: 'city', value: 'Atlantis' },
    { field: 'brand', value: 'Nope' },
  ]);
});

test('page reads whole and clamps; junk is page one', () => {
  assert.equal(parseWorkshopFilters({ page: '2' }, VALID).filters.page, 2);
  assert.equal(parseWorkshopFilters({ page: '2x' }, VALID).filters.page, 1);
  assert.equal(parseWorkshopFilters({ page: '0' }, VALID).filters.page, 1);
  assert.equal(parseWorkshopFilters({ page: '999999' }, VALID).filters.page, 10_000);
  assert.ok(!workshopFiltersQuery(EMPTY_WORKSHOP_FILTERS).includes('page='));
});

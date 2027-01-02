/**
 * The workshops directory's URL state: filters round-trip through the
 * address (shareable, back-button friendly), and an unknown filter value
 * is reported by name instead of silently dropped into an unfiltered list.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/workshop-filters.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  EMPTY_WORKSHOP_FILTERS,
  canonicalWorkshopPageQuery,
  normalizeWorkshopPage,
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

test('page normalization: only a plain digit run is a page', () => {
  assert.equal(normalizeWorkshopPage(undefined), 1);
  assert.equal(normalizeWorkshopPage(''), 1);
  assert.equal(normalizeWorkshopPage('1'), 1);
  assert.equal(normalizeWorkshopPage('002'), 2);
  assert.equal(normalizeWorkshopPage('000'), 1);
  assert.equal(normalizeWorkshopPage('-3'), 1);
  assert.equal(normalizeWorkshopPage('+2'), 1);
  assert.equal(normalizeWorkshopPage('2.0'), 1);
  assert.equal(normalizeWorkshopPage('2e3'), 1);
  assert.equal(normalizeWorkshopPage('2,3'), 1);
  assert.equal(normalizeWorkshopPage(' 2 '), 2);
  assert.equal(normalizeWorkshopPage('10000'), 10_000);
  assert.equal(normalizeWorkshopPage('010001'), 10_000);
  /* Hundreds of digits clamp instead of overflowing. */
  assert.equal(normalizeWorkshopPage('9'.repeat(400)), 10_000);
  /* Repeated, the first value counts, as with city and brand. */
  assert.equal(normalizeWorkshopPage(['3', '2']), 3);
  assert.equal(normalizeWorkshopPage(['', '3']), 1);
});

test('a canonical page parameter needs no rewrite, wherever it sits', () => {
  assert.equal(canonicalWorkshopPageQuery(''), null);
  assert.equal(canonicalWorkshopPageQuery('?city=Cairo'), null);
  assert.equal(canonicalWorkshopPageQuery('?page=2'), null);
  assert.equal(canonicalWorkshopPageQuery('?page=27&city=Cairo'), null);
  assert.equal(canonicalWorkshopPageQuery('?city=Cairo&page=10000'), null);
  assert.equal(canonicalWorkshopPageQuery({ page: '2', city: 'Cairo' }), null);
  assert.equal(canonicalWorkshopPageQuery(new URLSearchParams('page=2')), null);
});

test('a non-canonical page parameter rewrites to the one spelling', () => {
  /* The first page is spelled by absence. */
  assert.equal(canonicalWorkshopPageQuery('?page=1'), '');
  assert.equal(canonicalWorkshopPageQuery('?page=0'), '');
  assert.equal(canonicalWorkshopPageQuery('?page=-3'), '');
  assert.equal(canonicalWorkshopPageQuery('?page=2x'), '');
  assert.equal(canonicalWorkshopPageQuery('?page='), '');
  assert.equal(canonicalWorkshopPageQuery('?page'), '');
  assert.equal(canonicalWorkshopPageQuery('?page=2,3'), '');
  /* Leading zeros, padding and repeats collapse to the plain number. */
  assert.equal(canonicalWorkshopPageQuery('?page=002'), 'page=2');
  assert.equal(canonicalWorkshopPageQuery('?page=%202%20'), 'page=2');
  assert.equal(canonicalWorkshopPageQuery('?page=2&page=3'), 'page=2');
  assert.equal(canonicalWorkshopPageQuery('?page=2&page=2'), 'page=2');
  assert.equal(canonicalWorkshopPageQuery('?page=1&page=2'), '');
  /* Past the ceiling, the ceiling itself, spelled plainly. */
  assert.equal(canonicalWorkshopPageQuery('?page=999999'), 'page=10000');
  assert.equal(canonicalWorkshopPageQuery(`?page=${'9'.repeat(400)}`), 'page=10000');
});

test('normalizing the page carries every other parameter over untouched', () => {
  assert.equal(
    canonicalWorkshopPageQuery('?city=Cairo&service=warp_drive&utm_source=share&page=01'),
    'city=Cairo&service=warp_drive&utm_source=share',
  );
  assert.equal(
    canonicalWorkshopPageQuery('?q=%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9&page=003'),
    'q=%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9&page=3',
  );
  /* The server's record shape and the browser's search string agree. */
  assert.equal(
    canonicalWorkshopPageQuery({
      city: 'Cairo',
      service: ['ac_cooling', 'warp_drive'],
      page: '01',
    }),
    'city=Cairo&service=ac_cooling&service=warp_drive',
  );
  /* The rewritten address parses to the page the original meant. */
  for (const raw of ['?page=002', '?page=-3', '?page=999999', '?city=Cairo&page=1']) {
    const rewritten = canonicalWorkshopPageQuery(raw);
    assert.notEqual(rewritten, null);
    assert.equal(
      parseWorkshopSearch(`?${rewritten}`, VALID).filters.page,
      parseWorkshopSearch(raw, VALID).filters.page,
    );
    assert.equal(canonicalWorkshopPageQuery(`?${rewritten}`), null);
  }
});

test('the serializer only ever writes a canonical page and bounded query', () => {
  const base = { ...EMPTY_WORKSHOP_FILTERS };
  assert.equal(workshopFiltersQuery({ ...base, page: 1 }), '');
  assert.equal(workshopFiltersQuery({ ...base, page: 0 }), '');
  assert.equal(workshopFiltersQuery({ ...base, page: -3 }), '');
  assert.equal(workshopFiltersQuery({ ...base, page: 2.5 }), '');
  assert.equal(workshopFiltersQuery({ ...base, page: Number.NaN }), '');
  assert.equal(workshopFiltersQuery({ ...base, page: 999_999 }), 'page=10000');
  const long = workshopFiltersQuery({ ...base, query: 'x'.repeat(500) });
  assert.equal(new URLSearchParams(long).get('q')?.length, 200);
  assert.equal(parseWorkshopSearch(`?${long}`, VALID).filters.query.length, 200);
});

test('the filter form works without JavaScript and the card prefers the Arabic name', () => {
  const browser = readFileSync(
    new URL('../src/components/WorkshopsBrowser.tsx', import.meta.url),
    'utf8',
  );
  assert.match(browser, /method="get"/);
  assert.match(browser, /name="city"/);
  assert.match(browser, /name="brand"/);
  assert.match(browser, /name="q"/);
  assert.match(browser, /form="ws-filter-form"/);
  assert.match(browser, /name="service"/);
  assert.match(browser, /locale === 'ar' && w\.nameAr \? w\.nameAr : w\.name/);
  /* Pager and reset are real links, intercepted only when JS runs. */
  assert.match(browser, /rel="prev"/);
  assert.match(browser, /rel="next"/);
});

test('city and brand accept Arabic, any case, and همزة/ة/ى spellings', () => {
  const valid = {
    services: VALID.services,
    cities: ['Cairo', 'Giza', 'Alexandria', 'Tanta', 'Gharbia', 'Qena'],
    brands: ['Toyota', 'Hyundai', 'MG'],
  };
  for (const written of ['Cairo', 'cairo', 'CAIRO', 'القاهرة', 'القاهره']) {
    const parsed = parseWorkshopFilters({ city: written }, valid);
    assert.equal(parsed.filters.city, 'Cairo', written);
    assert.deepEqual(parsed.invalid, [], written);
  }
  assert.equal(parseWorkshopFilters({ city: 'الجيزه' }, valid).filters.city, 'Giza');
  assert.equal(parseWorkshopFilters({ city: 'الاسكندرية' }, valid).filters.city, 'Alexandria');
  /* A locator spelling lands on the canonical value the filter groups by. */
  assert.equal(parseWorkshopFilters({ city: 'Qene' }, valid).filters.city, 'Qena');
  assert.equal(parseWorkshopFilters({ city: 'قنا' }, valid).filters.city, 'Qena');
  /* City and governorate stay distinct: طنطا is not الغربية. */
  assert.equal(parseWorkshopFilters({ city: 'طنطا' }, valid).filters.city, 'Tanta');
  assert.equal(parseWorkshopFilters({ city: 'الغربية' }, valid).filters.city, 'Gharbia');

  for (const written of ['Toyota', 'toyota', 'TOYOTA', 'تويوتا']) {
    const parsed = parseWorkshopFilters({ brand: written }, valid);
    assert.equal(parsed.filters.brand, 'Toyota', written);
    assert.deepEqual(parsed.invalid, [], written);
  }
  assert.equal(parseWorkshopFilters({ brand: 'هيونداي' }, valid).filters.brand, 'Hyundai');
  assert.equal(parseWorkshopFilters({ brand: 'mg' }, valid).filters.brand, 'MG');
  assert.equal(parseWorkshopFilters({ brand: 'ام جي' }, valid).filters.brand, 'MG');
  /* Still unknown values are still reported by name, never healed. */
  const unknown = parseWorkshopFilters({ city: 'أتلانتس', brand: 'نوكيا' }, valid);
  assert.deepEqual(unknown.invalid, [
    { field: 'city', value: 'أتلانتس' },
    { field: 'brand', value: 'نوكيا' },
  ]);
});

test('a service key typed by hand parses regardless of case or separator', () => {
  const parsed = parseWorkshopFilters({ service: ['AC_COOLING', 'ac-cooling'] }, VALID);
  assert.deepEqual(parsed.filters.services, ['ac_cooling']);
  assert.deepEqual(parsed.invalid, []);
});

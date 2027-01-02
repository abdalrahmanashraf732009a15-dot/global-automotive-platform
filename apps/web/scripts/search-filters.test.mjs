// Unit tests for the advanced search's URL state: parsing, the query string it
// builds, the request it sends and the pager window it prints.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMPTY_SEARCH,
  PAGE_SIZE,
  apiQuery,
  hasActiveFilters,
  pageHref,
  pageWindow,
  parseSearchFilters,
  powerThresholds,
  searchHref,
  toSearchParams,
} from '../src/lib/search-filters.ts';

test('an empty URL is the empty search', () => {
  assert.deepEqual(parseSearchFilters({}), EMPTY_SEARCH);
});

test('every filter is read from its own parameter', () => {
  const filters = parseSearchFilters({
    q: '  civic  ',
    make: 'honda',
    model: 'honda-civic-type-r',
    yearFrom: '2024',
    yearTo: '2024',
    body: 'coupe',
    fuel: 'Petrol',
    transmission: 'CVT',
    sort: 'year-desc',
    page: '3',
  });
  assert.deepEqual(filters, {
    q: 'civic',
    make: 'honda',
    model: 'honda-civic-type-r',
    yearFrom: '2024',
    yearTo: '2024',
    body: 'coupe',
    fuel: 'petrol',
    transmission: 'cvt',
    drivetrain: '',
    minSeats: 0,
    doors: 0,
    minPower: 0,
    category: '',
    sort: 'year-desc',
    page: 3,
  });
});

test('a retired price order falls back to the catalogue order instead of being refused', () => {
  // Order 060 WP56: there is no price column to order by. A link that still asks
  // for one lands on the order the catalogue has always used.
  assert.equal(parseSearchFilters({ sort: 'price-asc' }).sort, 'make');
  assert.equal(parseSearchFilters({ sort: 'price-desc' }).sort, 'make');
});

test('the lightest order the catalogue offers is an order here too', () => {
  const filters = parseSearchFilters({ sort: 'weight-asc' });
  assert.equal(filters.sort, 'weight-asc');
  assert.equal(toSearchParams(filters).toString(), 'sort=weight-asc');
  assert.equal(apiQuery(filters).sort, 'weight-asc');
});

test('an Arabic query survives parsing exactly as it was typed', () => {
  // Folding is the API's job (ArabicNormalizer + search_normalize); the URL keeps
  // the visitor's own spelling so the field reads back what they wrote.
  const filters = parseSearchFilters({ q: 'تويوتا' });
  assert.equal(filters.q, 'تويوتا');
});

test('a query longer than the API accepts is cut to its limit', () => {
  const filters = parseSearchFilters({ q: 'x'.repeat(200) });
  assert.equal(filters.q.length, 64);
});

test('a value the API would refuse is dropped, not forwarded', () => {
  const filters = parseSearchFilters({
    make: 'Honda Civic', // the API takes one lowercase slug, not two words
    model: 'not a slug',
    year: '24',
    body: 'pickup truck', // a space is not a slug either
    sort: 'cheapest', // not an order the API knows
    page: '0',
  });
  assert.deepEqual(filters, EMPTY_SEARCH);
});

test('a band, a currency and a market are dropped: one market, and nothing is priced', () => {
  // Order 060 WP55/WP56: the site publishes one market and no amount, so a band has
  // nothing to compare, a currency has nothing to name and a market has nothing to
  // choose. A hand-edited URL that still carries them is read and dropped, so the
  // page answers with the whole catalogue instead of failing.
  const filters = parseSearchFilters({
    priceMin: '400000',
    priceMax: '900000',
    currency: 'EGP',
    market: 'SA',
  });
  assert.equal('priceMin' in filters, false);
  assert.equal('priceMax' in filters, false);
  assert.equal('currency' in filters, false);
  assert.equal('market' in filters, false);
  assert.equal(hasActiveFilters(filters), false);
});

test('an uppercase brand slug is folded to the lowercase the API takes', () => {
  assert.equal(parseSearchFilters({ make: 'Honda' }).make, 'honda');
});

test('a page below one is page one, and a repeated parameter keeps its first value', () => {
  assert.equal(parseSearchFilters({ page: '-3' }).page, 1);
  assert.equal(parseSearchFilters({ page: 'not a number' }).page, 1);
  assert.equal(parseSearchFilters({ q: ['civic', 'mustang'] }).q, 'civic');
});

test('the query string leaves the defaults out and keeps the order', () => {
  const filters = { ...EMPTY_SEARCH, q: 'civic', make: 'honda', sort: 'power-desc', page: 2 };
  assert.equal(toSearchParams(filters).toString(), 'q=civic&make=honda&sort=power-desc&page=2');
  assert.equal(toSearchParams(EMPTY_SEARCH).toString(), '');
});

test('an Arabic query is percent-encoded once, and reads back the same', () => {
  const filters = { ...EMPTY_SEARCH, q: 'تويوتا' };
  const qs = toSearchParams(filters).toString();
  assert.equal(qs.startsWith('q=%D8'), true);
  assert.equal(new URLSearchParams(qs).get('q'), 'تويوتا');
});

test('a link keeps every filter and changes only the page', () => {
  const filters = { ...EMPTY_SEARCH, q: 'civic', fuel: 'petrol', page: 1 };
  assert.equal(searchHref('ar', filters), '/ar/search?q=civic&fuel=petrol');
  assert.equal(pageHref('ar', filters, 4), '/ar/search?q=civic&fuel=petrol&page=4');
  assert.equal(pageHref('en', { ...EMPTY_SEARCH }, 1), '/en/search');
});

test('an empty search is not an active one', () => {
  assert.equal(hasActiveFilters(EMPTY_SEARCH), false);
  assert.equal(hasActiveFilters({ ...EMPTY_SEARCH, sort: 'power-desc' }), false);
  assert.equal(hasActiveFilters({ ...EMPTY_SEARCH, q: 'civic' }), true);
  assert.equal(hasActiveFilters({ ...EMPTY_SEARCH, make: 'honda' }), true);
  assert.equal(hasActiveFilters({ ...EMPTY_SEARCH, fuel: 'petrol' }), true);
});

test('the API request carries numbers as numbers and a skip that matches the page', () => {
  const filters = {
    ...EMPTY_SEARCH,
    q: 'civic',
    yearFrom: '2020',
    yearTo: '2024',
    sort: 'year-desc',
    page: 3,
  };
  assert.deepEqual(apiQuery(filters), {
    q: 'civic',
    yearFrom: 2020,
    yearTo: 2024,
    sort: 'year-desc',
    take: PAGE_SIZE,
    skip: PAGE_SIZE * 2,
  });
});

test('the request carries no band, no currency and no market at all', () => {
  const filters = { ...EMPTY_SEARCH, priceMin: '400000', priceMax: '900000', currency: 'EGP' };
  assert.deepEqual(apiQuery(filters), { sort: 'make', take: PAGE_SIZE, skip: 0 });
});

test('the request leaves out what the visitor did not fill in', () => {
  assert.deepEqual(apiQuery(EMPTY_SEARCH), { sort: 'make', take: PAGE_SIZE, skip: 0 });
});

test('the pager window shows every page until there are more than seven', () => {
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(3, 7), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(pageWindow(1, 12), [1, 2, 0, 12]);
  assert.deepEqual(pageWindow(6, 12), [1, 0, 5, 6, 7, 0, 12]);
  assert.deepEqual(pageWindow(12, 12), [1, 0, 11, 12]);
});

test('drivetrain, seats and doors are read, bounded and sent like the catalogue', () => {
  const filters = parseSearchFilters({ drivetrain: 'AWD', minSeats: '7', doors: '5' });
  assert.equal(filters.drivetrain, 'awd');
  assert.equal(filters.minSeats, 7);
  assert.equal(filters.doors, 5);
  assert.equal(hasActiveFilters(filters), true);
  assert.equal(toSearchParams(filters).toString(), 'drivetrain=awd&minSeats=7&doors=5');
  assert.deepEqual(apiQuery(filters), {
    drivetrainAny: ['awd'],
    minSeats: 7,
    doors: 5,
    sort: 'make',
    take: PAGE_SIZE,
    skip: 0,
  });
});

test('unusable seats and doors narrow nothing instead of failing the page', () => {
  for (const raw of [{ minSeats: '0' }, { minSeats: 'x' }, { doors: '0' }, { doors: 'x' }]) {
    const filters = parseSearchFilters(raw);
    assert.equal(filters.minSeats, 0);
    assert.equal(filters.doors, 0);
    assert.equal(hasActiveFilters(filters), false);
  }
  /* Above the API's own bounds the value is clamped, never sent as written. */
  assert.equal(parseSearchFilters({ minSeats: '99' }).minSeats, 12);
  assert.equal(parseSearchFilters({ doors: '9' }).doors, 8);
  /* Longer than the API's 32-character limit it is dropped, not truncated
     into a different exact value. */
  assert.equal(parseSearchFilters({ drivetrain: 'x'.repeat(40) }).drivetrain, '');
});

test('minimum power and category are read, bounded and sent like the catalogue', () => {
  const filters = parseSearchFilters({ minPower: '200', category: 'suv' });
  assert.equal(filters.minPower, 200);
  assert.equal(filters.category, 'suv');
  assert.equal(hasActiveFilters(filters), true);
  assert.equal(toSearchParams(filters).toString(), 'minPower=200&category=suv');
  assert.deepEqual(apiQuery(filters), {
    minPower: 200,
    category: 'suv',
    sort: 'make',
    take: PAGE_SIZE,
    skip: 0,
  });
  for (const category of ['sports', 'electric', 'luxury', 'sporty', 'hybrid']) {
    assert.equal(parseSearchFilters({ category }).category, category);
  }
});

test('unusable power and category narrow nothing instead of failing the page', () => {
  for (const raw of [{ minPower: '0' }, { minPower: 'x' }, { category: 'spaceship' }]) {
    const filters = parseSearchFilters(raw);
    assert.equal(filters.minPower, 0);
    assert.equal(filters.category, '');
    assert.equal(hasActiveFilters(filters), false);
  }
  /* Above the API's own bound the value is clamped, never sent as written. */
  assert.equal(parseSearchFilters({ minPower: '99999' }).minPower, 2000);
});

test('power thresholds stop at the strongest stated car and the slider ceiling', () => {
  assert.deepEqual(powerThresholds(null), []);
  assert.deepEqual(powerThresholds(0), []);
  assert.deepEqual(powerThresholds(49), []);
  assert.deepEqual(powerThresholds(120), [50, 100]);
  assert.deepEqual(
    powerThresholds(707),
    [50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700],
  );
});

test('a number is read whole or not at all, never as a sliced prefix', () => {
  /* doors=10 used to slice to one digit and filter to one-door cars;
     minSeats=100 became ten seats instead of clamping to the API's twelve. */
  assert.equal(parseSearchFilters({ doors: '10' }).doors, 8);
  assert.equal(parseSearchFilters({ minSeats: '100' }).minSeats, 12);
  assert.equal(parseSearchFilters({ minSeats: '7abc' }).minSeats, 0);
  assert.equal(parseSearchFilters({ minPower: '200hp' }).minPower, 0);
  assert.equal(parseSearchFilters({ page: '2.5' }).page, 1);
  assert.equal(parseSearchFilters({ page: ' 3 ' }).page, 3);
});

test('a body or exact value longer than the API accepts is dropped, not sent', () => {
  /* body is capped at 32 on the API while a make slug may carry 64: a 40-char
     body slug used to pass parsing and earn a 400, which the page reported as
     the whole catalogue being unavailable. */
  assert.equal(parseSearchFilters({ body: 'a'.repeat(40) }).body, '');
  assert.equal(parseSearchFilters({ body: 'a'.repeat(32) }).body.length, 32);
  assert.equal(parseSearchFilters({ fuel: 'x'.repeat(33) }).fuel, '');
  assert.equal(parseSearchFilters({ transmission: 'x'.repeat(33) }).transmission, '');
  assert.equal(hasActiveFilters(parseSearchFilters({ fuel: 'x'.repeat(33) })), false);
});

test('the search page keeps an asked-for value visible and recovers a page past the end', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(
    new URL('../src/app/[locale]/search/page.tsx', import.meta.url),
    'utf8',
  );
  /* Every select renders a fallback option for a value the facets no longer
     list, the way drivetrain/seats/doors/category/power already did. */
  for (const field of ['make', 'model', 'yearFrom', 'yearTo', 'body', 'fuel', 'transmission']) {
    assert.ok(page.includes(`filters.${field}`), `search page reads filters.${field}`);
  }
  assert.ok(page.includes('!modelsByMake.some'), 'model fallback covers a mismatched make');
  assert.ok(page.includes('filters.page > lastPage'), 'a page past the end recovers');
});

test('a year and a model pair are read whole or not at all', () => {
  /* year=20255 used to slice to 2025, and model=bmw:x5:extra read as the
     pair bmw:x5 with the last segment silently dropped. */
  assert.equal(parseSearchFilters({ year: '20255' }).yearFrom, '');
  assert.equal(parseSearchFilters({ year: '2025x' }).yearTo, '');
  const legacy = parseSearchFilters({ year: ' 2025 ' });
  assert.equal(legacy.yearFrom, '2025');
  assert.equal(legacy.yearTo, '2025');
  /* Equal ends keep the legacy spelling in the link. */
  assert.equal(toSearchParams(legacy).toString(), 'year=2025');
  const extra = parseSearchFilters({ model: 'bmw:x5:extra' });
  assert.equal(extra.model, '');
  assert.equal(extra.make, '');
  /* The lawful shapes still read exactly as before. */
  const pair = parseSearchFilters({ model: 'bmw:x5' });
  assert.equal(pair.make, 'bmw');
  assert.equal(pair.model, 'x5');
  assert.equal(parseSearchFilters({ model: 'x5' }).model, 'x5');
});

test('a year window is askable, open-ended, and reversed reads as the window', () => {
  const open = parseSearchFilters({ yearFrom: '2020' });
  assert.equal(open.yearFrom, '2020');
  assert.equal(open.yearTo, '');
  assert.equal(toSearchParams(open).toString(), 'yearFrom=2020');
  assert.deepEqual(apiQuery(open), { yearFrom: 2020, sort: 'make', take: PAGE_SIZE, skip: 0 });
  const reversed = parseSearchFilters({ yearFrom: '2024', yearTo: '2020' });
  assert.equal(reversed.yearFrom, '2020');
  assert.equal(reversed.yearTo, '2024');
  assert.equal(toSearchParams(reversed).toString(), 'yearFrom=2020&yearTo=2024');
  /* Explicit bounds win over a legacy exact year in the same link. */
  const both = parseSearchFilters({ year: '2019', yearFrom: '2020' });
  assert.equal(both.yearFrom, '2020');
  assert.equal(both.yearTo, '');
  assert.equal(hasActiveFilters(open), true);
});

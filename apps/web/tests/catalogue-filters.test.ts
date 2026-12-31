/**
 * The catalogue page's state, read from the URL and nowhere else.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/catalogue-filters.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  apiQueryFor,
  catalogueHref,
  cataloguePageHref,
  CATALOGUE_SORTS,
  hasActiveFilters,
  LABEL_FOR_SORT,
  MAX_CATALOGUE_PAGE,
  GEARBOX_VISIBLE,
  parseCatalogueFilters,
  resolveMake,
  SORT_FOR_LABEL,
  visibleGearboxes,
  toCatalogueParams,
  withFilter,
} from '../src/lib/catalogue-filters.ts';

const brands = [
  { slug: 'toyota', name: 'Toyota' },
  { slug: 'bmw', name: 'BMW' },
  { slug: 'alfa-romeo', name: 'Alfa Romeo' },
  { slug: 'bmw-alpina', name: 'BMW' },
];

const parse = (raw: Record<string, string | string[]>) => parseCatalogueFilters(raw, brands);

test('a literal slug wins even when another brand carries the same name', () => {
  /* "bmw" names one brand exactly, so it is answered, although a second brand in
     this catalogue is also called "BMW". */
  assert.deepEqual(resolveMake('bmw', brands), { slug: 'bmw', asked: true, resolved: true });
  assert.deepEqual(resolveMake('bmw-alpina', brands), {
    slug: 'bmw-alpina',
    asked: true,
    resolved: true,
  });
  assert.deepEqual(resolveMake('toyota', brands), { slug: 'toyota', asked: true, resolved: true });
});

test('an old display name with no slug match resolves when exactly one brand carries it', () => {
  /* The value is not a slug; one brand's name lowercases to it, and only one. */
  assert.deepEqual(resolveMake('alfa romeo', brands), {
    slug: 'alfa-romeo',
    asked: true,
    resolved: true,
  });
});

test('several brands carrying the same name, and no slug match, are refused', () => {
  /* Two brands are called "Alpha" and neither slug is the value, so the lowercased
     name alone cannot say which one the visitor meant. */
  const shared = [
    { slug: 'alpha-one', name: 'Alpha' },
    { slug: 'alpha-motors', name: 'Alpha' },
  ];
  assert.deepEqual(resolveMake('alpha', shared), { slug: '', asked: true, resolved: false });
});

test('a value that names no brand is refused, and an absent value asks nothing', () => {
  assert.deepEqual(resolveMake('tesla', brands), { slug: '', asked: true, resolved: false });
  assert.deepEqual(resolveMake('', brands), { slug: '', asked: false, resolved: true });
});

test('the hero body field is partial, and it joins the chips without widening an old link', () => {
  const single = parse({ body: 'suv' });
  assert.deepEqual(single.filters.bodyLike, ['suv']);

  /* A repeated `body` keeps its first value: an old link cannot widen by accident. */
  const repeated = parse({ body: ['suv', 'sedan'] });
  assert.deepEqual(repeated.filters.bodyLike, ['suv']);

  const both = parse({ body: 'suv', bodyLike: ['sedan', 'SUV'] });
  assert.deepEqual(both.filters.bodyLike, ['suv', 'sedan']);
});

test('every multi-value key is trimmed, deduplicated and capped at fifty', () => {
  const many = Array.from({ length: 60 }, (_, index) => `v${index}`);
  const parsed = parse({ fuelAny: [' petrol ', 'Petrol', ...many] });
  assert.equal(parsed.filters.fuelAny.length, 50);
  assert.equal(parsed.filters.fuelAny[0], 'petrol');
  assert.equal(parsed.filters.fuelAny[1], 'v0');
});

test('the page is clamped, and a change of filter returns to the first one', () => {
  assert.equal(parse({ page: '0' }).filters.page, 1);
  assert.equal(parse({ page: 'abc' }).filters.page, 1);
  assert.equal(parse({ page: '99999' }).filters.page, MAX_CATALOGUE_PAGE);

  const filters = { ...parse({ page: '4' }).filters };
  assert.equal(withFilter(filters, { q: 'corolla' }).page, 1);
  assert.equal(withFilter(filters, { minPower: 200 }).page, 1);
});

test('an unusable sort, category or year is dropped rather than guessed', () => {
  const parsed = parse({ sort: 'price', category: 'spaceship', yearFrom: '18', yearTo: '2021' });
  assert.equal(parsed.filters.sort, 'make');
  assert.equal(parsed.filters.category, '');
  assert.equal(parsed.filters.yearFrom, '');
  assert.equal(parsed.filters.yearTo, '2021');
});

test('the URL carries the filters, the order and the page, and omits the defaults', () => {
  const filters = parse({ q: 'corolla', bodyLike: ['suv', 'sedan'], page: '2' }).filters;
  const params = toCatalogueParams(filters);
  assert.deepEqual(params.getAll('bodyLike'), ['suv', 'sedan']);
  assert.equal(params.get('page'), '2');
  assert.equal(cataloguePageHref('en', filters, 3).endsWith('page=3'), true);

  const plain = parse({}).filters;
  assert.equal(catalogueHref('ar', plain), '/ar/cars');
  assert.equal(hasActiveFilters(plain), false);
});

test('the request asks for one page, with the stable order the catalogue page needs', () => {
  const filters = parse({ bodyLike: ['suv'], page: '3' }).filters;
  const query = apiQueryFor(filters);
  assert.equal(query.take, 6);
  assert.equal(query.skip, 12);
  assert.equal(query.stableOrder, true);
  assert.deepEqual(query.bodyLike, ['suv']);
  assert.equal('q' in query, false);
  assert.equal('make' in query, false);
});

test('the gearbox rail shows four, keeps a chosen value visible, and never repeats one', () => {
  const all = ['Automatic', 'CVT', 'Dual-clutch', 'Manual', 'Manual (6-speed)', 'Single-speed'];

  assert.deepEqual(visibleGearboxes(all, [], false), all.slice(0, GEARBOX_VISIBLE));
  /* A choice outside the first four stays on screen while the list is collapsed. */
  assert.deepEqual(visibleGearboxes(all, ['Manual (6-speed)'], false), [
    'Automatic',
    'CVT',
    'Dual-clutch',
    'Manual',
    'Manual (6-speed)',
  ]);
  /* A choice inside the first four is not repeated. */
  assert.deepEqual(visibleGearboxes(all, ['CVT'], false), all.slice(0, GEARBOX_VISIBLE));
  /* Expanding shows every value at once, in the facets' own order. */
  assert.deepEqual(visibleGearboxes(all, ['CVT'], true), all);
  /* A short list is shown whole, collapsed or not. */
  assert.deepEqual(visibleGearboxes(all.slice(0, 2), [], false), all.slice(0, 2));
});

test('choosing a gearbox keeps every other filter and returns to the first page', () => {
  const filters = parse({ bodyLike: ['suv'], fuelAny: ['petrol'], page: '3' }).filters;
  const next = withFilter(filters, { transmissionAny: ['Manual'] });
  const params = toCatalogueParams(next);
  assert.deepEqual(params.getAll('bodyLike'), ['suv']);
  assert.deepEqual(params.getAll('fuelAny'), ['petrol']);
  assert.deepEqual(params.getAll('transmissionAny'), ['Manual']);
  assert.equal(params.get('page'), null);
});

test('a reversed year range is read as the window it names, a lone bound stays put', () => {
  const reversed = parse({ yearFrom: '2024', yearTo: '2020' });
  assert.equal(reversed.filters.yearFrom, '2020');
  assert.equal(reversed.filters.yearTo, '2024');
  const loneTo = parse({ yearTo: '2020' });
  assert.equal(loneTo.filters.yearFrom, '');
  assert.equal(loneTo.filters.yearTo, '2020');
  const loneFrom = parse({ yearFrom: '2024' });
  assert.equal(loneFrom.filters.yearFrom, '2024');
  assert.equal(loneFrom.filters.yearTo, '');
});

test('the model filter is a slug inside the make, and travels to the API and the URL', () => {
  const filters = parse({ make: 'toyota', model: 'Corolla' }).filters;
  assert.equal(filters.make, 'toyota');
  assert.equal(filters.model, 'corolla');
  assert.equal(toCatalogueParams(filters).get('model'), 'corolla');
  assert.equal(apiQueryFor(filters).model, 'corolla');
  assert.equal(hasActiveFilters(filters), true);

  /* A value the API could not answer as a model slug is dropped, not sent. */
  assert.equal(parse({ model: 'corolla cross!' }).filters.model, '');
  assert.equal(parse({ model: 'toyota:corolla' }).filters.model, '');
  assert.equal('model' in apiQueryFor(parse({}).filters), false);
});

test('drivetrain, seats, doors and lightest sort travel to URL and API', () => {
  const filters = parse({
    drivetrainAny: ['awd', 'AWD'],
    minSeats: '7',
    doors: '5',
    sort: 'weight-asc',
  }).filters;
  assert.deepEqual(filters.drivetrainAny, ['awd']);
  assert.equal(filters.minSeats, 7);
  assert.equal(filters.doors, 5);
  assert.equal(filters.sort, 'weight-asc');
  const params = toCatalogueParams(filters);
  assert.deepEqual(params.getAll('drivetrainAny'), ['awd']);
  assert.equal(params.get('minSeats'), '7');
  assert.equal(params.get('doors'), '5');
  const query = apiQueryFor(filters);
  assert.deepEqual(query.drivetrainAny, ['awd']);
  assert.equal(query.minSeats, 7);
  assert.equal(query.doors, 5);
  assert.equal(hasActiveFilters(filters), true);
  /* Out-of-range counts are clamped or dropped, never sent raw. */
  assert.equal(parse({ minSeats: '99' }).filters.minSeats, 12);
  assert.equal(parse({ doors: '0' }).filters.doors, 0);
});

test('every order the URL can carry has its own label, and labels round-trip', () => {
  /* year-asc used to share the "newest first" label, so the control misnamed
     the order it was showing, unlike the search page's two year orders. */
  const labels = CATALOGUE_SORTS.map((sort) => LABEL_FOR_SORT[sort]);
  assert.equal(new Set(labels).size, CATALOGUE_SORTS.length);
  for (const sort of CATALOGUE_SORTS) {
    assert.equal(SORT_FOR_LABEL[LABEL_FOR_SORT[sort]], sort);
  }
  assert.equal(parse({ sort: 'year-asc' }).filters.sort, 'year-asc');
});

test('a number is read whole or not at all, never as a sliced prefix', () => {
  /* doors=10 used to slice to one digit and filter to one-door cars;
     minSeats=100 became ten seats instead of clamping to the API's twelve. */
  assert.equal(parse({ doors: '10' }).filters.doors, 8);
  assert.equal(parse({ minSeats: '100' }).filters.minSeats, 12);
  assert.equal(parse({ minSeats: '7abc' }).filters.minSeats, 0);
  assert.equal(parse({ minPower: '200hp' }).filters.minPower, 0);
  assert.equal(parse({ page: '2.5' }).filters.page, 1);
});

test('a multi-value longer than the API accepts is dropped, not sent to a 400', () => {
  const parsed = parse({
    bodyLike: ['suv', 'x'.repeat(33)],
    fuelAny: ['x'.repeat(40)],
    transmissionAny: ['manual'],
    drivetrainAny: ['x'.repeat(33), 'awd'],
  });
  assert.deepEqual(parsed.filters.bodyLike, ['suv']);
  assert.deepEqual(parsed.filters.fuelAny, []);
  assert.deepEqual(parsed.filters.transmissionAny, ['manual']);
  assert.deepEqual(parsed.filters.drivetrainAny, ['awd']);
  /* The hero body field joins the same list, so it is held to the same limit. */
  assert.deepEqual(parse({ body: 'x'.repeat(33) }).filters.bodyLike, []);
});

test('the catalogue has a loading state and its count is announced', () => {
  const loading = readFileSync(
    new URL('../src/app/[locale]/cars/loading.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(loading.includes('aria-busy="true"'));
  assert.ok(loading.includes("t('loadingPage')"));
  const browser = readFileSync(
    new URL('../src/components/CarsBrowser.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(browser.includes('value="yearOld"'), 'the oldest-first order is offered');
  assert.ok(browser.includes('aria-live="polite"'), 'the count line is a live region');
  assert.ok(browser.includes('dir="auto"'), 'free-text fields follow the typed direction');
  /* The badge counts q and category, so both need a chip that removes them. */
  assert.ok(browser.includes("key: 'q'"));
  assert.ok(browser.includes("key: 'category'"));
  const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');
  assert.ok(css.includes('@media (min-width: 901px)'), 'apply is hidden where it cannot act');
});

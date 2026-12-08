// Unit tests for the catalogue query: URL in, API query string out, page links back.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVehicleSearchParams,
  currentPage,
  isPastEnd,
  pageCount,
  parseVehicleQuery,
  selectedFacetValue,
  sortOptionsFor,
  vehicleHref,
  vehiclePageHref,
} from '../src/lib/vehicle-query.ts';

test('an empty URL is a bare first page, with the defaults spelled out', () => {
  const query = parseVehicleQuery({});
  assert.equal(query.q, undefined);
  assert.equal(query.sort, 'relevance');
  assert.equal(query.skip, undefined);
  assert.equal(buildVehicleSearchParams(query), 'sort=relevance&take=12');
});

test('every filter the API accepts survives the URL, and skip comes from the page', () => {
  const query = parseVehicleQuery({
    q: 'كورولا',
    make: 'Toyota',
    market: 'eg',
    fuel: 'hybrid',
    transmission: 'cvt',
    bodyStyle: 'SUV',
    year: '2026',
    sort: 'year_desc',
    page: '3',
  });
  assert.deepEqual(query, {
    q: 'كورولا',
    make: 'toyota',
    market: 'EG',
    bodyStyle: 'SUV',
    fuel: 'hybrid',
    transmission: 'cvt',
    year: 2026,
    sort: 'year_desc',
    take: 12,
    skip: 24,
  });
  const search = new URLSearchParams(buildVehicleSearchParams(query));
  assert.equal(search.get('q'), 'كورولا');
  assert.equal(search.get('make'), 'toyota');
  assert.equal(search.get('market'), 'EG');
  assert.equal(search.get('skip'), '24');
});

test('values the API would refuse become no filter instead of a 400', () => {
  const query = parseVehicleQuery({
    fuel: 'nuclear',
    transmission: 'rocket',
    year: 'soon',
    sort: 'pricey',
    page: 'last',
  });
  assert.equal(query.fuel, undefined);
  assert.equal(query.transmission, undefined);
  assert.equal(query.year, undefined);
  assert.equal(query.sort, 'relevance');
  assert.equal(query.skip, undefined);
});

test('a fixed filter cannot be overridden by the query string', () => {
  const query = parseVehicleQuery({ market: 'SA' }, { market: 'EG' });
  assert.equal(query.market, 'EG');
});

test('the pager writes the page number, and page one writes nothing', () => {
  const query = parseVehicleQuery({ q: 'patrol' });
  assert.equal(vehiclePageHref('/en/cars', query, 1), '/en/cars?q=patrol&sort=relevance&take=12');
  assert.equal(
    vehiclePageHref('/en/cars', query, 2),
    '/en/cars?q=patrol&sort=relevance&take=12&page=2',
  );
  assert.equal(pageCount(108, 12), 9);
  assert.equal(pageCount(0, 12), 1);
});

/** What the page does with a URL: the query string comes back in as raw params and is parsed. */
function follow(href) {
  return parseVehicleQuery(Object.fromEntries(new URL(href, 'https://example.test').searchParams));
}

test('a pager link parses back to the page it names, with the filters intact', () => {
  // The defect this guards: the pager wrote skip=12, parseVehicleQuery reads page, so every
  // next link parsed as page one and re-rendered the first page.
  const query = parseVehicleQuery({ q: 'patrol', market: 'eg', sort: 'year_desc' });
  const back = follow(vehiclePageHref('/ar/cars', query, 2));
  assert.equal(currentPage(back), 2);
  assert.equal(back.skip, 12);
  assert.equal(back.q, 'patrol');
  assert.equal(back.market, 'EG');
  assert.equal(back.sort, 'year_desc');
});

test('a market page stays in its market when the pager moves', () => {
  const query = parseVehicleQuery({ page: '2' }, { market: 'EG' });
  const href = vehiclePageHref('/en/cars/market/eg', query, 3);
  assert.equal(href, '/en/cars/market/eg?market=EG&sort=relevance&take=12&page=3');
  const back = follow(href);
  assert.equal(back.market, 'EG');
  assert.equal(currentPage(back), 3);
});

test('following the pager from page one reaches every page, so every car', () => {
  // 113 rows over a page of 12 is the catalogue the audit measured: page one held 12, and the
  // next link went nowhere, so 101 cars could not be reached by clicking at all.
  const total = 113;
  const query = parseVehicleQuery({});
  const pages = pageCount(total, query.take);
  const skips = [];
  let page = currentPage(query);
  for (let guard = 0; guard <= pages + 1; guard += 1) {
    skips.push((page - 1) * (query.take ?? 12));
    if (page >= pages) break;
    const back = follow(vehiclePageHref('/en/cars', query, page + 1));
    assert.equal(
      currentPage(back),
      page + 1,
      `the next link off page ${page} parsed as page ${currentPage(back)}`,
    );
    page = currentPage(back);
  }
  assert.equal(pages, 10);
  // Every row is on exactly one of the pages the pager offers: no gap, no overlap.
  assert.deepEqual(skips, [0, 12, 24, 36, 48, 60, 72, 84, 96, 108]);
  assert.equal(skips.length * 12 - total, 7);
});

test('a changed filter keeps the rest of the query', () => {
  const query = parseVehicleQuery({ q: 'corolla', make: 'toyota', sort: 'make' });
  assert.equal(
    vehicleHref('/ar/cars', query, { fuel: 'petrol' }),
    '/ar/cars?q=corolla&make=toyota&fuel=petrol&sort=make&take=12',
  );
});

// ---------------------------------------------------------------------------------------
// The sort menu. The recorded decision is one alphabetical order, plus relevance only while a
// search term is present: with no term the API's relevance order IS the make order (the same
// ORDER BY), so the list without a query offers that one order.

test('the sort menu with no search term offers the single alphabetical order', () => {
  const labels = sortOptionsFor(parseVehicleQuery({}));
  assert.deepEqual([...labels], ['relevance']);
});

test('the sort menu with a search term offers the approved set, relevance included', () => {
  const labels = sortOptionsFor(parseVehicleQuery({ q: 'corolla' }));
  assert.deepEqual([...labels], ['relevance', 'make', 'year_desc', 'year_asc']);
});

test('a URL that asks for a year sort with no term keeps the option it is actually getting', () => {
  assert.deepEqual(
    [...sortOptionsFor(parseVehicleQuery({ sort: 'year_asc' }))],
    ['relevance', 'year_asc'],
  );
  // ...and a URL naming the other name for the same order shows one option, not two.
  assert.deepEqual([...sortOptionsFor(parseVehicleQuery({ sort: 'make' }))], ['relevance']);
});

// ---------------------------------------------------------------------------------------
// A page number past the end. 113 rows over pages of 12 is 10 pages; page 99 used to print the
// full count, no cards, and "Page 99 of 10" together.

test('a page past the last one is recognised before anything renders', () => {
  assert.equal(isPastEnd(parseVehicleQuery({ page: '99' }), 113), true);
  assert.equal(isPastEnd(parseVehicleQuery({ page: '10' }), 113), false);
  assert.equal(isPastEnd(parseVehicleQuery({}), 113), false);
});

test('a filter that matches nothing is not a page past the end', () => {
  // 0 rows is one page, and it is page one: "0 cars" and "no cars match" agree with each other.
  assert.equal(isPastEnd(parseVehicleQuery({ page: '2' }), 0), true);
  assert.equal(isPastEnd(parseVehicleQuery({}), 0), false);
  assert.equal(pageCount(0), 1);
});

// ---------------------------------------------------------------------------------------
// The body-style select. The API canonicalises the value it filters on, so a URL written in
// another case is the same option; the form must show it selected instead of showing nothing.

test('a body style in any case selects the canonical option', () => {
  const values = ['Sedan', 'SUV', 'Crossover'];
  assert.equal(selectedFacetValue(values, 'suv'), 'SUV');
  assert.equal(selectedFacetValue(values, 'SUV'), 'SUV');
  assert.equal(selectedFacetValue(values, undefined), undefined);
  // A value the facets no longer offer is still kept, or the form would drop the filter.
  assert.equal(selectedFacetValue(values, 'Roadster'), 'Roadster');
});

// Unit tests for the catalogue query: URL in, API query string out, page links back.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVehicleSearchParams,
  currentPage,
  pageCount,
  parseVehicleQuery,
  selectedSort,
  sortChoices,
  vehicleHref,
  withPage,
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
    sort: 'make',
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
    sort: 'make',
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

test('page one writes no skip, and the pager counts from the total', () => {
  const query = parseVehicleQuery({ q: 'patrol' });
  assert.equal(
    vehicleHref('/en/cars', withPage(query, 1)),
    '/en/cars?q=patrol&sort=relevance&take=12',
  );
  assert.equal(
    vehicleHref('/en/cars', withPage(query, 2)),
    '/en/cars?q=patrol&sort=relevance&take=12&skip=12',
  );
  assert.equal(currentPage(withPage(query, 2)), 2);
  assert.equal(pageCount(108, 12), 9);
  assert.equal(pageCount(0, 12), 1);
});

test('a changed filter keeps the rest of the query', () => {
  const query = parseVehicleQuery({ q: 'corolla', make: 'toyota', sort: 'make' });
  assert.equal(
    vehicleHref('/ar/cars', query, { fuel: 'petrol' }),
    '/ar/cars?q=corolla&make=toyota&fuel=petrol&sort=make&take=12',
  );
});

test('without a search the sort control offers one order: company A to Z', () => {
  const choices = sortChoices(false);
  assert.deepEqual(
    choices.map((c) => [c.value, c.labelKey]),
    [['', 'sort_make']],
  );
});

test('with a search the control leads with relevance and still offers the one alphabetical order', () => {
  const choices = sortChoices(true);
  assert.deepEqual(
    choices.map((c) => [c.value, c.labelKey]),
    [
      ['', 'sort_relevance'],
      ['make', 'sort_make'],
    ],
  );
  assert.equal(new Set(choices.map((c) => c.value)).size, choices.length);
});

test('a link that still asks for a year order is read as the one order the control shows', () => {
  assert.equal(parseVehicleQuery({ sort: 'year_desc' }).sort, 'relevance');
  assert.equal(parseVehicleQuery({ sort: 'year_asc' }).sort, 'relevance');
  assert.equal(parseVehicleQuery({ sort: 'make' }).sort, 'make');
});

test('a stale sort=relevance link on a page with no search selects the company option', () => {
  assert.equal(selectedSort(parseVehicleQuery({ sort: 'relevance' })), '');
  assert.equal(selectedSort(parseVehicleQuery({ q: 'bmw', sort: 'make' })), 'make');
  assert.equal(selectedSort(parseVehicleQuery({ q: 'bmw' })), '');
});

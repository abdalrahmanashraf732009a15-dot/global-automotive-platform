/**
 * The parts page's URL state: both sections survive every link, and a value
 * the API would refuse is dropped instead of failing the whole page.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/parts-filters.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  EMPTY_PARTS_FILTERS,
  hasOfferSearch,
  parsePartsFilters,
  partsHref,
} from '../src/lib/parts-filters.ts';

test('an empty URL is the empty state', () => {
  assert.deepEqual(parsePartsFilters({}), EMPTY_PARTS_FILTERS);
  assert.equal(partsHref('ar', EMPTY_PARTS_FILTERS), '/ar/parts');
  assert.equal(hasOfferSearch(EMPTY_PARTS_FILTERS), false);
});

test('the pager keeps brand, category and the offer search', () => {
  const filters = parsePartsFilters({
    brand: 'ngk',
    category: 'spark-plug',
    page: '2',
    q: 'بوجيهات',
    condition: 'new',
  });
  assert.equal(
    partsHref('ar', filters, { page: 3 }),
    '/ar/parts?q=%D8%A8%D9%88%D8%AC%D9%8A%D9%87%D8%A7%D8%AA&condition=new&brand=ngk&category=spark-plug&page=3',
  );
});

test('a brand or category change returns to the first page, keeping the search', () => {
  const filters = parsePartsFilters({ brand: 'ngk', page: '4', city: 'القاهرة' });
  const href = partsHref('en', filters, { category: 'brake-pad' });
  assert.ok(!href.includes('page='), href);
  assert.ok(href.includes('brand=ngk'), href);
  assert.ok(href.includes('category=brake-pad'), href);
  assert.ok(href.includes('city='), href);
  /* Clearing a filter is a change too. */
  assert.ok(!partsHref('en', filters, { brand: '' }).includes('brand='));
});

test('values the API would refuse are dropped, numbers read whole', () => {
  const filters = parsePartsFilters({
    brand: 'NGK!',
    category: 'SHOCK_ABSORBER',
    page: '2x',
    year: '20255',
    condition: 'refurbished',
  });
  assert.deepEqual(filters, EMPTY_PARTS_FILTERS);
  assert.equal(parsePartsFilters({ brand: ' NGK ' }).brand, 'ngk');
  assert.equal(parsePartsFilters({ page: '999999' }).page, 10_000);
  assert.equal(parsePartsFilters({ year: '1949' }).year, '');
  assert.equal(parsePartsFilters({ year: '2020' }).year, '2020');
});

test('the page wires the parsed state, not the raw query', () => {
  const page = readFileSync(new URL('../src/app/[locale]/parts/page.tsx', import.meta.url), 'utf8');
  assert.ok(page.includes('parsePartsFilters(raw)'));
  assert.ok(page.includes('hrefFor={(next) => href({ page: next })}'), 'pager keeps filters');
  assert.ok(!page.includes('Number.parseInt(pageParam'), 'no sliced-prefix page parsing');
});

test('offer search pages independently and resets on a search change', () => {
  const filters = parsePartsFilters({ page: '2', offerPage: '3', q: 'بوجيهات' });
  assert.equal(filters.offerPage, 3);
  assert.ok(partsHref('ar', filters, { offerPage: 4 }).includes('offerPage=4'));
  assert.ok(partsHref('ar', filters, { offerPage: 4 }).includes('page=2'));
  assert.ok(!partsHref('ar', filters, { city: 'القاهرة' }).includes('offerPage='));
});

test('both pagers have one canonical spelling in the address', async () => {
  const { canonicalPartsPageQuery, normalizePartsPage } =
    await import('../src/lib/parts-filters.ts');
  assert.equal(canonicalPartsPageQuery({}), null);
  assert.equal(canonicalPartsPageQuery({ page: '2', offerPage: '3' }), null);
  assert.equal(canonicalPartsPageQuery({ page: '1' }), '');
  assert.equal(canonicalPartsPageQuery({ page: '002', q: 'x' }), 'q=x&page=2');
  assert.equal(canonicalPartsPageQuery({ offerPage: '-3', brand: 'ngk' }), 'brand=ngk');
  assert.equal(canonicalPartsPageQuery({ page: '2x' }), '');
  assert.equal(canonicalPartsPageQuery({ page: ['2', '3'] }), 'page=2');
  assert.equal(canonicalPartsPageQuery({ page: '999999' }), 'page=10000');
  /* Unknown parameters ride over untouched. */
  assert.equal(canonicalPartsPageQuery({ utm: 'a', page: '01' }), 'utm=a');
  /* A digit run past the ceiling clamps, never overflows to page one. */
  assert.equal(normalizePartsPage('9'.repeat(400)), 10_000);
  assert.equal(parsePartsFilters({ page: '9'.repeat(400) }).page, 10_000);
  const page = readFileSync(new URL('../src/app/[locale]/parts/page.tsx', import.meta.url), 'utf8');
  assert.ok(page.includes('canonicalPartsPageQuery(raw)'), 'page redirects to canonical spelling');
});

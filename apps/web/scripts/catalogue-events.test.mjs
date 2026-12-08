// Phase K catalogue event mapping. The rules that decide what a catalogue URL is allowed to
// report live in src/lib/catalogue-events.ts; the browser path itself is covered by
// e2e/analytics.spec.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SORT, appliedFilters, searchText } from '../src/lib/catalogue-events.ts';

test('an unfiltered catalogue reports nothing', () => {
  assert.deepEqual(appliedFilters(''), []);
  assert.deepEqual(appliedFilters('?sort=relevance'), []);
});

test('the form field name bodyStyle is reported as body_style', () => {
  assert.deepEqual(appliedFilters('?bodyStyle=SUV'), [{ filter: 'body_style', value: 'suv' }]);
});

test('the default sort is not a filter the visitor chose', () => {
  assert.deepEqual(appliedFilters(`?sort=${DEFAULT_SORT}`), []);
  assert.deepEqual(appliedFilters('?sort=year_desc'), [{ filter: 'sort', value: 'year_desc' }]);
});

test('empty fields the form always submits are dropped', () => {
  assert.deepEqual(
    appliedFilters('?q=&make=ford&market=&fuel=&transmission=&bodyStyle=&year=&sort=relevance'),
    [{ filter: 'make', value: 'ford' }],
  );
});

test('every applied filter is reported, in vocabulary order', () => {
  assert.deepEqual(appliedFilters('?year=2020&make=toyota&fuel=petrol&market=eg'), [
    { filter: 'make', value: 'toyota' },
    { filter: 'market', value: 'eg' },
    { filter: 'fuel', value: 'petrol' },
    { filter: 'year', value: '2020' },
  ]);
});

test('a value that does not look like a catalogue slug is never reported', () => {
  // Free text, a sentence, a quoted value and an oversized value all fail the slug test,
  // so nothing a visitor typed can be reported as a filter.
  assert.deepEqual(appliedFilters('?make=Toyota%20Camry'), []);
  assert.deepEqual(appliedFilters('?make=%3Cscript%3E'), []);
  assert.deepEqual(appliedFilters(`?make=${'a'.repeat(40)}`), []);
  assert.deepEqual(appliedFilters('?make=__proto__'), []);
});

test('a slug in capitals is normalised, not rejected', () => {
  assert.deepEqual(appliedFilters('?make=Ford'), [{ filter: 'make', value: 'ford' }]);
});

test('the search text is available to measure its length, and is never a filter', () => {
  assert.equal(searchText('?q=toyota&make=ford'), 'toyota');
  assert.equal(searchText(''), '');
  assert.equal(
    appliedFilters('?q=toyota').some((f) => f.value.includes('toyota')),
    false,
  );
});

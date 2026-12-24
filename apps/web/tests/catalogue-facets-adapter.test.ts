/**
 * The controls come from the records, as written.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/catalogue-facets-adapter.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { facetsFromApi } from '../src/lib/facets.ts';

const answer = (over: Partial<Parameters<typeof facetsFromApi>[0]> = {}) => ({
  makes: [{ slug: 'bmw', name: 'BMW' }],
  models: [{ slug: 'bmw-3-series', name: '3 Series', makeSlug: 'bmw', makeName: 'BMW' }],
  years: [2021, 2019],
  bodies: ['SUV', 'Sedan'],
  fuels: ['Petrol', 'petrol', 'Petrol (Gasoline)'],
  transmissions: ['6-speed manual (with overdrive)'],
  ...over,
});

test('three spellings of one fuel stay three options, in the order the API sent them', () => {
  const facets = facetsFromApi(answer());
  assert.deepEqual(facets.fuels, ['Petrol', 'petrol', 'Petrol (Gasoline)']);
});

test('a long transmission list is carried whole, and its text is not touched', () => {
  const many = Array.from({ length: 60 }, (_, index) => `Gearbox ${index}`);
  const facets = facetsFromApi(answer({ transmissions: many }));
  assert.equal(facets.transmissions.length, 60);
  assert.equal(facets.transmissions[59], 'Gearbox 59');
  assert.deepEqual(facetsFromApi(answer()).transmissions, ['6-speed manual (with overdrive)']);
});

test('the years keep the order they arrived in and drop a value that is not a number', () => {
  const facets = facetsFromApi(answer({ years: [2021, Number.NaN, 2019] }));
  assert.deepEqual(facets.years, [2021, 2019]);
});

test('an empty slug is dropped and the rest of the brand is kept', () => {
  const facets = facetsFromApi(
    answer({
      makes: [
        { slug: '', name: 'Nameless' },
        { slug: 'bmw', name: 'BMW' },
      ],
    }),
  );
  assert.deepEqual(facets.makes, [{ slug: 'bmw', name: 'BMW' }]);
});

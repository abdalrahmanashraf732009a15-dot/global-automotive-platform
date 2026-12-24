/**
 * carTitle: the plain-text title of one car.
 *
 * Unit only. These tests call the function and compare the string it returns; they
 * do not render, they do not read the page, and they measure nothing. What the page
 * does with the string is asserted in car-title-page.test.ts.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carTitle } from '../src/lib/car-title.ts';

test('the ordinary record keeps the title it has today', () => {
  assert.equal(
    carTitle({ year: 2022, make: 'Alfa Romeo', model: 'Tonale' }),
    '2022 Alfa Romeo Tonale',
  );
});

test('the parts keep their order: year, then make, then model', () => {
  assert.equal(carTitle({ year: 2026, make: 'BMW', model: '3 Series' }), '2026 BMW 3 Series');
});

test('a part the record does not carry is left out, not printed as null', () => {
  assert.equal(carTitle({ year: null, make: 'Audi', model: 'A1' }), 'Audi A1');
  assert.equal(carTitle({ year: '', make: 'Audi', model: 'A1' }), 'Audi A1');
  assert.equal(carTitle({ make: 'Audi', model: 'A1' }), 'Audi A1');
  assert.equal(carTitle({ year: 2026, make: null, model: 'A1' }), '2026 A1');
  assert.ok(!/null|undefined/.test(carTitle({ year: 2026, make: null, model: 'A1' })));
});

test('a part that is only whitespace is dropped, not kept as a gap', () => {
  assert.equal(carTitle({ year: 2026, make: '   ', model: 'A1' }), '2026 A1');
});

test('the parts are trimmed, so no double space and no trailing space', () => {
  const title = carTitle({ year: 2026, make: ' BMW ', model: ' 3 Series ' });
  assert.equal(title, '2026 BMW 3 Series');
  assert.ok(!/\s{2}/.test(title), `double space: ${JSON.stringify(title)}`);
  assert.ok(!/\s$/.test(title), `trailing space: ${JSON.stringify(title)}`);
});

test('the year is never glued to the name', () => {
  const title = carTitle({ year: 2022, make: 'Alfa Romeo', model: 'Tonale' });
  assert.ok(!/Tonale2022|2022Alfa/.test(title), `glued title: ${JSON.stringify(title)}`);
  assert.equal(title.split(' ').length, 4);
});

test('a record with nothing in it gives an empty string', () => {
  assert.equal(carTitle({ year: null, make: null, model: null }), '');
  assert.equal(carTitle({}), '');
});

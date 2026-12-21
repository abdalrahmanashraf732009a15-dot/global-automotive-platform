/**
 * The transmission filter's option list on /cars.
 *
 * The rail used to show the first four values the list held, so 23 of the
 * catalogue's 27 gearboxes could not be chosen at all. These tests hold the two
 * things that fix depends on: every value in the data is an option, and the order
 * does not depend on the order the rows arrive in.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/transmission-options.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { transmissionOptions } from '../src/lib/filter-options.ts';

const rows = (...values: (string | null | undefined)[]) =>
  values.map((transmission) => ({ transmission }));

test('every value in the data is an option, not the first four', () => {
  const data = rows(
    '7 gears, automatic',
    '7 gears, automatic',
    'CVT',
    '6-speed manual',
    '7-speed S tronic',
    '8-speed tiptronic',
    '4-speed automatic',
  );
  const options = transmissionOptions(data);
  assert.equal(options.length, 6);
  assert.deepEqual(
    options.slice().sort(),
    [
      '4-speed automatic',
      '6-speed manual',
      '7 gears, automatic',
      '7-speed S tronic',
      '8-speed tiptronic',
      'CVT',
    ].sort(),
  );
});

test('the order is count first, then the value by code unit', () => {
  const data = rows('b', 'a', 'c', 'a', 'c', 'c');
  assert.deepEqual(transmissionOptions(data), ['c', 'a', 'b']);
});

test('the same rows in a different order give the same list', () => {
  const a = rows('CVT', '7 gears, automatic', 'CVT', 'unknown', 'AT (CVT)');
  const b = rows('AT (CVT)', 'unknown', 'CVT', '7 gears, automatic', 'CVT');
  assert.deepEqual(transmissionOptions(a), transmissionOptions(b));
});

test('a row with no transmission is not an option', () => {
  const options = transmissionOptions(rows(null, undefined, '', 'CVT'));
  assert.deepEqual(options, ['CVT']);
});

test('a chosen value the data no longer holds keeps its place at the end', () => {
  const options = transmissionOptions(rows('CVT', 'CVT', '6-speed manual'), ['8-speed automatic']);
  assert.deepEqual(options, ['CVT', '6-speed manual', '8-speed automatic']);
});

test('a chosen value that is also in the data appears once', () => {
  const options = transmissionOptions(rows('CVT', 'CVT'), ['CVT']);
  assert.deepEqual(options, ['CVT']);
});

test('the catalogue snapshot: every gearbox value is offered, not the first four', () => {
  /* The rows the page receives are the API's, which serves the stored value; this test
     holds the rule the module owns — it offers every value it is given, whatever the
     data holds. The snapshot is read rather than a fixture so a change in the data shows
     up here instead of quietly shrinking the rail. */
  const snapshot = JSON.parse(
    readFileSync(new URL('../src/data/cars-pass.json', import.meta.url), 'utf8'),
  ) as { cars: { catalogue_eligible?: boolean; transmission?: string | null }[] };
  const catalogue = snapshot.cars.filter((c) => c.catalogue_eligible);
  const distinct = new Set(
    catalogue
      .map((c) => c.transmission)
      .filter((v): v is string => typeof v === 'string' && v !== ''),
  );
  const options = transmissionOptions(catalogue.map((c) => ({ transmission: c.transmission })));
  assert.ok(
    distinct.size > 4,
    `the catalogue holds more than the four the rail used to show (${distinct.size})`,
  );
  assert.equal(options.length, distinct.size, 'every one of them is an option');
  for (const value of distinct) assert.ok(options.includes(value), `${value} is offered`);
});

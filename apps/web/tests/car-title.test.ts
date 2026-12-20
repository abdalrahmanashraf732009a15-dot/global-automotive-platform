import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { carTitle } from '../src/lib/car-title.ts';

const page = readFileSync(
  fileURLToPath(new URL('../src/app/[locale]/cars/[id]/page.tsx', import.meta.url)),
  'utf8',
);
const css = readFileSync(fileURLToPath(new URL('../src/app/globals.css', import.meta.url)), 'utf8');

test('the title is the year, the make and the model with one space between them', () => {
  assert.equal(
    carTitle({ year: 2022, make: 'Alfa Romeo', model: 'Tonale' }),
    '2022 Alfa Romeo Tonale',
  );
});

test('the year is never glued to the model', () => {
  const title = carTitle({ year: 2022, make: 'Alfa Romeo', model: 'Tonale' });
  assert.ok(!/Tonale2022|2022Alfa/.test(title), `glued title: ${JSON.stringify(title)}`);
  assert.equal(title.split(' ').length, 4);
});

test('a year the record does not carry is left out, not printed empty', () => {
  assert.equal(carTitle({ year: null, make: 'Audi', model: 'A1' }), 'Audi A1');
  assert.equal(carTitle({ year: '', make: 'Audi', model: 'A1' }), 'Audi A1');
  assert.equal(carTitle({ make: 'Audi', model: 'A1' }), 'Audi A1');
});

test('no part produces a double space or a trailing space', () => {
  assert.equal(carTitle({ year: 2026, make: 'BMW', model: '3 Series' }), '2026 BMW 3 Series');
  assert.ok(!/\s{2}/.test(carTitle({ year: 2026, make: ' BMW ', model: ' 3 Series ' })));
  assert.equal(carTitle({ year: null, make: null, model: null }), '');
});

test('the heading draws the title as one run, with no separate year element', () => {
  assert.ok(/<bdi>\{title\}<\/bdi>/.test(page), 'the h1 renders the whole title inside one <bdi>');
  assert.ok(!page.includes('car-year'), 'no <span class="car-year"> is left in the page');
  assert.ok(!css.includes('.car-year'), 'no .car-year rule is left in the stylesheet');
});

test('the page title, the JSON-LD name and the heading all come from carTitle', () => {
  /* Three calls: the <title> and the image alt text from the API's record, and the
     one title the page body shares with the JSON-LD name and the <h1>. */
  const uses = page.split('carTitle(').length - 1;
  assert.equal(uses, 3, `expected three carTitle calls, found ${uses}`);
  assert.ok(/name: title,/.test(page), 'the JSON-LD name is the shared title');
  assert.ok(
    !/\[v\.year, v\.make, v\.model\]/.test(page),
    'no inline join of the three parts is left',
  );
  assert.ok(
    !/\$\{car\.year \?\? ''\} \$\{car\.make\}/.test(page),
    'the old JSON-LD template is gone',
  );
});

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

/* ---- the plain-text title: <title>, JSON-LD name, image alt ---- */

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

test('the three plain-text places all come from carTitle', () => {
  const uses = page.split('carTitle(').length - 1;
  assert.equal(uses, 3, `expected three carTitle calls, found ${uses}`);
  assert.ok(/name: title,/.test(page), 'the JSON-LD name is the shared title');
  assert.ok(/alt: carTitle\(/.test(page), 'the image alt is the shared title');
  assert.ok(
    !/\[v\.year, v\.make, v\.model\]/.test(page),
    'no inline join of the three parts is left',
  );
  assert.ok(
    !/\$\{car\.year \?\? ''\} \$\{car\.make\}/.test(page),
    'the old JSON-LD template is gone',
  );
});

/* ---- the heading: the year keeps its own element and its styling ---- */

/* The defect was a heading that drew "Alfa Romeo Tonale2022": two inline boxes
   with nothing between them. The fix is a real space character in the markup,
   not a margin, a padding or a gap — and it must not touch how the year looks,
   because that styling belongs to the design and not to this fix. */

test('the heading keeps the name in a bdi and the year in its own car-year span', () => {
  const heading = page.slice(page.indexOf('<h1>'), page.indexOf('</h1>'));
  assert.ok(/<bdi>\s*\{car\.make\} \{car\.model\}\s*<\/bdi>/.test(heading), heading);
  assert.ok(/<span className="car-year" dir="ltr">/.test(heading), heading);
});

test('a real space character sits between the name and the year', () => {
  const heading = page.slice(page.indexOf('<h1>'), page.indexOf('</h1>'));
  /* JSX drops whitespace that spans lines, so the space has to be explicit. */
  assert.ok(/\{' '\}/.test(heading), `no explicit space in the heading:\n${heading}`);
  assert.equal(heading.split("{' '}").length - 1, 1, 'exactly one space, not two');
});

test('a car with no year emits no space and no year element', () => {
  const heading = page.slice(page.indexOf('<h1>'), page.indexOf('</h1>'));
  /* The space and the span both live inside the year branch, so a null year leaves
     the heading as the name alone — no stray space at the end of the line. */
  const branch = /\{car\.year \? \(([\s\S]*?)\) : null\}/.exec(heading);
  assert.ok(branch, `the year is not behind a condition:\n${heading}`);
  assert.ok(branch![1]!.includes("{' '}"), 'the space is not inside the year branch');
  assert.ok(branch![1]!.includes('className="car-year"'), 'the span is not inside the year branch');
  const outside = heading.replace(branch![0], '');
  assert.ok(!outside.includes("{' '}"), 'a space is left outside the year branch');
});

test('the year keeps the design colour and weight, and carries no margin of its own', () => {
  const start = css.indexOf('.car-year {');
  const rule = css.slice(start, css.indexOf('}', start) + 1);
  assert.ok(rule.startsWith('.car-year {'), 'the .car-year rule is still in the stylesheet');
  assert.ok(/color: var\(--gap-fg-dim\);/.test(rule), rule);
  assert.ok(/font-weight: 600;/.test(rule), rule);
  /* The space is a text character, not spacing: no margin, padding or gap. */
  assert.ok(!/margin/.test(rule), `the rule still carries spacing: ${rule}`);
  assert.ok(!/padding/.test(rule), `the rule still carries spacing: ${rule}`);
});

test('the heading adds no spacing of its own', () => {
  const heading = page.slice(page.indexOf('<h1>'), page.indexOf('</h1>'));
  assert.ok(!/style=\{/.test(heading), 'no inline style on the heading');
  assert.ok(!/className="[^"]*\s?gap/.test(heading), 'no gap class on the heading');
});

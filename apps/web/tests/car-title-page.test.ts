/**
 * The car page's heading and its three plain-text places, read from the source.
 *
 * This is a source assertion, not a render. It reads page.tsx and globals.css as
 * text and checks what they say; it does not open a browser, does not measure the
 * drawn heading, and says nothing about glyphs, spacing in pixels, or what a
 * screen reader speaks.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const page = readFileSync(
  fileURLToPath(new URL('../src/app/[locale]/cars/[id]/page.tsx', import.meta.url)),
  'utf8',
);
const css = readFileSync(fileURLToPath(new URL('../src/app/globals.css', import.meta.url)), 'utf8');

const heading = page.slice(page.indexOf('<h1>'), page.indexOf('</h1>'));

test('the name stays in a bdi and the year in its own car-year span', () => {
  assert.ok(/<bdi>\s*\{car\.make\} \{car\.model\}\s*<\/bdi>/.test(heading), heading);
  assert.ok(/<span className="car-year" dir="ltr">/.test(heading), heading);
});

test('exactly one text space sits between the name and the year, inside the year branch', () => {
  assert.equal(heading.split("{' '}").length - 1, 1, 'exactly one space, not two');
  const branch = /\{car\.year \? \(([\s\S]*?)\) : null\}/.exec(heading);
  assert.ok(branch, `the year is not behind a condition:\n${heading}`);
  assert.ok(branch![1]!.includes("{' '}"), 'the space is not inside the year branch');
  const outside = heading.replace(branch![0], '');
  assert.ok(!outside.includes("{' '}"), 'a space is left outside the year branch');
});

test('the space sits between the name and the year, before the year span', () => {
  /* Inside the year branch is not enough: a space placed after </span> would sit
     there too. The order has to be the name, then the space, then the span. */
  const closeBdi = heading.indexOf('</bdi>');
  const space = heading.indexOf("{' '}");
  const span = heading.indexOf('<span className="car-year"');
  assert.ok(closeBdi !== -1, 'no </bdi> in the heading');
  assert.ok(span !== -1, 'no car-year span in the heading');
  assert.ok(space > closeBdi, 'the space is not after the name');
  assert.ok(space < span, 'the space is not before the year span');
});

test('the year itself is printed inside the car-year span', () => {
  const from = heading.indexOf('<span className="car-year"');
  const inner = heading.slice(from, heading.indexOf('</span>', from));
  assert.ok(/\{car\.year\}/.test(inner), `the span does not carry the year: ${inner}`);
});

test('the heading adds no spacing of its own', () => {
  assert.ok(!/style=\{/.test(heading), 'no inline style on the heading');
  assert.ok(!/className="[^"]*\s?gap/.test(heading), 'no gap class on the heading');
});

test('the year keeps its design colour and weight, and the rule carries no margin or padding', () => {
  const start = css.indexOf('.car-year {');
  const rule = css.slice(start, css.indexOf('}', start) + 1);
  assert.ok(rule.startsWith('.car-year {'), 'the .car-year rule is still in the stylesheet');
  assert.ok(/color: var\(--gap-fg-dim\);/.test(rule), rule);
  assert.ok(/font-weight: 600;/.test(rule), rule);
  assert.ok(!/margin/.test(rule), `the rule still carries spacing: ${rule}`);
  assert.ok(!/padding/.test(rule), `the rule still carries spacing: ${rule}`);
});

test('the three plain-text places all come from carTitle', () => {
  const uses = page.split('carTitle(').length - 1;
  assert.equal(uses, 3, `expected three carTitle calls, found ${uses}`);
  assert.ok(/title: carTitle\(/.test(page), 'the metadata title is the shared title');
  assert.ok(/alt: carTitle\(/.test(page), 'the image alt is the shared title');
  assert.ok(/name: carTitle\(/.test(page), 'the JSON-LD name is the shared title');
  assert.ok(
    !/\[v\.year, v\.make, v\.model\]/.test(page),
    'no inline join of the three parts is left',
  );
  assert.ok(
    !/\$\{car\.year \?\? ''\} \$\{car\.make\}/.test(page),
    'the old JSON-LD template is gone',
  );
});

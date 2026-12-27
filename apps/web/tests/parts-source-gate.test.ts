/**
 * The part page's own gate on the attributed description, read from the source.
 *
 * The description a part carries names the catalogue it was read from ("Read from the
 * NGK ... printed page 182"), so it is attribution in prose. The API answers it only
 * for a source the allowlist publishes; this file checks that the page does not draw
 * it on its own when that row is silent, which would put the sentence back on screen
 * after the API had withheld it.
 *
 * This is a source assertion, not a render: it reads the page as text.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const page = readFileSync(
  fileURLToPath(new URL('../src/app/[locale]/parts/[slug]/page.tsx', import.meta.url)),
  'utf8',
);

test('the description section is drawn only for a source the page may name', () => {
  const branch = /\{part\.description[^?]*\? \(/.exec(page);
  assert.ok(branch, 'no conditional section around the description');
  assert.match(
    branch![0],
    /part\.description && part\.sourceName \?/,
    `the description is drawn without asking whether its source may be named:\n${branch![0]}`,
  );
});

test('the source line keeps its own withheld state', () => {
  assert.match(page, /\{part\.sourceName \?\? t\('sourceWithheld'\)\}/);
});

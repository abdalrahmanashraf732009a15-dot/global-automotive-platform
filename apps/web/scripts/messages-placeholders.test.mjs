/**
 * ICU placeholder names must stay plain ASCII identifiers.
 *
 * The bidi pass that isolates Latin tokens inside Arabic strings
 * (tools/i18n/check-bidi.mjs) works on the rendered text, and a message is also
 * code: `{count}` is an ICU argument, not prose. Wrapping the name itself in
 * isolation characters turns `{count}` into `{<LRI>count<PDI>}`, which no longer
 * matches the argument the component passes, so next-intl falls back and the page
 * prints the key path ("cars.count") where a number belongs.
 *
 * This test fails on that defect and passes when every placeholder name is plain.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const LOCALES = ['ar', 'en'];
// Bidi controls that must never sit inside a placeholder name.
const INVISIBLES = [
  '\u200e',
  '\u200f',
  '\u202a',
  '\u202b',
  '\u202c',
  '\u202d',
  '\u202e',
  '\u2066',
  '\u2067',
  '\u2068',
  '\u2069',
];
const BRACES = /\{([^{}]*)\}/g;

function strings(node, path = []) {
  if (typeof node === 'string') return [{ path: path.join('.'), value: node }];
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([k, v]) => strings(v, [...path, k]));
  }
  return [];
}

for (const locale of LOCALES) {
  test(`${locale}.json: every ICU placeholder name is a plain identifier`, () => {
    const messages = JSON.parse(
      readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'),
    );
    const bad = [];
    for (const { path, value } of strings(messages)) {
      for (const match of value.matchAll(BRACES)) {
        const name = match[1];
        // Plural/select syntax carries a comma; only the name before it matters.
        const head = name.split(',')[0];
        const hasInvisible = INVISIBLES.some((ch) => head.includes(ch));
        const looksLikeArgument = /^[A-Za-z_][A-Za-z0-9_]*$/.test(head);
        if (hasInvisible || !looksLikeArgument) {
          bad.push(`${path}: {${name}} (argument "${head}" is not a plain identifier)`);
        }
      }
    }
    assert.deepEqual(
      bad,
      [],
      `placeholder names must be plain ASCII identifiers:\n${bad.join('\n')}`,
    );
  });
}

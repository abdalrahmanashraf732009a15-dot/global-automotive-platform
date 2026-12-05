/**
 * The ICU placeholder names in two Arabic measurement strings must stay plain ASCII.
 *
 * The bidi pass in e494584 isolated the Latin tokens in ar.json with LRI/PDI (U+2066/U+2069).
 * On an ICU message it wrapped the argument name too, so `{lod}` became `{<LRI>lod<PDI>}`, which
 * no longer matches the argument the component passes: next-intl falls back and the page prints
 * the key path instead of the number. This test covers the /studio/measure strings
 * (studioMeasure.running and studioMeasure.line); the cars strings are fixed in their own PR.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const KEYS = ['studioMeasure.running', 'studioMeasure.line'];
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

function at(node, path) {
  return path.split('.').reduce((acc, k) => (acc == null ? acc : acc[k]), node);
}

test('ar.json: the studioMeasure ICU placeholder names are plain identifiers', () => {
  const messages = JSON.parse(
    readFileSync(new URL('../messages/ar.json', import.meta.url), 'utf8'),
  );
  const bad = [];
  const seen = [];
  for (const key of KEYS) {
    const value = at(messages, key);
    assert.equal(typeof value, 'string', `${key} is missing from ar.json`);
    for (const match of value.matchAll(/\{([^{}]*)\}/g)) {
      const head = match[1].split(',')[0];
      seen.push(head);
      const hasInvisible = INVISIBLES.some((ch) => head.includes(ch));
      const plain = /^[A-Za-z_][A-Za-z0-9_]*$/.test(head);
      if (hasInvisible || !plain)
        bad.push(`${key}: {${match[1]}} (argument "${head}" is not a plain identifier)`);
    }
  }
  // A guard against the test passing because a string lost its placeholders entirely.
  assert.ok(
    seen.length >= 7,
    `expected at least 7 placeholders across ${KEYS.join(', ')}, saw ${seen.length}`,
  );
  assert.deepEqual(
    bad,
    [],
    `placeholder names must be plain ASCII identifiers:\n${bad.join('\n')}`,
  );
});

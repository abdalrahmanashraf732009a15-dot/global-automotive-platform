import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/* A run of digits and Latin letters is one token to the bidi algorithm only while
   nothing splits it. An isolation range opened or closed in the middle of a run
   ("3" outside, "D" inside) hands the two halves to two different runs, and in an
   RTL line the halves are drawn in the wrong order: the studio link printed "D3".
   tools/i18n/check-bidi.mjs cannot see this, because after the split there is no
   unisolated Latin letter left to report.

   So the rule here is the one the component's own markup already follows: an
   isolate boundary may sit next to Arabic text, punctuation or a space, never
   between two characters that belong to the same token. */

const LRI = '\u2066';
const PDI = '\u2069';

const arMessages = JSON.parse(
  readFileSync(fileURLToPath(new URL('../messages/ar.json', import.meta.url)), 'utf8'),
) as unknown;

const ARABIC = /[\u0600-\u06FF]/;
const TOKEN_CHAR = /[0-9A-Za-z]/;

function strings(value: unknown, path = ''): { path: string; text: string }[] {
  if (typeof value === 'string') return [{ path, text: value }];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    strings(child, path ? `${path}.${key}` : key),
  );
}

/* The offsets of every boundary that falls inside a token. */
function splitBoundaries(text: string): number[] {
  const found: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (char === LRI && i > 0 && TOKEN_CHAR.test(text[i - 1]!)) found.push(i);
    if (char === PDI && i + 1 < text.length && TOKEN_CHAR.test(text[i + 1]!)) found.push(i);
  }
  return found;
}

const arabicStrings = strings(arMessages).filter((entry) => ARABIC.test(entry.text));

test('the Arabic messages carry strings to check', () => {
  assert.ok(arabicStrings.length > 1000, `only ${arabicStrings.length} Arabic strings found`);
});

test('no isolation boundary splits a token in the Arabic messages', () => {
  const offenders = arabicStrings
    .map((entry) => ({ path: entry.path, text: entry.text, at: splitBoundaries(entry.text) }))
    .filter((entry) => entry.at.length > 0)
    .map((entry) => {
      const at = entry.at[0]!;
      return `${entry.path}: ${JSON.stringify(entry.text.slice(Math.max(0, at - 14), at + 14))}`;
    });
  assert.deepEqual(offenders, [], `an isolate splits a token in:\n  ${offenders.join('\n  ')}`);
});

test('the studio link isolates "3D" as one token', () => {
  const messages = arMessages as { car: Record<string, string> };
  const value = messages.car.customize!;
  assert.ok(
    value.includes(`${LRI}3D${PDI}`),
    `expected one isolate around "3D", got ${JSON.stringify(value)}`,
  );
  assert.equal(value.split(LRI).length - 1, 1, 'exactly one isolation range');
  assert.equal(value.split(PDI).length - 1, 1, 'exactly one closing isolate');
  assert.ok(!splitBoundaries(value).length, 'no boundary inside a token');
});

test('the English studio link keeps the same words', () => {
  const enMessages = JSON.parse(
    readFileSync(fileURLToPath(new URL('../messages/en.json', import.meta.url)), 'utf8'),
  ) as { car: Record<string, string> };
  assert.equal(enMessages.car.customize, 'Customize in 3D Studio');
});

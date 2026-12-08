// The reviewed dialect list and the Arabic glossary, as a test.
//
// What this file is. The owner asked on 2026-12-08 for every user-facing string to be
// Modern Standard Arabic, and named the forms he had caught himself: «عربيتك»,
// «لها زي ما سيبتها», and in the order's own examples «عربيات», «مفيهوش», «اختار»,
// «دور على», «الجراج». That list is written here as data, with the approved form next
// to each entry, and the test fails if a banned form reaches a message or if an
// approved term disappears from the file that should carry it.
//
// What this file is NOT. It is not an oracle for style, and a green run here does not
// mean the Arabic is good. A word list cannot tell fluent wrong-register MSA from
// fluent right-register MSA, cannot judge tone, cannot catch a translation that is
// grammatically perfect and says the wrong thing about the product, and cannot see a
// dialect form nobody has listed yet. Those stay a human read, and the report says so.
// The list below is the part a machine can hold: the forms we know about, and the
// glossary the site has standardised on.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const MESSAGES = fileURLToPath(new URL('../messages/', import.meta.url));
const load = (locale) => JSON.parse(readFileSync(join(MESSAGES, `${locale}.json`), 'utf8'));

/** Every leaf string, as path -> text. */
function leaves(node, path = '', out = []) {
  if (typeof node === 'string') out.push([path, node]);
  else if (Array.isArray(node)) node.forEach((v, i) => leaves(v, `${path}[${i}]`, out));
  else if (node && typeof node === 'object')
    for (const [k, v] of Object.entries(node)) leaves(v, path ? `${path}.${k}` : k, out);
  return out;
}

import { DIALECT, GLOSSARY, mentions } from './arabic-review.mjs';

/** Values that carry no Arabic on purpose: identifiers, numbers, names, tech terms. */
const NOT_PROSE = [
  // The wordmark itself: rendered as "YOUR" + "CAR" in layout.tsx and used in the
  // metadata title template, Latin in both locales on purpose. The Arabic name sits
  // next to it in werks.brandName, which is checked as prose.
  /^brand$/,
  /\.k$/,
  /\.num$/,
  /^werks\.catalog\.brands\[\d+\]$/,
  /^werks\.mods\.parts\[\d+\]$/,
  /^werks\.(brandName|langShort|footer\.rights)$/,
  /^studio\.(testSport|testSuv)$/,
  /^studioMeasure\.diagWebgl2?$/,
  // A language switch names the language it leads to in that language, so the Arabic
  // file carries the Latin word "English" on purpose. nav is a reserved namespace
  // with no reader yet; it keeps the same value the header uses.
  /^nav\.language$/,
];

test('no message carries a dialect form from the reviewed list', () => {
  const found = [];
  for (const locale of ['ar', 'en']) {
    for (const [key, text] of leaves(load(locale))) {
      for (const { form, standard } of DIALECT) {
        if (mentions(text, form))
          found.push(`${locale}.json ${key}: "${form}" should be "${standard}"`);
      }
    }
  }
  assert.deepEqual(found, [], `dialect forms reached the messages:\n${found.join('\n')}`);
});

test('every approved glossary term is still in use', () => {
  const ar = leaves(load('ar'));
  for (const { term, meaning } of GLOSSARY) {
    const used = ar.some(([, text]) => mentions(text, term));
    assert.ok(
      used,
      `the glossary term "${term}" (${meaning}) is no longer used anywhere in ar.json`,
    );
  }
});

test('no Arabic message is left as Latin-only prose', () => {
  const suspicious = [];
  for (const [key, text] of leaves(load('ar'))) {
    if (/[\u0600-\u06FF]/.test(text)) continue;
    if (NOT_PROSE.some((pattern) => pattern.test(key))) continue;
    suspicious.push(`${key} = "${text}"`);
  }
  assert.deepEqual(
    suspicious,
    [],
    `these Arabic messages carry no Arabic and are not identifiers or names:\n${suspicious.join('\n')}`,
  );
});

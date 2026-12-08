// Renders the Arabic messages the way the app renders them, so a string that cannot
// render fails here instead of on a page.
//
// Why this exists. A placeholder and its bidi isolation can be spelled two ways:
// `{⁦count⁩}` puts the isolate characters inside the braces, so the ICU argument name
// becomes "⁦count⁩" and the value never arrives; `⁦{count}⁩` isolates the rendered number,
// which is what Arabic needs and what the app passes. Both spellings pass
// tools/i18n/check-bidi.mjs, so the bidi gate cannot tell them apart. This test can.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createTranslator } from 'next-intl';

const messages = JSON.parse(
  readFileSync(fileURLToPath(new URL('../messages/ar.json', import.meta.url)), 'utf8'),
);
const t = createTranslator({ locale: 'ar', messages });

// U+2066 LEFT-TO-RIGHT ISOLATE and U+2069 POP DIRECTIONAL ISOLATE.
const LRI = '\u2066';
const PDI = '\u2069';

const cases = [
  { key: 'cars.count.few', values: { count: 5 }, number: '5' },
  { key: 'cars.showCount.many', values: { count: 11 }, number: '11' },
  { key: 'cars.level', values: { level: 2 }, number: '2' },
  { key: 'studioMeasure.running', values: { lod: 0 }, number: '0' },
  {
    key: 'studioMeasure.line',
    values: { lod: 1, median: 58, p5: 41, p95: 63, loadMs: 2400, tris: 114070 },
    number: '1',
  },
];

for (const { key, values, number } of cases) {
  test(`${key} renders the number inside the isolation characters`, () => {
    const out = t(key, values);
    assert.equal(typeof out, 'string');
    assert.ok(
      out.includes(`${LRI}${number}${PDI}`),
      `${key} must render ${JSON.stringify(number)} between U+2066 and U+2069, got ${JSON.stringify(out)}`,
    );
    assert.ok(!out.includes('{'), `${key} left an unrendered placeholder: ${JSON.stringify(out)}`);
  });
}

// The count strings carry one message per Arabic plural category, and the component asks
// Intl.PluralRules for the category. This walks the categories a catalogue really shows,
// so a wrong word next to a number fails here rather than on the page.
test('cars.count agrees with the count it is given', () => {
  const rules = new Intl.PluralRules('ar');
  const expected = [
    [0, 'لا توجد سيارات'],
    [1, 'سيارة واحدة'],
    [2, 'سيارتان'],
    [3, `${LRI}3${PDI} سيارات`],
    [5, `${LRI}5${PDI} سيارات`],
    [10, `${LRI}10${PDI} سيارات`],
    [11, `${LRI}11${PDI} سيارة`],
    [99, `${LRI}99${PDI} سيارة`],
    [100, `${LRI}100${PDI} سيارة`],
  ];
  for (const [count, want] of expected) {
    const got = t(`cars.count.${rules.select(count)}`, { count });
    assert.equal(got, want, `cars.count for ${count}`);
  }
});

test('cars.showCount agrees with the count it is given', () => {
  const rules = new Intl.PluralRules('ar');
  const expected = [
    [1, 'عرض سيارة واحدة'],
    [2, 'عرض سيارتين'],
    [5, `عرض ${LRI}5${PDI} سيارات`],
    [11, `عرض ${LRI}11${PDI} سيارة`],
  ];
  for (const [count, want] of expected) {
    const got = t(`cars.showCount.${rules.select(count)}`, { count });
    assert.equal(got, want, `cars.showCount for ${count}`);
  }
});

test('the spelling with the isolation inside the braces cannot render', () => {
  // This is the other spelling, kept as a negative case: it is the reason the isolate
  // characters sit outside the braces. If someone reverts the messages to it, the tests
  // above fail; this one states why in one place.
  const wrong = createTranslator({
    locale: 'ar',
    messages: { cars: { count: `{${LRI}count${PDI}} سيارات` } },
  });
  // next-intl logs FORMATTING_ERROR for a missing ICU argument and falls back to the key
  // instead of throwing, so keep the expected log out of the test output.
  const { error } = console;
  console.error = () => {};
  let out;
  try {
    out = wrong('cars.count', { count: 5 });
  } finally {
    console.error = error;
  }
  assert.ok(
    !out.includes(`${LRI}5${PDI}`),
    `the value must not arrive: the ICU argument name is "\u2066count\u2069", got ${JSON.stringify(out)}`,
  );
  assert.equal(out, 'cars.count', 'next-intl falls back to the message key when it cannot format');
});

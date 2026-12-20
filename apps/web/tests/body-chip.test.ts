/**
 * The body filter's chips on /cars (one of the four is not Arabic).
 *
 * `ui.body_suv` says «دفع رباعي», a drivetrain rather than a body style. The chip for
 * SUV prints "SUV" in Latin capitals and is isolated; the other three keep the site's
 * own words, and nothing else about the filter changes.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/body-chip.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODY_CHIP_KEYS, bodyChipLabel } from '../src/lib/body-chip.ts';

/* The Arabic catalogue's own strings, read from the message file so the test fails if
   someone "fixes" body_suv there and leaves this module behind. */
import { readFileSync } from 'node:fs';
const ar = JSON.parse(readFileSync(new URL('../messages/ar.json', import.meta.url), 'utf8')) as {
  ui: Record<string, string>;
};
const ui = (key: string) => ar.ui[key] ?? key;

test('the SUV chip is Latin capitals, isolated, and not the drivetrain word', () => {
  const chip = bodyChipLabel('suv', ui);
  assert.equal(chip.text, 'SUV');
  assert.equal(chip.ltr, true);
  assert.notEqual(chip.text, ar.ui.body_suv);
});

test('the other three chips keep the site’s own words and are not isolated', () => {
  for (const key of ['coupe', 'sedan', 'hatchback'] as const) {
    const chip = bodyChipLabel(key, ui);
    assert.equal(chip.text, ar.ui[`body_${key}`], `${key} prints ui.body_${key}`);
    assert.equal(chip.ltr, false, `${key} is Arabic, so it is not isolated`);
  }
});

test('the filter offers exactly the four bodies it did before', () => {
  assert.deepEqual([...BODY_CHIP_KEYS], ['coupe', 'suv', 'sedan', 'hatchback']);
});

test('ui.body_suv is left alone: the chip is where the exception lives', () => {
  assert.equal(ar.ui.body_suv, 'دفع رباعي');
});

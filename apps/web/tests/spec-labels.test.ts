import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { specLabel, unlabelled } from '../src/lib/spec-labels.ts';

const arMessages = JSON.parse(
  readFileSync(fileURLToPath(new URL('../messages/ar.json', import.meta.url)), 'utf8'),
) as { ui: Record<string, string> };
const enMessages = JSON.parse(
  readFileSync(fileURLToPath(new URL('../messages/en.json', import.meta.url)), 'utf8'),
) as { ui: Record<string, string> };

/* The module returns a key; these helpers do what a reader does — resolve it. */
const ar = (label: { key?: string; text?: string } | null) =>
  label == null
    ? null
    : 'key' in label && label.key
      ? arMessages.ui[label.key]
      : (label.text ?? null);
const en = (label: { key?: string; text?: string } | null) =>
  label == null
    ? null
    : 'key' in label && label.key
      ? enMessages.ui[label.key]
      : (label.text ?? null);

const data = JSON.parse(
  readFileSync(fileURLToPath(new URL('../src/data/cars-pass.json', import.meta.url)), 'utf8'),
) as { cars: Array<Record<string, unknown>> };

test('a body style resolves to the word the message files carry', () => {
  const cases: Array<[string, string, string]> = [
    ['mpv', 'spec_body_mpv', 'سيارة متعددة الأغراض'],
    ['estate', 'spec_body_estate', 'عربة'],
    ['wagon', 'spec_body_wagon', 'ستيشن'],
    ['sedan', 'spec_body_sedan', 'سيدان'],
    ['hatchback', 'spec_body_hatchback', 'هاتشباك'],
    ['coupe', 'spec_body_coupe', 'كوبيه'],
    ['roadster', 'spec_body_roadster', 'رودستر'],
  ];
  for (const [value, key, arabic] of cases) {
    const label = specLabel('body', value, 'ar');
    assert.deepEqual(label, { key, ltr: false }, value);
    assert.equal(ar(label), arabic, value);
  }
});

test('the label module imports no message catalogue', () => {
  /* The rule that keeps both files out of the client graph. */
  const source = readFileSync(
    fileURLToPath(new URL('../src/lib/spec-labels.ts', import.meta.url)),
    'utf8',
  );
  assert.ok(!/from '.*messages\/(ar|en)\.json'/.test(source), 'no catalogue import');
  assert.ok(!/require\(.*messages/.test(source), 'no catalogue require');
});

test('SUV is the approved label, in Latin capitals, marked for LTR isolation', () => {
  assert.deepEqual(specLabel('body', 'suv', 'ar'), { text: 'SUV', ltr: true });
  assert.deepEqual(specLabel('body', 'SUV', 'ar'), { text: 'SUV', ltr: true });
  assert.deepEqual(specLabel('body', 'suv', 'en'), { text: 'SUV', ltr: true });
});

test('the record values in the snapshot all have an approved label', () => {
  const cars = data.cars;
  const body = cars.map((c) => c.body_type_canonical as string | null);
  const fuel = cars.map((c) => c.fuel_type_canonical as string | null);
  const drive = cars.map((c) => c.drivetrain as string | null);
  assert.deepEqual(unlabelled('body', body), [], 'body styles without a label');
  assert.deepEqual(unlabelled('fuel', fuel), [], 'fuel types without a label');
  assert.deepEqual(unlabelled('drive', drive), [], 'drivetrains without a label');
});

test('fuel and drivetrain resolve to Arabic, never the raw record value', () => {
  assert.equal(ar(specLabel('fuel', 'petrol', 'ar')), 'بنزين');
  assert.equal(ar(specLabel('fuel', 'plug_in_hybrid', 'ar')), 'هايبرد قابل للشحن');
  assert.equal(ar(specLabel('drive', 'Front wheel drive', 'ar')), 'دفع أمامي');
  assert.equal(ar(specLabel('drive', 'All wheel drive', 'ar')), 'دفع رباعي');
});

test('the two four-wheel values keep different keys, and the same Arabic', () => {
  /* all-wheel drive and four-wheel drive are different English words for one Arabic word,
     so they are two keys; AWD and 4WD therefore resolve to different keys too. */
  assert.equal(specLabel('drive', 'awd', 'ar')?.key, 'spec_drive_all_wheel');
  assert.equal(specLabel('drive', '4wd', 'ar')?.key, 'spec_drive_four_wheel');
  assert.equal(ar(specLabel('drive', 'awd', 'ar')), 'دفع رباعي');
  assert.equal(ar(specLabel('drive', '4wd', 'ar')), 'دفع رباعي');
  assert.equal(en(specLabel('drive', 'awd', 'en')), 'all-wheel drive');
  assert.equal(en(specLabel('drive', '4wd', 'en')), 'four-wheel drive');
});

test('the gearbox is printed exactly as the record states it', () => {
  const raw = '7 gears, automatic transmission DSG';
  const label = specLabel('transmission', raw, 'ar');
  assert.equal(label?.text, raw, 'no translation, no shortening, no added word');
  assert.equal(label?.ltr, true, 'free text is Latin and must be isolated');
});

test('nothing is inferred from the gearbox text: no added "dual", no gear count rewrite', () => {
  const cases = [
    '7 gears, automatic transmission DSG',
    '8-speed automatic',
    '6 gears, manual transmission',
    'CVT',
    'e-CVT transaxle, planetary',
  ];
  for (const raw of cases) {
    const label = specLabel('transmission', raw, 'ar');
    assert.equal(label?.text, raw, raw);
  }
});

test('a gearbox value that is empty prints nothing rather than a guessed word', () => {
  assert.equal(specLabel('transmission', null, 'ar'), null);
  assert.equal(specLabel('transmission', '   ', 'ar'), null);
});

test('leading and trailing spaces are kept, not trimmed', () => {
  const raw = '  6 gears, manual transmission  ';
  const label = specLabel('transmission', raw, 'ar');
  assert.equal(label?.text, raw);
  assert.equal(label?.ltr, true);
});

test('a gearbox value that is not Latin is still isolated', () => {
  const raw = 'أوتوماتيك ٧ سرعات';
  const label = specLabel('transmission', raw, 'ar');
  assert.equal(label?.text, raw, 'the text is not translated or reordered');
  assert.equal(label?.ltr, true, 'the isolation does not depend on the script');
});

test('a mixed value keeps both scripts exactly', () => {
  const raw = '7 gears أوتوماتيك DSG';
  const label = specLabel('transmission', raw, 'ar');
  assert.equal(label?.text, raw);
  assert.equal(label?.ltr, true);
});

test('an unknown value carries no key, and the caller prints the record value', () => {
  assert.deepEqual(specLabel('body', 'targa', 'ar'), { key: '', ltr: true });
  assert.equal(ar(specLabel('body', 'targa', 'ar')), null, 'nothing to resolve, nothing invented');
  assert.equal(specLabel('body', '', 'ar'), null);
  assert.equal(specLabel('body', null, 'ar'), null);
});

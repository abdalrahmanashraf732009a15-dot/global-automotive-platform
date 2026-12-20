import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { specLabel, unlabelled } from '../src/lib/spec-labels.ts';

const data = JSON.parse(
  readFileSync(fileURLToPath(new URL('../src/data/cars-pass.json', import.meta.url)), 'utf8'),
) as { cars: Array<Record<string, unknown>> };

test('the body-style words are the ones already written in the Arabic catalogue', () => {
  /* ui.body_* in apps/web/messages/ar.json is the written source; the table copies it. */
  assert.equal(specLabel('body', 'mpv', 'ar')?.text, 'سيارة متعددة الأغراض');
  assert.equal(specLabel('body', 'estate', 'ar')?.text, 'عربة');
  assert.equal(specLabel('body', 'wagon', 'ar')?.text, 'ستيشن');
  assert.equal(specLabel('body', 'sedan', 'ar')?.text, 'سيدان');
  assert.equal(specLabel('body', 'hatchback', 'ar')?.text, 'هاتشباك');
  assert.equal(specLabel('body', 'coupe', 'ar')?.text, 'كوبيه');
  assert.equal(specLabel('body', 'roadster', 'ar')?.text, 'رودستر');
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

test('fuel and drivetrain print Arabic, never the raw record value', () => {
  assert.equal(specLabel('fuel', 'petrol', 'ar')?.text, 'بنزين');
  assert.equal(specLabel('fuel', 'plug_in_hybrid', 'ar')?.text, 'هايبرد قابل للشحن');
  assert.equal(specLabel('drive', 'Front wheel drive', 'ar')?.text, 'دفع أمامي');
  assert.equal(specLabel('drive', 'All wheel drive', 'ar')?.text, 'دفع رباعي');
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

test('an unknown value is passed through and marked Latin, never invented', () => {
  assert.deepEqual(specLabel('body', 'targa', 'ar'), { text: 'targa', ltr: true });
  assert.equal(specLabel('body', '', 'ar'), null);
  assert.equal(specLabel('body', null, 'ar'), null);
});

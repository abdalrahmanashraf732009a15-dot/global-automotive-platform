import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { specLabel, transmissionLabel, unlabelled } from '../src/lib/spec-labels.ts';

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

test('a gearbox stated as free text becomes one approved form', () => {
  assert.equal(transmissionLabel('7 gears, automatic transmission DSG', 'ar').text, 'أوتوماتيك مزدوج 7 سرعات');
  assert.equal(transmissionLabel('8-speed automatic', 'ar').text, 'أوتوماتيك 8 سرعات');
  assert.equal(transmissionLabel('6 gears, manual transmission', 'ar').text, 'مانيوال 6 سرعات');
  assert.equal(transmissionLabel('CVT', 'ar').text, 'CVT');
  assert.equal(transmissionLabel('7 gears, automatic transmission DSG', 'en').text, '7-speed dual-clutch');
});

test('a gearbox the parser does not recognise keeps the record words', () => {
  const raw = 'torque converter, six forward ratios';
  const label = transmissionLabel(raw, 'ar');
  assert.equal(label.text, raw);
  assert.equal(label.ltr, true);
});

test('an unknown value is passed through and marked Latin, never invented', () => {
  assert.deepEqual(specLabel('body', 'targa', 'ar'), { text: 'targa', ltr: true });
  assert.equal(specLabel('body', '', 'ar'), null);
  assert.equal(specLabel('body', null, 'ar'), null);
});

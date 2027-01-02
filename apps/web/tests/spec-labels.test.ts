import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveSpecLabel, specLabel, unlabelled } from '../src/lib/spec-labels.ts';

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

test('gasoline and the closed gearbox values print their approved Arabic label', () => {
  assert.equal(ar(specLabel('fuel', 'gasoline', 'ar')), 'بنزين');
  assert.equal(ar(specLabel('fuel', 'Gasoline', 'ar')), 'بنزين');
  assert.equal(ar(specLabel('transmission', 'manual', 'ar')), 'يدوي');
  assert.equal(ar(specLabel('transmission', 'automatic', 'ar')), 'أوتوماتيك');
  assert.equal(en(specLabel('transmission', 'manual', 'en')), 'manual');
  assert.deepEqual(unlabelled('fuel', ['gasoline', 'petrol']), []);
  assert.deepEqual(unlabelled('transmission', ['manual', 'automatic']), []);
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

test('an unknown value prints the record value, as it did before the words moved', () => {
  assert.deepEqual(specLabel('body', 'speedster', 'ar'), { text: 'speedster', ltr: true });
  assert.equal(specLabel('body', '', 'ar'), null);
  assert.equal(specLabel('body', null, 'ar'), null);
});

/* Reader level: the string a visitor actually sees, produced the way the two readers produce
   it (resolveSpecLabel with the translator, then the LRI/PDI isolation). */
const messagesFor = (loc: 'ar' | 'en') => (loc === 'ar' ? arMessages : enMessages).ui;
const shown = (kind: 'body' | 'fuel' | 'drive', raw: string, loc: 'ar' | 'en') => {
  const resolved = resolveSpecLabel(
    specLabel(kind, raw, loc),
    (key) => messagesFor(loc)[key] ?? '',
  );
  if (resolved == null) return null;
  return {
    text: resolved.text,
    isolated: resolved.ltr ? `\u2066${resolved.text}\u2069` : resolved.text,
  };
};

test('an unknown value still shows on the card and the page: Latin, Arabic and mixed', () => {
  /* The regression this guards: returning a key for an unapproved value would have resolved
     to null and dropped the value from the card, where it used to print. */
  const cases: Array<['body' | 'fuel' | 'drive', string, boolean]> = [
    ['body', 'speedster', true],
    ['body', 'بيك أب', false],
    ['body', 'SUV Coupé', true],
    ['fuel', 'hydrogen', true],
    ['drive', 'track-only RWD', true],
  ];
  for (const [kind, raw, ltr] of cases) {
    for (const loc of ['ar', 'en'] as const) {
      const out = shown(kind, raw, loc);
      assert.ok(out, `${kind} ${raw} must print something`);
      assert.equal(out.text, raw.trim(), `${kind} ${raw} (${loc}) prints the record value`);
      assert.equal(
        out.isolated,
        ltr ? `\u2066${raw.trim()}\u2069` : raw.trim(),
        `${kind} ${raw} (${loc}) isolation`,
      );
    }
  }
});

test('an empty or missing value still prints nothing', () => {
  assert.equal(shown('body', '   ', 'ar'), null);
  assert.equal(
    resolveSpecLabel(specLabel('body', null, 'ar'), (k) => k),
    null,
  );
});

test('a known value is resolved through the translator, and isolated only when Latin', () => {
  const arabic = shown('body', 'sedan', 'ar');
  assert.deepEqual(arabic, { text: 'سيدان', isolated: 'سيدان' });
  const latin = shown('body', 'suv', 'ar');
  assert.deepEqual(latin, { text: 'SUV', isolated: '\u2066SUV\u2069' });
  /* Fuel and drive labels carry no ltr flag — the same as before the words moved — so a
     Latin one is printed as it is. Only SUV and free text are isolated. */
  const english = shown('fuel', 'plug_in_hybrid', 'en');
  assert.deepEqual(english, { text: 'plug-in hybrid', isolated: 'plug-in hybrid' });
});

test('aspiration and segment resolve to approved labels in both locales', () => {
  assert.equal(ar(specLabel('aspiration', 'naturally_aspirated', 'ar')), 'تنفس طبيعي');
  assert.equal(ar(specLabel('aspiration', 'turbocharged', 'ar')), 'تيربو');
  assert.equal(en(specLabel('aspiration', 'supercharged', 'en')), 'supercharged');
  assert.equal(ar(specLabel('segment', 'economy', 'ar')), 'اقتصادية');
  assert.equal(ar(specLabel('segment', 'mid', 'ar')), 'متوسطة');
  assert.equal(en(specLabel('segment', 'luxury', 'en')), 'luxury');
  assert.deepEqual(unlabelled('aspiration', ['turbocharged', 'electric_motor']), [
    'electric_motor',
  ]);
  assert.equal(ar(specLabel('segment', 'supercar', 'ar')), 'سوبر كار');
  assert.deepEqual(unlabelled('segment', ['mid', 'supercar']), []);
});

test('electrification, body subtype and other_documented resolve, never raw', () => {
  assert.equal(ar(specLabel('electrification', 'mild_hybrid', 'ar')), 'هايبرد خفيف');
  assert.equal(en(specLabel('electrification', 'battery_electric', 'en')), 'battery electric');
  assert.equal(ar(specLabel('bodySubtype', 'crossover', 'ar')), 'كروس أوفر');
  assert.equal(ar(specLabel('body', 'other_documented', 'ar')), 'أخرى موثقة');
  assert.equal(en(specLabel('segment', 'other_documented', 'en')), 'other (documented)');
  assert.deepEqual(unlabelled('electrification', ['mild_hybrid', 'none']), []);
  assert.deepEqual(unlabelled('bodySubtype', ['crossover']), []);
});

test('missing-value sentinels print nothing, so callers state the localised missing state', () => {
  for (const raw of ['unknown', 'Unknown', ' UNKNOWN ', 'not_recorded', 'not_stated', 'n/a']) {
    assert.equal(specLabel('transmission', raw, 'ar'), null, raw);
    assert.equal(specLabel('transmission', raw, 'en'), null, raw);
    assert.equal(specLabel('body', raw, 'ar'), null, raw);
    assert.equal(specLabel('fuel', raw, 'en'), null, raw);
  }
  assert.deepEqual(unlabelled('body', ['unknown', 'speedster']), ['speedster']);
});

test('live facet body values outside the canonical set resolve to Arabic, never raw', () => {
  /* Batch 11: catalogue body tiles printed «bus»/«minivan» raw in Arabic. */
  const cases: Array<[string, string, string]> = [
    ['bus', 'حافلة', 'bus'],
    ['minibus', 'حافلة صغيرة', 'minibus'],
    ['minivan', 'ميني فان', 'minivan'],
    ['mini van', 'ميني فان', 'minivan'],
    ['microvan', 'ميكرو فان', 'microvan'],
    ['crossover', 'كروس أوفر', 'crossover'],
    ['saloon', 'سيدان', 'sedan'],
    ['cabriolet', 'مكشوفة', 'convertible'],
    ['station wagon (estate)', 'ستيشن', 'estate'],
    ['pick-up', 'بيك أب', 'pickup'],
    ['targa', 'تارجا', 'targa'],
    ['fastback', 'فاست باك', 'fastback'],
    ['limousine', 'ليموزين', 'limousine'],
  ];
  for (const [value, arabic, english] of cases) {
    assert.equal(ar(specLabel('body', value, 'ar')), arabic, value);
    assert.equal(en(specLabel('body', value, 'en')), english, value);
  }
  assert.deepEqual(specLabel('body', 'SUV (Sport Utility Vehicle)', 'ar'), {
    text: 'SUV',
    ltr: true,
  });
  assert.deepEqual(
    unlabelled('body', [...cases.map(([value]) => value), 'suv (sport utility vehicle)']),
    [],
  );
});

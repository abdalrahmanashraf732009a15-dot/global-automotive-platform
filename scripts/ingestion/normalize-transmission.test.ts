import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  TRANSMISSION_TYPES,
  isRecognised,
  normalizeTransmission,
  type TransmissionType,
} from './normalize-transmission.js';

/**
 * The transmission normaliser, on invented values only.
 *
 * Every string below was made up for this file. Nothing here is copied from the
 * catalogue snapshot, the seed, an export or a database column: a real value would be
 * production data, and the mapping is a rule to be tested, not a table to be fitted.
 *
 * The two questions this file answers, in the order the rules state them:
 *   - does each of the eight types come out where the rule says it should, and
 *   - does a value that does not state a type stay `unknown` instead of being guessed.
 */

const typeOf = (raw: string | null | undefined): TransmissionType =>
  normalizeTransmission(raw).type;

test('every one of the eight values is reachable, and nothing else is ever returned', () => {
  const reachable: Record<Exclude<TransmissionType, 'unknown'>, string> = {
    amt: 'AMT',
    automatic: 'automatic',
    cvt: 'CVT',
    dct: 'dual-clutch',
    ecvt: 'e-CVT',
    manual: 'manual',
    single_speed: 'single-speed',
  };
  for (const [expected, raw] of Object.entries(reachable)) {
    assert.equal(typeOf(raw), expected, raw);
  }
  assert.equal(typeOf(''), 'unknown');

  /* The invariant, over values chosen to be awkward rather than realistic. */
  const odd = [
    '',
    '   ',
    '???',
    '7',
    '4 gears',
    '6XY',
    'hybrid',
    'automatic manual',
    'ناقل',
    '1234',
    '- -',
    'automatic automatic automatic',
  ];
  for (const raw of odd) {
    const result = normalizeTransmission(raw);
    assert.ok(
      (TRANSMISSION_TYPES as readonly string[]).includes(result.type),
      `${raw} produced ${result.type}`,
    );
    assert.equal(typeof result.basis, 'string');
    assert.ok(result.basis.length > 0, `empty basis for ${raw}`);
    assert.equal(result.original, raw);
  }
});

test('an explicit e-CVT string is the only thing that produces ecvt', () => {
  assert.equal(typeOf('e-CVT'), 'ecvt');
  assert.equal(typeOf('ECVT'), 'ecvt');
  assert.equal(typeOf('electronic CVT'), 'ecvt');
  assert.equal(
    typeOf('electronically controlled continuously variable transmission'),
    'ecvt',
    'the long form is explicit evidence and must read as ecvt',
  );
  const long = normalizeTransmission('e-CVT');
  assert.equal(long.confidence, 'high');
  assert.match(long.basis, /e-CVT/);
});

test('a hybrid that does not say e-CVT is never read as ecvt', () => {
  const plainCvt = normalizeTransmission('hybrid continuously variable transmission');
  assert.equal(plainCvt.type, 'cvt');
  assert.notEqual(plainCvt.type, 'ecvt');

  const nothingStated = normalizeTransmission('hybrid drive unit');
  assert.equal(nothingStated.type, 'unknown');
  assert.match(nothingStated.basis, /hybrid/);
  assert.match(nothingStated.basis, /e-CVT/);
  assert.match(String(nothingStated.detail), /never read as e-CVT/);

  /* A power figure and a motor count are not evidence either. */
  assert.equal(typeOf('hybrid, 2 motors, 180 kW combined'), 'unknown');
  assert.equal(typeOf('plug-in hybrid automatic'), 'automatic');
});

test('a dual-clutch marker beats the word automatic, and keeps its gear count', () => {
  const result = normalizeTransmission('9-speed dual-clutch automatic');
  assert.equal(result.type, 'dct');
  assert.equal(result.gears, 9);
  assert.match(result.basis, /dual-clutch/);
  assert.match(String(result.detail), /automatic.*absorbed/);

  assert.equal(typeOf('8-speed automatic with DSG'), 'dct');
  assert.equal(normalizeTransmission('6-speed PDK').type, 'dct');
});

test('a manual-mode phrase never turns an automatic into a manual', () => {
  const result = normalizeTransmission('6-speed automatic with manual mode');
  assert.equal(result.type, 'automatic');
  assert.equal(result.gears, 6);
  assert.match(String(result.detail), /manual mode, not a manual gearbox/);

  assert.equal(typeOf('automatic transmission with paddle shifters'), 'automatic');
  assert.equal(typeOf('automatic, manual shift override'), 'automatic');

  /* And a real manual still reads as one. */
  assert.equal(typeOf('6-speed manual transmission'), 'manual');
});

test('a CVT never carries a gear count', () => {
  const withMode = normalizeTransmission('CVT with a 12-speed manual mode');
  assert.equal(withMode.type, 'cvt');
  assert.equal(withMode.gears, null);
  assert.match(String(withMode.detail), /12 gears/);

  assert.equal(normalizeTransmission('belt type xtronic gearbox').gears, null);
  assert.equal(normalizeTransmission('continuously variable transmission').gears, null);
  assert.equal(normalizeTransmission('e-CVT').gears, null);

  /* Even an e-CVT value that states a count keeps the count out of gears. */
  const ecvtCount = normalizeTransmission('e-CVT with a 2-speed reduction');
  assert.equal(ecvtCount.type, 'ecvt');
  assert.equal(ecvtCount.gears, null);
  assert.match(String(ecvtCount.detail), /2 gears/);
});

test('a single-speed carries one gear, however the value spells it', () => {
  const stated = normalizeTransmission('single-speed reduction gear');
  assert.equal(stated.type, 'single_speed');
  assert.equal(stated.gears, 1);

  const numbered = normalizeTransmission('1-speed direct drive');
  assert.equal(numbered.type, 'single_speed');
  assert.equal(numbered.gears, 1);

  /* One stated speed is a type, not shorthand and not a count: the digits say the same
     thing the words "single speed" say. The spellings here are invented for this file,
     so the same statement appears with a space, a hyphen and in words. */
  for (const raw of ['1 speed', '1-speed', 'one speed', 'one gear']) {
    const one = normalizeTransmission(raw);
    assert.equal(one.type, 'single_speed', raw);
    assert.equal(one.gears, 1, raw);
  }

  /* A generic word beside the stated one speed does not outrank it. */
  const oneGearAutomatic = normalizeTransmission('1 speed, automatic');
  assert.equal(oneGearAutomatic.type, 'single_speed');
  assert.equal(oneGearAutomatic.gears, 1);
  assert.match(String(oneGearAutomatic.detail), /automatic/);

  /* A count that is not one is not a single-speed. */
  assert.equal(normalizeTransmission('9-speed automatic').type, 'automatic');
  assert.equal(normalizeTransmission('9-speed automatic').gears, 9);
});

test('a value that gives only a gear count stays unknown, and keeps the count', () => {
  const result = normalizeTransmission('4 gears');
  assert.equal(result.type, 'unknown');
  assert.equal(result.gears, 4, 'a stated count is a fact even when the type is not');
  assert.match(result.basis, /only a gear count was stated/);
  assert.match(String(result.detail), /4 gears/);
  assert.equal(isRecognised(result), false);

  const ten = normalizeTransmission('10 speed');
  assert.equal(ten.type, 'unknown');
  assert.equal(ten.gears, 10);

  const eleven = normalizeTransmission('11-speed');
  assert.equal(eleven.type, 'unknown');
  assert.equal(eleven.gears, 11, 'a hyphenated count keeps its count too');

  /* One speed is the exception: it is a type, and the test above proves it. */
  assert.equal(normalizeTransmission('1 speed').type, 'single_speed');
});

test('an empty value is unknown and carries no detail', () => {
  for (const raw of ['', '   ', null, undefined]) {
    const result = normalizeTransmission(raw);
    assert.equal(result.type, 'unknown');
    assert.equal(result.gears, null);
    assert.equal(result.confidence, 'none');
    assert.equal(result.detail, null);
    assert.match(result.basis, /empty value/);
  }
});

test('the shorthand boundary: a count written against a known marker is that marker', () => {
  /* The rule, as the module states it: the letters must be a marker it knows, and a
     space or a hyphen between the count and the letters changes nothing. */
  const sevenDct = normalizeTransmission('7DCT');
  assert.equal(sevenDct.type, 'dct');
  assert.equal(sevenDct.gears, 7);
  assert.equal(sevenDct.confidence, 'medium', 'a shorthand marker is not an explicit word');

  assert.deepEqual(
    ['DCT 7', '7-DCT', '7DCT'].map((raw) => {
      const one = normalizeTransmission(raw);
      return [one.type, one.gears];
    }),
    [
      ['dct', 7],
      ['dct', 7],
      ['dct', 7],
    ],
    'space and hyphen do not change the reading',
  );

  const sixAt = normalizeTransmission('6AT');
  assert.equal(sixAt.type, 'automatic');
  assert.equal(sixAt.gears, 6);

  const eightWdct = normalizeTransmission('8WDCT');
  assert.equal(eightWdct.type, 'dct');
  assert.equal(eightWdct.gears, 8);

  /* The boundary's other side: an unknown suffix is not a type, and the module says so
     rather than reading "dct" out of the middle of "xDCT". */
  const unknownSuffix = normalizeTransmission('xDCT 7');
  assert.equal(unknownSuffix.type, 'unknown');
  assert.equal(unknownSuffix.gears, null);

  const sixXy = normalizeTransmission('6XY');
  assert.equal(sixXy.type, 'unknown');
  assert.equal(sixXy.gears, null);
  assert.match(String(sixXy.detail), /"xy" beside a number is not a marker/);
});

test('two different gearboxes in one value are a conflict, not a pick', () => {
  const conflict = normalizeTransmission('manual automatic');
  assert.equal(conflict.type, 'unknown');
  assert.match(conflict.basis, /conflicting markers/);
  assert.match(conflict.basis, /manual/);
  assert.match(conflict.basis, /automatic/);
  assert.equal(conflict.confidence, 'none');

  assert.equal(typeOf('dual-clutch CVT'), 'unknown');
});

test('an automated manual is amt, and it outranks the plain word manual', () => {
  const result = normalizeTransmission('automated manual transmission');
  assert.equal(result.type, 'amt');
  assert.match(String(result.detail), /manual.*absorbed/);

  assert.equal(typeOf('6-speed AMT'), 'amt');
  assert.equal(normalizeTransmission('6-speed AMT').gears, 6);

  const semi = normalizeTransmission('semi-automatic');
  assert.equal(semi.type, 'amt');
  assert.equal(semi.confidence, 'low');
});

test('Arabic values are read as whole words, at medium confidence', () => {
  const automatic = normalizeTransmission('أوتوماتيك');
  assert.equal(automatic.type, 'automatic');
  assert.equal(automatic.confidence, 'medium');

  assert.equal(typeOf('اتوماتيك'), 'automatic', 'the alef form without hamza folds the same');
  assert.equal(typeOf('ناقل يدوي'), 'manual');
  assert.equal(typeOf('عادي'), 'manual');
  assert.equal(typeOf('مانيوال'), 'manual');
  assert.equal(typeOf('دبل كلتش'), 'dct');

  /* A value that names both is a conflict here too. */
  const both = normalizeTransmission('أوتوماتيك عادي');
  assert.equal(both.type, 'unknown');
  assert.match(both.basis, /conflicting markers/);
});

test('a count is read from the shapes a record actually uses, and no other', () => {
  assert.equal(normalizeTransmission('9-speed automatic').gears, 9);
  assert.equal(normalizeTransmission('4 gears, manual transmission').gears, 4);
  assert.equal(normalizeTransmission('9-speed automatic').gears, 9);

  /* Out of range: not read as a count, and the basis says why. */
  const absurd = normalizeTransmission('40-speed automatic');
  assert.equal(absurd.type, 'automatic');
  assert.equal(absurd.gears, null);
  assert.match(String(absurd.detail), /outside 1-12/);
});

test('confidence says how the reading was made, not how good the car is', () => {
  assert.equal(normalizeTransmission('automatic').confidence, 'high');
  assert.equal(normalizeTransmission('AT').confidence, 'medium');
  assert.equal(normalizeTransmission('7DCT').confidence, 'medium');
  assert.equal(normalizeTransmission('semi-automatic').confidence, 'low');
  assert.equal(normalizeTransmission('nonsense words').confidence, 'none');
});

/* The two limits the module header states. These tests pin the current behaviour rather
   than endorse it: if either reading changes, this file and the header change together. */
test('known limit: an Arabic value that states a count keeps no gear count', () => {
  const result = normalizeTransmission('اوتوماتيك 6 سرعات');
  assert.equal(result.type, 'automatic');
  assert.equal(result.gears, null, 'the Arabic word for "speeds" is not read, so the count is not');
  assert.equal(result.confidence, 'medium');
});

test('known limit: a bare at token reads as automatic even in prose', () => {
  const result = normalizeTransmission('available at the dealer');
  assert.equal(result.type, 'automatic');
  assert.equal(result.confidence, 'medium', 'medium is what tells a caller to check the source');
  assert.match(result.basis, /AT/);
});

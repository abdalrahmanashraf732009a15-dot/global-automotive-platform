/**
 * The catalogue row's generation field (META-007 F03).
 *
 * What is held here: a sourced generation is accepted and its range is enforced, an
 * open end and a facelift are distinct facts, a row with no year is still importable,
 * and a row with no generation keeps the code the importer builds today.
 *
 * Run: node --test packages/db/scripts/lib/generation.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkGeneration, generationFromRow } from './generation.mjs';

const CURRENT = 2026;

const closed = {
  code: 'XV70',
  name: 'Eighth generation',
  start_year: 2017,
  end_year: 2023,
  in_production: false,
  facelift: false,
  source_url: 'https://example.com/camry',
  retrieved_at: '2026-12-23',
};

const open = { ...closed, code: 'XV80', start_year: 2024, end_year: null, in_production: true };

test('acceptance: a year inside a closed generation', () => {
  const result = checkGeneration({ ...closed }, { year: 2021, currentYear: CURRENT });
  assert.deepEqual(result.problems, []);
  assert.equal(result.ok, true);
});

test('acceptance: a facelift is its own fact, and does not change the range', () => {
  const result = checkGeneration(
    { ...closed, facelift: true },
    { year: 2022, currentYear: CURRENT },
  );
  assert.equal(result.ok, true);
  assert.equal(result.problems.length, 0);
});

test('rejection: a year before the generation starts', () => {
  const result = checkGeneration({ ...closed }, { year: 2015, currentYear: CURRENT });
  assert.equal(result.ok, false);
  assert.match(result.problems.join(' '), /before the generation starts/);
});

test('rejection: a year after the generation ended', () => {
  const result = checkGeneration({ ...closed }, { year: 2024, currentYear: CURRENT });
  assert.equal(result.ok, false);
  assert.match(result.problems.join(' '), /after the generation ended/);
});

test('acceptance: a generation still in production, at the current model year', () => {
  const result = checkGeneration({ ...open }, { year: 2026, currentYear: CURRENT });
  assert.equal(result.ok, true);
});

test('rejection: a still-in-production generation cannot carry a future year past the next model year', () => {
  const result = checkGeneration({ ...open }, { year: 2030, currentYear: CURRENT });
  assert.equal(result.ok, false);
  assert.match(result.problems.join(' '), /later than the next model year/);
});

test('rejection: "still in production" and a stated end cannot both be true', () => {
  const result = checkGeneration(
    { ...closed, in_production: true },
    { year: 2021, currentYear: CURRENT },
  );
  assert.equal(result.ok, false);
  assert.match(result.problems.join(' '), /in_production is true but end_year is set/);
});

test('rejection: an ended generation must state the year it ended', () => {
  const result = checkGeneration(
    { ...closed, end_year: null, in_production: false },
    { year: 2021, currentYear: CURRENT },
  );
  assert.equal(result.ok, false);
  assert.match(result.problems.join(' '), /in_production is false but end_year is not set/);
});

test('rejection: a missing field is named, never defaulted', () => {
  const { facelift, ...withoutFacelift } = closed;
  const result = checkGeneration(withoutFacelift, { year: 2021, currentYear: CURRENT });
  assert.equal(result.ok, false);
  assert.match(result.problems.join(' '), /missing facelift/);
});

test('rejection: the code has to be a code, and to fit the column', () => {
  assert.equal(
    checkGeneration({ ...closed, code: '' }, { year: 2021, currentYear: CURRENT }).ok,
    false,
  );
  assert.equal(
    checkGeneration({ ...closed, code: 'x'.repeat(41) }, { year: 2021, currentYear: CURRENT }).ok,
    false,
  );
  assert.equal(
    checkGeneration({ ...closed, code: 'eighth generation' }, { year: 2021, currentYear: CURRENT })
      .ok,
    false,
  );
});

test('rejection: the provenance is required and has to be a date and a page', () => {
  assert.equal(
    checkGeneration({ ...closed, source_url: 'not a url' }, { year: 2021, currentYear: CURRENT })
      .ok,
    false,
  );
  assert.equal(
    checkGeneration({ ...closed, retrieved_at: '23/12/2026' }, { year: 2021, currentYear: CURRENT })
      .ok,
    false,
  );
});

test('a row with no year is not a defect: the range is simply not checkable', () => {
  const result = checkGeneration({ ...open }, { year: null, currentYear: CURRENT });
  assert.equal(result.ok, true);
  assert.match(result.notes.join(' '), /states no year/);
});

test('a generation that states no start year is allowed, and the range is not checkable', () => {
  const result = checkGeneration(
    { ...open, start_year: null },
    { year: 2025, currentYear: CURRENT },
  );
  assert.equal(result.ok, true);
  assert.match(result.notes.join(' '), /no start_year/);
});

test('a sourced generation is what the importer writes', () => {
  const written = generationFromRow(
    { year: 2021, generation: { ...closed, facelift: true } },
    { fallbackCode: 'gen-camry-2021' },
  );
  assert.equal(written.fromSource, true);
  assert.equal(written.code, 'XV70');
  assert.equal(written.startYear, 2017);
  assert.equal(written.endYear, 2023);
  assert.equal(written.inProduction, false);
  assert.equal(written.facelift, true);
  assert.equal(written.sourceUrl, 'https://example.com/camry');
});

test('no generation on the row keeps the code the importer builds today', () => {
  const written = generationFromRow({ year: 2021 }, { fallbackCode: 'gen-camry-2021' });
  assert.equal(written.fromSource, false);
  assert.equal(written.code, 'gen-camry-2021');
  assert.equal(written.startYear, 2021);
  assert.equal(written.endYear, null);
  assert.equal(written.facelift, false);
});

test('a row without a year and without a generation keeps the unknown-year fallback', () => {
  const written = generationFromRow({ year: null }, { fallbackCode: 'gen-mg7-unknown' });
  assert.equal(written.fromSource, false);
  assert.equal(written.code, 'gen-mg7-unknown');
  assert.equal(written.startYear, null);
});

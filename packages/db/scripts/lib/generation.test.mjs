/* The generation field, and the rule that nothing generates one (META-008 BR03).
 *
 * What this holds:
 *  - a row that states no generation comes back `ok: false` with a named reason,
 *    and the module offers no second shape to fall back on;
 *  - a row that does state one is checked against its own year, its source page and
 *    the day that page was read;
 *  - no code is built anywhere: not in this module, not in the importer, and not
 *    from the 152 rows of the real data file, which today state 0 generations.
 *
 * Run: node --test packages/db/scripts/lib/generation.test.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GENERATION_FIELDS, checkGeneration, readGeneration } from './generation.mjs';

const CURRENT_YEAR = 2026;

const SOURCED = {
  code: 'audi-a3-8y',
  name: '8Y',
  start_year: 2020,
  end_year: null,
  in_production: true,
  facelift: false,
  source_url: 'https://www.audi.de/de/neuwagen/a3/',
  retrieved_at: '2026-12-23',
};

const row = (over = {}) => ({
  id: 'r1',
  model: 'A3 Sedan',
  year: 2025,
  generation: SOURCED,
  ...over,
});

test('a row with no generation is incomplete, not given one', () => {
  for (const missing of [undefined, null]) {
    const read = readGeneration({ id: 'r1', model: 'A3 Sedan', year: 2025, generation: missing });
    assert.equal(read.ok, false);
    assert.deepEqual(read.problems, ['the row states no generation']);
    assert.equal('generation' in read, false);
  }
});

test('there is no fallback code and no function that builds one', () => {
  const read = readGeneration({ id: 'r1', model: 'A3 Sedan', year: 2025 });
  assert.equal(read.ok, false);
  /* A fabricated code would have to appear here. Nothing does: the only way to get a
     code out of this module is to hand it one in the row. */
  assert.equal(read.code, undefined);
  assert.equal(read.generation, undefined);
});

test('a complete source generation is read, with its source and the day it was read', () => {
  const read = readGeneration(row(), { currentYear: CURRENT_YEAR });
  assert.equal(read.ok, true);
  assert.deepEqual(read.problems, []);
  assert.deepEqual(read.generation, {
    code: 'audi-a3-8y',
    name: '8Y',
    startYear: 2020,
    endYear: null,
    inProduction: true,
    facelift: false,
    sourceUrl: 'https://www.audi.de/de/neuwagen/a3/',
    retrievedAt: '2026-12-23',
  });
});

test('every field of a source generation is required, and none is defaulted', () => {
  for (const field of GENERATION_FIELDS) {
    const partial = { ...SOURCED };
    delete partial[field];
    const read = readGeneration(row({ generation: partial }), { currentYear: CURRENT_YEAR });
    assert.equal(read.ok, false, `${field} missing was accepted`);
    assert.ok(read.problems.includes(`missing ${field}`), `${field}: ${read.problems.join('; ')}`);
  }
});

test('a generation with no source page, or no day, is refused', () => {
  const noSource = readGeneration(row({ generation: { ...SOURCED, source_url: '' } }), {
    currentYear: CURRENT_YEAR,
  });
  assert.equal(noSource.ok, false);
  assert.ok(noSource.problems.some((p) => p.includes('source_url')));

  const noDay = readGeneration(row({ generation: { ...SOURCED, retrieved_at: '23/12/2026' } }), {
    currentYear: CURRENT_YEAR,
  });
  assert.equal(noDay.ok, false);
  assert.ok(noDay.problems.some((p) => p.includes('retrieved_at')));
});

test('the years have to agree with each other and with the row', () => {
  const backToFront = checkGeneration(
    { ...SOURCED, start_year: 2020, end_year: 2018, in_production: false },
    { year: 2019, currentYear: CURRENT_YEAR },
  );
  assert.equal(backToFront.ok, false);
  assert.ok(backToFront.problems.some((p) => p.includes('end_year is before start_year')));

  const beforeStart = checkGeneration(SOURCED, { year: 2019, currentYear: CURRENT_YEAR });
  assert.equal(beforeStart.ok, false);
  assert.ok(beforeStart.problems.some((p) => p.includes('before the generation starts')));

  const openEnded = checkGeneration(SOURCED, { year: 2028, currentYear: CURRENT_YEAR });
  assert.equal(openEnded.ok, false);
  assert.ok(openEnded.problems.some((p) => p.includes('still in production')));

  const ended = checkGeneration(
    { ...SOURCED, end_year: 2023, in_production: false },
    { year: 2025, currentYear: CURRENT_YEAR },
  );
  assert.equal(ended.ok, false);
  assert.ok(ended.problems.some((p) => p.includes('after the generation ended')));
});

test('a row with no year is incomplete about its range, not wrong about it', () => {
  const read = readGeneration(row({ year: null }), { currentYear: CURRENT_YEAR });
  assert.equal(read.ok, true);
  assert.ok(read.notes.some((n) => n.includes('states no year')));
});

test('the real data file produces zero generation codes, because it states none', () => {
  const file = new URL('../../../../apps/web/src/data/cars-pass.json', import.meta.url);
  const { cars } = JSON.parse(readFileSync(file, 'utf8'));
  const produced = cars
    .map((car) => readGeneration(car, { currentYear: CURRENT_YEAR }))
    .filter((read) => read.ok);
  assert.equal(cars.length, 152, 'the data file changed size; the counts below are stale');
  assert.equal(produced.length, 0, `${produced.length} rows produced a generation out of nothing`);
  assert.equal(
    cars.filter((car) => readGeneration(car, { currentYear: CURRENT_YEAR }).ok === false).length,
    152,
  );
});

test('the importer builds no generation code of its own', () => {
  const importer = readFileSync(new URL('../import-cars-pass.mjs', import.meta.url), 'utf8');
  /* The fabricated code was `gen-${model}-${year}`. A template that builds it, or a
     shortCode() call around it, is what this forbids. */
  assert.equal(importer.includes('gen-${'), false, 'a fabricated generation code is back');
  assert.equal(/shortCode\(\s*`gen-/.test(importer), false, 'shortCode still builds a generation');
  assert.equal(
    importer.includes('fabricated_fallback'),
    false,
    'the fallback is back in the report',
  );
  assert.match(importer, /readGeneration\(r, \{ currentYear: new Date\(\)\.getFullYear\(\) \}\)/);
});

test('a row with no generation is imported and marked missing, not dropped', () => {
  const importer = readFileSync(new URL('../import-cars-pass.mjs', import.meta.url), 'utf8');
  /* The default path marks the row: no `continue` right after the failed read, and the
     status written to the row is 'missing'. The strict path still exists, behind a flag. */
  assert.equal(
    /if \(!read\.ok\) \{\s*generationIncomplete\.push[^}]*continue;/.test(importer),
    false,
  );
  assert.match(importer, /written \? 'sourced' : 'missing'/);
  assert.match(importer, /STRICT_GENERATION/);
  assert.match(importer, /'--require-source-generation'/);
});

test('a signed or plain-http source and an impossible retrieved date are refused', () => {
  for (const generation of [
    { ...SOURCED, source_url: 'http://www.audi.de/de/neuwagen/a3/' },
    { ...SOURCED, source_url: 'https://www.audi.de/a3/?Policy=abc&Key-Pair-Id=xyz' },
    { ...SOURCED, source_url: 'https://localhost/a3/' },
    { ...SOURCED, retrieved_at: '2026-02-31' },
  ]) {
    const read = readGeneration(row({ generation }), { currentYear: CURRENT_YEAR });
    assert.equal(read.ok, false, JSON.stringify(generation));
  }
});

test('end year binds without a start year and future retrieval refuses', () => {
  const ended = {
    ...SOURCED,
    start_year: null,
    end_year: 2020,
    in_production: false,
  };
  assert.equal(readGeneration(row({ generation: ended }), { currentYear: CURRENT_YEAR }).ok, false);
  assert.equal(
    readGeneration(row({ generation: { ...SOURCED, retrieved_at: '2999-01-01' } }), {
      currentYear: CURRENT_YEAR,
    }).ok,
    false,
  );
});

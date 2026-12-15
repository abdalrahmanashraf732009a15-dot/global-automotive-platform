import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NAME_MAX, emptyCounts, parseLimit, planMakes } from './ingest-all-makes.js';
import type { Make } from './nhtsa-client.js';

const make = (makeId: number, makeName: string): Make => ({ makeId, makeName });

test('makes are planned in ascending make id, so the same response always plans the same rows', () => {
  const { accepted } = planMakes([make(30, 'VOLVO'), make(10, 'TESLA'), make(20, 'BMW')]);
  assert.deepEqual(
    accepted.map((row) => row.makeName),
    ['TESLA', 'BMW', 'VOLVO'],
  );
  assert.deepEqual(
    accepted.map((row) => row.slug),
    ['tesla', 'bmw', 'volvo'],
  );
});

test('names are trimmed, and a make with no usable name is rejected rather than guessed', () => {
  const { accepted, rejected } = planMakes([make(1, '  TESLA  '), make(2, '   ')]);
  assert.deepEqual(accepted, [{ makeId: 1, makeName: 'TESLA', slug: 'tesla' }]);
  assert.deepEqual(rejected, [{ makeId: 2, makeName: '   ', reason: 'empty name' }]);
});

test('a name longer than the column is rejected instead of being truncated', () => {
  const longName = 'A'.repeat(NAME_MAX + 1);
  const { accepted, rejected } = planMakes([make(1, longName)]);
  assert.equal(accepted.length, 0);
  assert.deepEqual(rejected, [{ makeId: 1, makeName: longName, reason: 'name too long' }]);
});

test('a name with no letters or digits has no slug, so it is rejected', () => {
  const { accepted, rejected } = planMakes([make(1, '###')]);
  assert.equal(accepted.length, 0);
  assert.deepEqual(rejected, [{ makeId: 1, makeName: '###', reason: 'no slug' }]);
});

test('two makes that share a slug keep the lower id, and the other is recorded as a collision', () => {
  // vPIC really does publish the same company twice: `BUILT RITE` and `BUILT-RITE`.
  const { accepted, rejected } = planMakes([make(9, 'BUILT RITE'), make(4, 'BUILT-RITE')]);
  assert.deepEqual(accepted, [{ makeId: 4, makeName: 'BUILT-RITE', slug: 'built-rite' }]);
  assert.deepEqual(rejected, [{ makeId: 9, makeName: 'BUILT RITE', reason: 'slug collision' }]);
});

test('--limit takes a positive whole number and refuses anything else', () => {
  assert.equal(parseLimit([]), null);
  assert.equal(parseLimit(['--limit', '50']), 50);
  assert.throws(() => parseLimit(['--limit', '0']), /positive whole number/);
  assert.throws(() => parseLimit(['--limit', 'ten']), /positive whole number/);
  assert.throws(() => parseLimit(['--limit']), /positive whole number/);
});

test('the counters start at zero, and only manufacturers are counted', () => {
  const counts = emptyCounts();
  assert.equal(counts.total_created, 0);
  assert.equal(counts.total_skipped, 0);
  assert.deepEqual(Object.keys(counts.by_table), ['manufacturers']);
  assert.deepEqual(counts.by_table.manufacturers, { created: 0, skipped: 0, failed: 0 });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { MIN_RUNS_AFTER_DISCARD, enoughRuns, median, stalledIndices } from './run-stats.mjs';

test('median is the middle value, and the mean of the two middles for an even set', () => {
  assert.equal(median([5]), 5);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
  assert.equal(median([2, 1]), 1.5);
});

test('a set of runs close together has no stalled run', () => {
  assert.deepEqual(stalledIndices([[1010, 1100, 1050, 1200, 1000]]), []);
});

test('a run more than half again as slow as the fastest in its set is stalled', () => {
  assert.deepEqual(stalledIndices([[1000, 1100, 1050, 9000, 1010]]), [3]);
});

test('the ratio is a boundary that is kept, not crossed', () => {
  assert.deepEqual(stalledIndices([[1000, 1500]]), []);
  assert.deepEqual(stalledIndices([[1000, 1500.1]]), [1]);
});

test('one wild metric drops the run it came from, whichever metric it was', () => {
  assert.deepEqual(
    stalledIndices([
      [1000, 1000, 1000, 1000, 8000],
      [100, 100, 100, 100, 100],
    ]),
    [4],
  );
  assert.deepEqual(
    stalledIndices([
      [1000, 1000, 1000],
      [100, 100, 5000],
    ]),
    [2],
  );
});

test('every run over the ratio is stalled, and several can be', () => {
  assert.deepEqual(stalledIndices([[1000, 2000, 1000, 3000, 1000]]), [1, 3]);
});

test('a missing value is not a stall, and is not the fastest run either', () => {
  assert.deepEqual(stalledIndices([[null, 1000, 2000]]), [2]);
  assert.deepEqual(stalledIndices([[null, null, 1000, 1000]]), []);
});

test('a single known value cannot show a stall', () => {
  assert.deepEqual(stalledIndices([[null, null, 1000]]), []);
});

test('a zero fastest value does not make every other run stalled', () => {
  assert.deepEqual(stalledIndices([[0, 1000]]), []);
});

test('a median needs at least three runs after the stalled ones are dropped', () => {
  assert.equal(MIN_RUNS_AFTER_DISCARD, 3);
  assert.equal(enoughRuns(3), true);
  assert.equal(enoughRuns(4), true);
  assert.equal(enoughRuns(2), false);
});

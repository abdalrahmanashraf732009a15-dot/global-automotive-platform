/**
 * The compare board's URL selection (META-016 section 5, template 09).
 *
 * The board's empty state exists and is drawn; what it did not have was an
 * address. These cases pin the three states a link can carry, and the two rules
 * that keep a hand-edited link inside what the board's controls could reach.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/compare-selection.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COMPARE_MAX,
  compareIdsQuery,
  parseCompareIds,
} from '../src/lib/compare-selection.ts';

const catalogue = new Set(['a', 'b', 'c', 'd', 'e']);
const exists = (id: string) => catalogue.has(id);

test('no ids parameter keeps the page opening selection', () => {
  assert.equal(parseCompareIds(undefined, exists), null);
});

test('an empty ids parameter asks for the empty board', () => {
  assert.deepEqual(parseCompareIds('', exists), []);
  assert.deepEqual(parseCompareIds([], exists), []);
});

test('named ids come back in the order they were written', () => {
  assert.deepEqual(parseCompareIds('c,a', exists), ['c', 'a']);
});

test('an id the catalogue does not hold is dropped, not drawn as a hole', () => {
  assert.deepEqual(parseCompareIds('a,nope,b', exists), ['a', 'b']);
  assert.deepEqual(parseCompareIds('nope', exists), []);
});

test('a repeated id is taken once', () => {
  assert.deepEqual(parseCompareIds('a,a,b', exists), ['a', 'b']);
});

test('a link cannot exceed the board limit', () => {
  assert.equal(parseCompareIds('a,b,c,d,e', exists).length, COMPARE_MAX);
});

test('the share query round-trips the selection, including none', () => {
  assert.equal(compareIdsQuery(['a', 'b']), 'ids=a,b');
  assert.equal(compareIdsQuery([]), 'ids=');
  const q = compareIdsQuery(['b', 'a']);
  assert.deepEqual(parseCompareIds(q.slice('ids='.length), exists), ['b', 'a']);
});

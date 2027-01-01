import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compareHref,
  parseCompareIds,
  studioModelForBody,
  toggleCompareSelection,
} from '../src/lib/car-actions.ts';

test('compare ids parse, dedupe and cap at the board size', () => {
  assert.deepEqual(parseCompareIds('a,b,a, c ,,d,e'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(parseCompareIds(['a,b', 'c']), ['a', 'b', 'c']);
  assert.deepEqual(parseCompareIds(undefined), []);
  assert.deepEqual(parseCompareIds(''), []);
});

test('compare ids the catalogue does not carry are dropped, order kept', () => {
  assert.deepEqual(parseCompareIds('gone,b,a', ['a', 'b']), ['b', 'a']);
});

test('compare tray selection dedupes, caps at four and toggles off', () => {
  assert.deepEqual(toggleCompareSelection(['a', 'a', 'b'], 'c'), ['a', 'b', 'c']);
  assert.deepEqual(toggleCompareSelection(['a', 'b', 'c', 'd'], 'e'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(toggleCompareSelection(['a', 'b'], 'a'), ['b']);
});

test('compare href carries the selection, bare when empty', () => {
  assert.equal(compareHref('ar', ['x1']), '/ar/cars/compare?ids=x1');
  assert.equal(compareHref('en', ['a', 'b']), '/en/cars/compare?ids=a,b');
  assert.equal(compareHref('ar', []), '/ar/cars/compare');
});

test('customize opens the studio model nearer the car body', () => {
  assert.equal(studioModelForBody('suv'), 'suv');
  assert.equal(studioModelForBody(' SUV '), 'suv');
  assert.equal(studioModelForBody('pickup'), 'suv');
  assert.equal(studioModelForBody('sedan'), 'coupe');
  assert.equal(studioModelForBody('coupe'), 'coupe');
  assert.equal(studioModelForBody(null), 'coupe');
  assert.equal(studioModelForBody(undefined), 'coupe');
});

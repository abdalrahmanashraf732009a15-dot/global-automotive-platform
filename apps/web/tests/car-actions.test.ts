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

test('compare tray storage parses defensively and caps at four', async () => {
  const { parseCompareTray, toggleCompareTray } = await import('../src/lib/car-actions.ts');
  assert.deepEqual(parseCompareTray(null), []);
  assert.deepEqual(parseCompareTray('not json'), []);
  assert.deepEqual(parseCompareTray('{"id":"a"}'), []);
  assert.deepEqual(
    parseCompareTray(
      JSON.stringify([
        { id: 'a', label: '2024 Fixture One' },
        { id: 'a', label: 'duplicate' },
        { id: 'b' },
        { id: '', label: 'blank' },
        { id: 'c', label: 'Three' },
        { id: 'd', label: 'Four' },
        { id: 'e', label: 'Five' },
        { id: 'f', label: 'Six' },
      ]),
    ).map((entry) => entry.id),
    ['a', 'c', 'd', 'e'],
  );
  /* Design 10 thumbnail: a same-site /cars/ photo survives storage, an
     external or traversing one is dropped to the text chip. */
  assert.deepEqual(
    parseCompareTray(
      JSON.stringify([
        { id: 'p', label: 'Photo', photo: '/cars/car-1.jpg' },
        { id: 'q', label: 'External', photo: 'https://evil.test/x.jpg' },
        { id: 'r', label: 'Traversal', photo: '/cars/../secret.jpg' },
      ]),
    ),
    [
      { id: 'p', label: 'Photo', photo: '/cars/car-1.jpg' },
      { id: 'q', label: 'External' },
      { id: 'r', label: 'Traversal' },
    ],
  );
  const tray = [{ id: 'a', label: 'One' }];
  assert.deepEqual(
    toggleCompareTray(tray, { id: 'b', label: 'Two' }).map((e) => e.id),
    ['a', 'b'],
  );
  assert.deepEqual(toggleCompareTray(tray, { id: 'a', label: 'One' }), []);
  const full = ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id }));
  assert.deepEqual(toggleCompareTray(full, { id: 'e', label: 'Five' }), full);
});

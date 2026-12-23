/**
 * The importer's picture-kind decision (META-007 F02).
 *
 * Two things are held here: an `owner-image` record is accepted, and a record of any
 * other kind is still refused. The second is the half that matters more — the fix
 * must not turn the check into "anything goes".
 *
 * Run: node --test packages/db/scripts/lib/image-kind.test.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SERVABLE_IMAGE_KINDS, isServableImageKind } from './image-kind.mjs';

test('acceptance: an owner-image record is staged', () => {
  assert.equal(isServableImageKind('owner-image'), true);
});

test('acceptance: a generated-image record is still staged', () => {
  assert.equal(isServableImageKind('generated-image'), true);
});

test('rejection: a third-party photograph is not staged', () => {
  assert.equal(isServableImageKind('press-photo'), false);
  assert.equal(isServableImageKind('licensed-photo'), false);
  assert.equal(isServableImageKind('unknown'), false);
});

test('rejection: a missing or empty kind is not staged', () => {
  assert.equal(isServableImageKind(null), false);
  assert.equal(isServableImageKind(undefined), false);
  assert.equal(isServableImageKind(''), false);
});

test('rejection: the kind is matched exactly, not by prefix or case', () => {
  assert.equal(isServableImageKind('owner-image-v2'), false);
  assert.equal(isServableImageKind('Owner-Image'), false);
  assert.equal(isServableImageKind('owner'), false);
});

test('the importer asks this module, and no longer compares the kind inline', () => {
  const source = readFileSync(new URL('../import-cars-pass.mjs', import.meta.url), 'utf8');
  assert.match(source, /import \{ isServableImageKind \} from '\.\/lib\/image-kind\.mjs';/);
  assert.match(source, /!isServableImageKind\(record\.kind\)/);
  assert.doesNotMatch(source, /record\.kind !== 'generated-image'/);
});

test('the accepted list names both kinds the licence record actually carries', () => {
  assert.deepEqual([...SERVABLE_IMAGE_KINDS], ['generated-image', 'owner-image']);
});

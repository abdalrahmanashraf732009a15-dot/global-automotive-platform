import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptedButUnpublished, flip } from '../../data/3d-sourcing/reconcile-status.mjs';

/**
 * Order 083, item 4: an acceptance with no file behind it.
 *
 * The flip is deliberately narrow — only `accepted`, only when the id is in neither the
 * asset manifest nor the 3D catalogue — so it cannot quietly retire a row that is merely
 * waiting, and it cannot touch a row that already carries a reason of its own.
 */

const models = () => ({
  'audi-a3--new': { id: 'audi-a3--new', status: 'accepted' },
  'seat-leon--single-a': { id: 'seat-leon--single-a', status: 'accepted' },
  'tesla-model-y--single': { id: 'tesla-model-y--single', status: 'accepted' },
  'bmw-x5--new': { id: 'bmw-x5--new', status: 'pending' },
  'fiat-500--old': { id: 'fiat-500--old', status: 'rejected', reason: 'stock' },
});

const published = new Set(['tesla-model-y--single']);

test('only an accepted row with no published file is a candidate', () => {
  assert.deepEqual(acceptedButUnpublished(models(), published), [
    'audi-a3--new',
    'seat-leon--single-a',
  ]);
});

test('the flip writes the status, the reason and the date, and leaves the rest alone', () => {
  const state = models();
  const changed = flip(state, published, '2026-12-18');
  assert.deepEqual(changed, ['audi-a3--new', 'seat-leon--single-a']);
  assert.equal(state['audi-a3--new'].status, 'rejected');
  assert.match(state['audi-a3--new'].reason, /accepted but never published/);
  assert.equal(state['audi-a3--new'].reconciledAt, '2026-12-18');
  assert.equal(state['tesla-model-y--single'].status, 'accepted');
  assert.equal(state['bmw-x5--new'].status, 'pending');
  assert.equal(state['fiat-500--old'].reason, 'stock');
});

test('a second run changes nothing', () => {
  const state = models();
  flip(state, published, '2026-12-18');
  assert.deepEqual(acceptedButUnpublished(state, published), []);
  assert.deepEqual(flip(state, published, '2026-12-19'), []);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPendingModel, PENDING_MODELS } from './pending-models.mjs';

test('the held ten match however spelled', () => {
  assert.equal(PENDING_MODELS.length, 10);
  for (const [make, model] of PENDING_MODELS) {
    assert.equal(isPendingModel(make, model), true, `${make} ${model}`);
    assert.equal(isPendingModel(make.toUpperCase(), model.replace('-', ' ')), true);
  }
  assert.equal(isPendingModel('Chevrolet', 'Chevrolet Optra'), true);
  assert.equal(isPendingModel('Daihatsu Motor Corporation', 'ErgaJ'), true);
  assert.equal(isPendingModel('Chevrolet', 'Cruze'), false);
  assert.equal(isPendingModel('Mitsubishi', 'Outlander'), false);
  assert.equal(isPendingModel('Toyota', 'Corolla'), false);
});

test('trim or year folded into the model field still holds', () => {
  assert.equal(isPendingModel('Chevrolet', 'Optra LS', 'LS'), true);
  assert.equal(isPendingModel('Mitsubishi', 'ASX 2024'), true);
  assert.equal(isPendingModel('Bentley', 'Continental GT'), true);
  assert.equal(isPendingModel('Chevrolet', 'Optra Sedan Deluxe', 'Sedan'), false);
});

test('Ram Trucks is Ram, not a second brand escaping the hold', () => {
  assert.equal(isPendingModel('Ram Trucks', 'Van'), true);
  assert.equal(isPendingModel('Ram Trucks', 'Ram Van'), true);
  assert.equal(isPendingModel('Ram Trucks', '1500'), false);
});

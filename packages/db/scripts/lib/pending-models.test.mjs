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

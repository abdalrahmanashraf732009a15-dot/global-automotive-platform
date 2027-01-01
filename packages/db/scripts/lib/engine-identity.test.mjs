import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engineImportKey, legacyEngineImportKey } from './engine-identity.mjs';

test('engine import identity folds make/model spelling, not engine figures', () => {
  const a = { make: 'Fiat', model: '500 X', engine: { name: '1.6L Petrol' } };
  const b = { make: 'FIAT', model: '500X', engine: { name: '1.6l  petrol' } };
  assert.equal(engineImportKey(a, 'cars-pass'), engineImportKey(b, 'cars-pass'));
  assert.notEqual(
    engineImportKey(a, 'cars-pass'),
    engineImportKey({ ...a, engine: { name: '16L Petrol' } }, 'cars-pass'),
  );
  assert.notEqual(engineImportKey(a, 'cars-pass'), legacyEngineImportKey(a, 'cars-pass'));
});

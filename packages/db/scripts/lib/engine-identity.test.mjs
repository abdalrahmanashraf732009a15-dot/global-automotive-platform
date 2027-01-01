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

test('engine identity keeps non-Latin makes and blank-name trims distinct', async () => {
  const { legacyEngineCodes } = await import('./engine-identity.mjs');
  assert.notEqual(
    engineImportKey({ make: 'تويوتا', model: 'كورولا', engine: { name: '1.6' } }, 'cars-pass'),
    engineImportKey({ make: 'هوندا', model: 'سيفيك', engine: { name: '1.6' } }, 'cars-pass'),
  );
  assert.notEqual(
    engineImportKey({ make: 'Fiat', model: '500', trim: 'GT', engine: { name: ' ' } }, 'cars-pass'),
    engineImportKey({ make: 'Fiat', model: '500', trim: 'LX', engine: { name: '' } }, 'cars-pass'),
  );
  const codes = legacyEngineCodes({
    make: 'Fiat',
    model: '500 X',
    engine: { name: '1.6l petrol' },
  });
  const { legacyEngineCode } = await import('./engine-identity.mjs');
  assert.ok(
    codes.includes(
      legacyEngineCode({ make: 'FIAT', model: '500X', engine: { name: '1.6L Petrol' } }),
    ),
  );
});

test('legacy adoption de-accents make/model only, never engine punctuation', async () => {
  const { legacyEngineCode, legacyEngineCodes, slug } = await import('./engine-identity.mjs');
  assert.equal(slug('Æon'), 'aeon');
  const citroen = legacyEngineCodes({
    make: 'Citroën',
    model: 'C3',
    engine: { name: '1.6L Petrol' },
  });
  assert.ok(
    citroen.includes(
      legacyEngineCode({ make: 'Citroen', model: 'C3', engine: { name: '1.6L Petrol' } }),
    ),
  );
  const onePointSix = legacyEngineCodes({
    make: 'Fiat',
    model: '500',
    engine: { name: '1.6L Petrol' },
  });
  assert.equal(
    onePointSix.includes(
      legacyEngineCode({ make: 'Fiat', model: '500', engine: { name: '16L Petrol' } }),
    ),
    false,
  );
});

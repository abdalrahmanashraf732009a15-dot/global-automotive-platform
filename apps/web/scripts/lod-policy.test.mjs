// Unit tests for the pure LOD policy. Run with: node --test --experimental-strip-types
// The policy's thresholds are still PROPOSED (docs/REAL_DEVICE_SHEET.md has no filled rows), so
// these tests pin the behaviour that exists rather than the numbers the owner may yet change.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseInitialLod } from '../src/lib/lod-policy.ts';

test('data saver always wins, whatever the device', () => {
  assert.equal(chooseInitialLod({ saveData: true, deviceMemory: 16, hardwareConcurrency: 16 }), 2);
});

test('slow links start at the smallest model', () => {
  assert.equal(chooseInitialLod({ effectiveType: 'slow-2g' }), 2);
  assert.equal(chooseInitialLod({ effectiveType: '2g' }), 2);
  assert.equal(
    chooseInitialLod({ effectiveType: '3g', deviceMemory: 16, hardwareConcurrency: 16 }),
    2,
  );
});

test('nothing reported falls back to the smallest model', () => {
  assert.equal(chooseInitialLod({}), 2);
});

test('a strong device on a fast link starts above the smallest model', () => {
  assert.notEqual(
    chooseInitialLod({ effectiveType: '4g', deviceMemory: 8, hardwareConcurrency: 8 }),
    2,
  );
});

test('the result is always a valid level', () => {
  for (const hints of [{}, { saveData: true }, { effectiveType: '4g' }, { deviceMemory: 2 }]) {
    assert.ok([0, 1, 2].includes(chooseInitialLod(hints)));
  }
});

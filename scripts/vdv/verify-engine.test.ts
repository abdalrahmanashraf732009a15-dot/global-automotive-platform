import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreConfiguration, type SpecObservation } from './verify-engine';

const row = (
  definition_id: string,
  source_id: string | null,
  value_number = '10.0000',
): SpecObservation => ({
  definition_id,
  source_id,
  value_number,
  value_text: null,
});
const pair = (definition: number) => [
  row(String(definition), 'first'),
  row(String(definition), 'second'),
];

test('repeated rows from one source and uncited values never corroborate', () => {
  const r = scoreConfiguration('test', [row('a', 'first'), row('a', 'first'), row('a', null)]);
  assert.equal(r.totalSpecs, 1);
  assert.equal(r.matchedSpecs, 0);
  assert.equal(r.proposedStatus, 'unknown');
});

test('90% can propose verified without conflicts, and 89.9% cannot round up', () => {
  const score = (total: number, matched: number) =>
    scoreConfiguration(
      'test',
      Array.from({ length: total }, (_, i) =>
        i < matched ? pair(i) : [row(String(i), 'first')],
      ).flat(),
    );
  assert.equal(score(10, 9).proposedStatus, 'verified');
  const almost = score(1000, 899);
  assert.equal(almost.confidence, 89);
  assert.equal(almost.canAutoVerify, false);
  assert.equal(almost.proposedStatus, 'possible');
  assert.equal(score(2, 1).proposedStatus, 'possible');
  assert.equal(score(3, 1).proposedStatus, 'unknown');
});

test('an independently sourced contradiction blocks verified even with a corroborated value', () => {
  const r = scoreConfiguration('test', [...pair(1), row('1', 'third', '20.0000')]);
  assert.equal(r.confidence, 100);
  assert.deepEqual(r.conflicts, ['1']);
  assert.equal(r.proposedStatus, 'possible');
});

test('zero observations are unknown', () => {
  const r = scoreConfiguration('test', []);
  assert.equal(r.confidence, 0);
  assert.equal(r.proposedStatus, 'unknown');
});

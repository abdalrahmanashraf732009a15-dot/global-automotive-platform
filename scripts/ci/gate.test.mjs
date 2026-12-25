import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GATE_STEPS, formatSummary, parseArgs, runGate, selectSteps } from './gate.mjs';

const steps = [
  { id: 'a', label: 'A', command: 'x', args: [] },
  { id: 'b', label: 'B', command: 'x', args: [] },
  { id: 'c', label: 'C', command: 'x', args: [] },
];

test('the gate covers the CI gates by id', () => {
  const ids = GATE_STEPS.map((s) => s.id);
  for (const required of ['format', 'lint', 'types', 'unit', 'packages', 'build']) {
    assert.ok(ids.includes(required), `missing ${required}`);
  }
  assert.equal(new Set(ids).size, ids.length, 'step ids must be unique');
});

test('selectSteps keeps the declared order, not the requested order', () => {
  const selected = selectSteps(steps, ['c', 'a']);
  assert.deepEqual(selected.map((s) => s.id), ['a', 'c']);
});

test('selectSteps refuses an unknown id instead of skipping it', () => {
  assert.throws(() => selectSteps(steps, ['nope']), /unknown gate step\(s\): nope/);
});

test('runGate stops at the first failure and reports it', async () => {
  const ran = [];
  const result = await runGate({
    steps,
    exec: async (command, args) => {
      ran.push(command);
      return ran.length === 2 ? 1 : 0;
    },
  });
  assert.deepEqual(ran, ['x', 'x']);
  assert.equal(result.ok, false);
  assert.equal(result.failed.id, 'b');
  assert.deepEqual(result.results.map((r) => r.status), ['pass', 'fail']);
});

test('runGate passes only when every step passes', async () => {
  const result = await runGate({ steps, exec: async () => 0 });
  assert.equal(result.ok, true);
  assert.equal(result.failed, null);
  assert.equal(result.results.length, 3);
});

test('a runner that cannot start counts as a failure, not a pass', async () => {
  const result = await runGate({ steps: [steps[0]], exec: async () => 127 });
  assert.equal(result.ok, false);
  assert.equal(result.results[0].exitCode, 127);
});

test('formatSummary names the failing step and the counts', () => {
  const text = formatSummary(
    [
      { id: 'a', label: 'A', status: 'pass', exitCode: 0, ms: 1000 },
      { id: 'b', label: 'B', status: 'fail', exitCode: 2, ms: 500 },
    ],
    false,
  );
  assert.match(text, /PASS {2}A/);
  assert.match(text, /FAIL {2}B/);
  assert.match(text, /stopped at b \(exit 2\), 1\/2 passed/);
});

test('parseArgs reads only, list and dry-run', () => {
  assert.deepEqual(parseArgs(['--only=lint, types']), { only: ['lint', 'types'], list: false, dryRun: false });
  assert.equal(parseArgs(['--list']).list, true);
  assert.equal(parseArgs(['--dry-run']).dryRun, true);
  assert.throws(() => parseArgs(['--nope']), /unknown flag/);
});

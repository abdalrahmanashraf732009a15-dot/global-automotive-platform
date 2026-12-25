import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXTRA_STEPS,
  GATE_STEPS,
  allSteps,
  formatCertificate,
  formatSummary,
  parseArgs,
  runGate,
  selectSteps,
} from './gate.mjs';

/** The twelve jobs GitHub ran on 9a84d8bb, by workflow file. */
const CI_JOBS = [
  ['ci.yml', 'Lint, format, types'],
  ['ci.yml', 'Dataset invariants (schema, coverage, row counts, dedupe provenance)'],
  ['ci.yml', 'Database (migrations, 87 constraint tests, rollback, seed) in postgres:16 container'],
  ['ci.yml', 'docker compose (postgres 16 + redis healthy, connection test, migrations)'],
  ['ci.yml', 'API tests with coverage gate (80%)'],
  ['ci.yml', 'Web build + Storybook build (against the real API)'],
  ['ci.yml', 'axe WCAG 2.2 (app + Storybook) and Lighthouse CI (mobile, median of 3)'],
  ['ci.yml', 'Admin console e2e (Playwright) with axe and screenshots'],
  ['a11y.yml', 'axe over every page, ar + en'],
  ['3d-ci.yml', 'Optimizer smoke (coupe)'],
  ['3d-ci.yml', 'Optimize the four studio vehicles'],
  ['3d-ci.yml', 'Achievable-savings target (per model)'],
];

test('every CI job has exactly one gate entry that names it', () => {
  const mapped = GATE_STEPS.map((s) => `${s.ci.workflow}::${s.ci.job}`);
  assert.equal(
    mapped.length,
    CI_JOBS.length,
    `expected ${CI_JOBS.length} gates, got ${mapped.length}`,
  );
  for (const [workflow, job] of CI_JOBS) {
    assert.equal(
      mapped.filter((m) => m === `${workflow}::${job}`).length,
      1,
      `missing or duplicated: ${job}`,
    );
  }
});

test('gate ids are unique and cover the CI jobs', () => {
  const ids = allSteps().map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['quality', 'admin-e2e', 'a11y-pages', '3d-target', 'database', 'compose']) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
});

test('a gate with no local command says so instead of pretending', () => {
  for (const step of GATE_STEPS.filter((s) => s.local === null)) {
    assert.ok(step.note && step.note.length > 0, `${step.id} has no note`);
  }
});

test('selectSteps keeps the declared order and refuses unknown ids', () => {
  const steps = [
    { id: 'a', ci: null, local: { command: 'x', args: [] } },
    { id: 'b', ci: null, local: { command: 'x', args: [] } },
  ];
  assert.deepEqual(
    selectSteps(steps, ['b', 'a']).map((s) => s.id),
    ['a', 'b'],
  );
  assert.throws(() => selectSteps(steps, ['nope']), /unknown gate step\(s\): nope/);
});

test('runGate records an unmapped gate without failing the run', async () => {
  const steps = [
    { id: 'one', ci: null, local: { command: 'x', args: [] } },
    { id: 'two', ci: { workflow: 'ci.yml', job: 'J' }, local: null, note: 'no local command yet' },
    { id: 'three', ci: null, local: { command: 'x', args: [] } },
  ];
  const result = await runGate({ steps, exec: async () => 0 });
  assert.equal(result.ok, true);
  assert.equal(result.unmapped.length, 1);
  assert.deepEqual(
    result.results.map((r) => r.status),
    ['pass', 'unmapped', 'pass'],
  );
});

test('runGate stops at the first failure and reports the exit code', async () => {
  const steps = [
    { id: 'one', ci: null, local: { command: 'x', args: [] } },
    { id: 'two', ci: null, local: { command: 'x', args: [] } },
    { id: 'three', ci: null, local: { command: 'x', args: [] } },
  ];
  let calls = 0;
  const result = await runGate({ steps, exec: async () => (++calls === 2 ? 3 : 0) });
  assert.equal(result.ok, false);
  assert.equal(result.failed.id, 'two');
  assert.equal(result.results.length, 2);
});

test('a runner that cannot start counts as a failure', async () => {
  const result = await runGate({
    steps: [{ id: 'x', ci: null, local: { command: 'nope', args: [] } }],
    exec: async () => 127,
  });
  assert.equal(result.ok, false);
  assert.equal(result.results[0].exitCode, 127);
});

test('formatSummary names each gate and its CI job', () => {
  const text = formatSummary(
    [
      {
        id: 'quality',
        ci: { workflow: 'ci.yml', job: 'Lint, format, types' },
        status: 'pass',
        exitCode: 0,
        ms: 1000,
      },
      {
        id: 'compose',
        ci: { workflow: 'ci.yml', job: 'docker compose' },
        status: 'unmapped',
        exitCode: null,
        ms: 0,
        note: 'no docker',
      },
    ],
    true,
  );
  assert.match(text, /PASS {2}quality <- ci\.yml \/ Lint, format, types/);
  assert.match(text, /NONE {2}compose <- ci\.yml \/ docker compose {2}\(no docker\)/);
  assert.match(text, /1\/2 passed, 1 without a local command/);
});

test('the certificate records the head and refuses to claim equivalence', () => {
  const text = formatCertificate(
    [
      {
        id: 'quality',
        ci: { workflow: 'ci.yml', job: 'Lint, format, types' },
        status: 'pass',
        exitCode: 0,
        ms: 1000,
      },
      {
        id: '3d-target',
        ci: { workflow: '3d-ci.yml', job: 'Achievable-savings target (per model)' },
        status: 'unmapped',
        exitCode: null,
        ms: 0,
        note: 'no local command yet',
      },
    ],
    { headSha: 'abc123', startedAt: '2026-12-25T21:00:00Z', ok: true, unmappedTotal: 4 },
  );
  assert.match(text, /head: `abc123`/);
  assert.match(text, /not claimed/);
  assert.match(text, /gates without a local command: 4/);
  assert.match(
    text,
    /3d-target \| 3d-ci\.yml \/ Achievable-savings target \(per model\) \| not run/,
  );
});

test('parseArgs reads only, list, dry-run and certify', () => {
  assert.deepEqual(parseArgs(['--only=lint, types']), {
    only: ['lint', 'types'],
    list: false,
    dryRun: false,
    certify: null,
  });
  assert.equal(parseArgs(['--list']).list, true);
  assert.equal(parseArgs(['--dry-run']).dryRun, true);
  assert.equal(parseArgs(['--certify=/tmp/x.md']).certify, '/tmp/x.md');
  assert.throws(() => parseArgs(['--nope']), /unknown flag/);
});

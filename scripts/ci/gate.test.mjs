import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import {
  EXTRA_STEPS,
  GATE_STEPS,
  MANUAL_WORKFLOWS,
  parseWorkflowJobs,
  allSteps,
  formatCertificate,
  formatSummary,
  parseArgs,
  runGate,
  selectSteps,
} from './gate.mjs';

/** Every push/pull-request job, by workflow file. Manual dispatch-only
 * workflows are excluded by decision in MANUAL_WORKFLOWS, not here. */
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
  ['data-ci.yml', 'validate'],
  ['governance.yml', 'Prohibited-actions matrix (META-010 §1)'],
  ['visual-car-title.yml', 'Car page screenshots (ar + en)'],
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

test('runGate records an unmapped gate and does not call the run ok', async () => {
  const steps = [
    { id: 'one', ci: null, local: { command: 'x', args: [] } },
    { id: 'two', ci: { workflow: 'ci.yml', job: 'J' }, local: null, note: 'no local command yet' },
    { id: 'three', ci: null, local: { command: 'x', args: [] } },
  ];
  const result = await runGate({ steps, exec: async () => 0 });
  assert.equal(result.ok, false);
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
  assert.throws(() => parseArgs(['--nope']), /unknown argument/);
  assert.throws(() => parseArgs(['quality']), /unknown argument: quality/);
  assert.throws(() => parseArgs(['--only=']), /--only needs/);
  assert.throws(() => parseArgs(['--certify=']), /--certify needs/);
  assert.throws(() => parseArgs(['--only=a', '--only=b']), /duplicate argument: --only/);
  assert.throws(
    () => parseArgs(['--certify=/tmp/a', '--certify=/tmp/b']),
    /duplicate argument: --certify/,
  );
  assert.throws(() => parseArgs(['--list', '--list']), /duplicate argument: --list/);
});

test('no workflow job drifts outside the gate or the manual exclusion list', () => {
  const dir = new URL('../../.github/workflows/', import.meta.url);
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
    .sort();
  assert.ok(files.length > 0, 'no workflow files found');
  const mapped = new Set(GATE_STEPS.map((s) => `${s.ci.workflow}::${s.ci.job}`));
  const manual = new Set(MANUAL_WORKFLOWS.map((w) => `${w.workflow}::${w.jobId}`));
  for (const file of files) {
    const jobs = parseWorkflowJobs(readFileSync(new URL(file, dir), 'utf8'));
    assert.ok(jobs.length > 0, `${file}: parser found no jobs, so it cannot vouch for this file`);
    for (const job of jobs) {
      const asGate = mapped.has(`${file}::${job.name}`);
      const asManual = manual.has(`${file}::${job.id}`);
      assert.ok(
        asGate !== asManual,
        `${file} job ${job.id} (${job.name}) must be exactly one of a gate entry or a manual exclusion`,
      );
    }
  }
});

test('parseWorkflowJobs falls back to the job id when a job has no name', () => {
  const jobs = parseWorkflowJobs(
    [
      'name: X',
      'jobs:',
      '  validate:',
      '    runs-on: ubuntu-latest',
      '  named:',
      '    name: Named job',
      '',
    ].join('\n'),
  );
  assert.deepEqual(jobs, [
    { id: 'validate', name: 'validate' },
    { id: 'named', name: 'Named job' },
  ]);
});

test('parseWorkflowJobs sees quoted job ids and names', () => {
  const jobs = parseWorkflowJobs(
    [
      'jobs:',
      '  "publish":',
      '    runs-on: ubuntu-latest',
      "  'named':",
      '    "name": "Named job"',
      '',
    ].join('\n'),
  );
  assert.deepEqual(jobs, [
    { id: 'publish', name: 'publish' },
    { id: 'named', name: 'Named job' },
  ]);
});

test('the certificate names the manual workflows it excludes', () => {
  const text = formatCertificate([], {
    headSha: 'abc123',
    startedAt: '2026-12-31T00:00:00Z',
    ok: true,
    unmappedTotal: 0,
  });
  assert.match(text, /manual workflows excluded by decision/);
  assert.match(text, /production-migrate\.yml/);
});

/** The push branches of one workflow, or null when it has no push trigger.
 * A push trigger with no branch list runs on every branch, so it reads as
 * the wildcard. Only the `on:` block (before `jobs:`) is read. */
function pushBranches(text) {
  const onBlock = text.split(/^jobs:/m)[0];
  const push = onBlock.match(/^ {2}push:[^\n]*\n((?: {4}[^\n]*\n?)*)/m);
  if (!push) return null;
  const inline = push[1].match(/^ {4}branches:\s*\[([^\]]*)\]/m);
  if (inline) {
    return inline[1]
      .split(',')
      .map((b) => b.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
  }
  const listed = [...push[1].matchAll(/^ {6}-\s*['"]?([^'"\n]+?)['"]?\s*$/gm)].map((m) => m[1]);
  return listed.length > 0 ? listed : ['*'];
}

test('every push-triggered workflow runs on the approved-design branch', () => {
  // This branch once had zero CI runs because every push trigger excluded
  // it (docs/review/vision-reviewer-batch-2026-12-31.md). The gate mapped
  // the jobs but never read the triggers, so the omission stayed silent.
  // Removing the branch after merge is a conscious edit to this test.
  const dir = new URL('../../.github/workflows/', import.meta.url);
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
    .sort();
  let pushWorkflows = 0;
  for (const file of files) {
    const branches = pushBranches(readFileSync(new URL(file, dir), 'utf8'));
    if (branches === null) continue;
    pushWorkflows += 1;
    assert.ok(
      branches.includes('*') || branches.includes('feat/vision-approved-design-parts'),
      `${file} push branches [${branches.join(', ')}] exclude feat/vision-approved-design-parts`,
    );
  }
  assert.ok(
    pushWorkflows > 0,
    'no push-triggered workflow found, so this test vouches for nothing',
  );
});

test('manual-excluded workflows stay workflow_dispatch only', () => {
  // The exclusion is a decision about dispatch-only database mutation. If a
  // push/pull_request trigger is added, the workflow stops being manual and
  // must be re-decided, not silently kept outside the gate.
  const dir = new URL('../../.github/workflows/', import.meta.url);
  for (const { workflow } of MANUAL_WORKFLOWS) {
    const text = readFileSync(new URL(workflow, dir), 'utf8');
    const onBlock = text.split(/^jobs:/m)[0];
    assert.match(onBlock, /workflow_dispatch/, `${workflow} lost its dispatch trigger`);
    assert.doesNotMatch(
      onBlock,
      /^ {2}['"]?(push|pull_request|pull_request_target|schedule|release|repository_dispatch|workflow_run|create|delete|deployment|issues|issue_comment)['"]?\s*:/m,
      `${workflow} gained an automatic trigger but is still excluded as manual`,
    );
  }
});

test('the ci.yml database job runs test:db against a postgres:16 service', () => {
  const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const databaseJob = ci.split(/^ {2}database:/m)[1]?.split(/^ {2}[a-z0-9-]+:/m)[0];
  assert.ok(databaseJob, 'ci.yml has no database job');
  assert.match(databaseJob, /image:\s*postgres:16/, 'database job has no postgres:16 service');
  assert.match(databaseJob, /run:\s*pnpm test:db\s*$/m, 'database job never runs pnpm test:db');
  // The migration/import suites and the backup unit suite are publish gates:
  // unwiring any of them must fail here instead of silently staying green.
  for (const command of [
    'pnpm --filter @gap/db test',
    'node packages/db/scripts/run-db-tests.mjs',
    'pnpm test:backup',
  ]) {
    assert.ok(databaseJob.includes(`run: ${command}`), `database job never runs ${command}`);
  }
  const rootPackage = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
  );
  assert.equal(
    rootPackage.scripts['test:db'],
    'pnpm --filter @gap/db test:constraints',
    'root test:db no longer maps to the @gap/db constraint suite',
  );
});

test('every database-job step that runs model-brand-lookup carries the service identity', () => {
  const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const databaseJob = ci.split(/^ {2}database:/m)[1]?.split(/^ {2}[a-z0-9-]+:/m)[0];
  assert.ok(databaseJob, 'ci.yml has no database job');
  // `pnpm --filter @gap/db test` globs tests/*.test.ts, so it runs
  // model-brand-lookup.test.ts just as the dedicated test:model-lookup step
  // does. In CI that file refuses to run without the runner-assigned service
  // container/network, so any step running either command must pass both from
  // the job context; job-level env cannot (the job context is step-scoped).
  const steps = databaseJob.split(/^ {6}- /m).slice(1);
  const lookupSteps = steps.filter((step) =>
    /run:\s*pnpm --filter @gap\/db test(?::model-lookup)?\s*$/m.test(step),
  );
  assert.ok(lookupSteps.length > 0, 'no database-job step runs the model-brand-lookup suite');
  for (const step of lookupSteps) {
    assert.match(
      step,
      /CATALOGUE_SERVICE_CONTAINER_ID:\s*\$\{\{ job\.services\.postgres\.id \}\}/,
      'a step running model-brand-lookup does not pass the service container id',
    );
    assert.match(
      step,
      /CATALOGUE_SERVICE_NETWORK:\s*\$\{\{ job\.services\.postgres\.network \}\}/,
      'a step running model-brand-lookup does not pass the service network',
    );
  }
});

test('every job that builds or starts the web app declares GAP_PHASE=private', () => {
  // `next start` sets NODE_ENV=production, and the web phase gate
  // (apps/web/src/instrumentation.ts) refuses a production process that
  // never declared its phase: the axe, admin-e2e and accessibility jobs
  // answered /ar with 500 for exactly that. CI serves localhost only, so
  // the declaration is GAP_PHASE=private (the internal-demo phase the gate
  // allows on a localhost origin) - never public/preview, which would
  // demand a licensed-assets flag or a Vercel preview deployment.
  const dir = new URL('../../.github/workflows/', import.meta.url);
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
    .sort();
  let webJobs = 0;
  for (const file of files) {
    const text = readFileSync(new URL(file, dir), 'utf8');
    const jobsBlock = text.split(/^jobs:$/m)[1] ?? '';
    const jobStarts = [...jobsBlock.matchAll(/^ {2}([a-z0-9-]+):$/gm)];
    for (let i = 0; i < jobStarts.length; i += 1) {
      const start = jobStarts[i].index;
      const end = i + 1 < jobStarts.length ? jobStarts[i + 1].index : jobsBlock.length;
      const block = jobsBlock.slice(start, end);
      if (!/pnpm --filter @gap\/web (?:build|start)\b/.test(block)) continue;
      webJobs += 1;
      const envBlock = block.split(/^ {4}steps:$/m)[0];
      assert.match(
        envBlock,
        /^ {6}GAP_PHASE:\s*private\s*$/m,
        `${file} job ${jobStarts[i][1]} builds/starts the web app without GAP_PHASE=private in its job env`,
      );
    }
  }
  assert.ok(
    webJobs >= 4,
    `only ${webJobs} web build/start jobs found, so this test vouches for too little`,
  );
});

test('the visual screenshots job cannot silently skip a same-repository PR branch', () => {
  // Regression: the job guard once named feat/catalogue-server-search as the
  // only pull-request head branch. PR #346 from
  // feat/vision-approved-design-parts therefore reported this gate as skipped
  // while every other check passed. The trust boundary is the head repository
  // (forks stay excluded), not a feature-branch name that goes stale.
  const visual = readFileSync(
    new URL('../../.github/workflows/visual-car-title.yml', import.meta.url),
    'utf8',
  );
  const job = visual.split(/^ {2}visual:$/m)[1]?.split(/^ {4}runs-on:/m)[0];
  assert.ok(job, 'visual-car-title.yml has no visual job guard to inspect');
  assert.match(job, /github\.event_name == 'workflow_dispatch'/);
  assert.match(job, /github\.event_name == 'pull_request'/);
  assert.match(job, /github\.event\.pull_request\.base\.ref == 'main'/);
  assert.match(
    job,
    /github\.event\.pull_request\.head\.repo\.full_name == github\.repository/,
    'the visual job lost its same-repository (fork-excluding) guard',
  );
  assert.doesNotMatch(
    job,
    /github\.event\.pull_request\.head\.ref\s*==/,
    'the visual job guard names a head branch again, so other branches will silently skip it',
  );
});

test('the visual fixture and synthetic rows use canonical values the schema accepts', () => {
  // Regression: once the job actually ran on PR #346 it died before any
  // screenshot, because the fixture still stored the pre-0064 fuel spellings
  // ('Petrol', 'petrol (gasoline)') and the synthetic rows still used segment
  // 'family', both rejected by migration 0064's canonical check constraints.
  // Read the allowed sets out of that migration so this test follows the
  // schema instead of restating it.
  const migration = readFileSync(
    new URL('../../packages/db/migrations/0064_car_spec_nine_schema.sql', import.meta.url),
    'utf8',
  );
  const allowed = (constraint) => {
    const block = migration.split(constraint)[1]?.split('))')[0];
    assert.ok(block, `migration 0064 has no ${constraint} to read`);
    return new Set([...block.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]));
  };
  const fixture = readFileSync(
    new URL('../../.github/visual/catalogue-fixture.sql', import.meta.url),
    'utf8',
  );
  const fuels = allowed('ck_engines_fuel_type');
  for (const [, value] of fixture.matchAll(/fuel_type\s*=\s*'([^']+)'/g)) {
    assert.ok(
      fuels.has(value),
      `fixture stores fuel_type '${value}', outside ck_engines_fuel_type`,
    );
  }
  const visual = readFileSync(
    new URL('../../.github/workflows/visual-car-title.yml', import.meta.url),
    'utf8',
  );
  const segments = allowed('ck_vehicle_models_segment');
  const synthetic = visual.match(
    /INSERT INTO vehicle_models \(brand_id, name, slug, body_style, segment, status\)\s*\n\s*VALUES \(brand, 'Fixture Model ' \|\| i, 'fixture-model-' \|\| i, '([^']+)', '([^']+)', 'published'\)/,
  );
  assert.ok(synthetic, 'synthetic vehicle_models insert not found in visual-car-title.yml');
  assert.ok(
    segments.has(synthetic[2]),
    `synthetic segment '${synthetic[2]}' is outside ck_vehicle_models_segment`,
  );
});

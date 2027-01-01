#!/usr/bin/env node
// One local command that runs the same gates the CI workflows run, in the same order.
//
// Every entry below names the workflow file and the job it stands for. The command is the
// local equivalent of that job; where no local command exists yet the entry says so instead
// of running something that looks similar. `--certify=<path>` writes what actually ran, so a
// claim of equivalence can point at a record instead of a memory of one.
import { execFileSync } from 'node:child_process';

/**
 * The CI gates, in the order a change meets them. `ci` is the workflow and job each entry
 * stands for; `local` is the command that reproduces it here, or null with a note.
 */
export const GATE_STEPS = [
  {
    id: 'quality',
    ci: { workflow: 'ci.yml', job: 'Lint, format, types' },
    // Every non-install step of the CI job, in CI order. The one step left
    // out is the advisory `pnpm audit --prod`: it needs the network and is
    // continue-on-error in CI, so it never decides acceptance.
    local: {
      command: 'sh',
      args: [
        '-c',
        [
          'node tools/3d/verify-lods.mjs',
          'pnpm test:wave-zero',
          'pnpm build:real-device --check',
          'pnpm lint',
          'pnpm format:check',
          'node scripts/schema-docs.mjs --check',
          'pnpm typecheck',
          'pnpm check:licenses',
          'pnpm audit:licenses',
          'node apps/web/scripts/gen-asset-manifest.mjs',
          'pnpm exec prettier --write apps/web/public/models/asset_manifest.json',
          'git diff --exit-code apps/web/public/models/asset_manifest.json && test -z "$(git status --porcelain -- apps/web/public/models/asset_manifest.json)"',
          'bash scripts/lint-demo-grade.sh',
          'node --test --experimental-strip-types apps/web/tests/3d-publish.test.ts',
          'TSX_TSCONFIG_PATH=$PWD/apps/web/tsconfig.test.json node --import tsx --test --test-name-pattern "committed snapshot" apps/web/tests/catalog.test.ts',
          'pnpm python:deps',
          'PYTHONPATH=$PWD/.py-deps python3 tools/dataset/test_export_deterministic.py',
          'pnpm check:bidi',
          'pnpm check:phase',
          'pnpm test:i18n',
          'pnpm --filter @gap/web test:unit',
          'pnpm test:phase',
          'pnpm test:i18n-render',
          'pnpm i18n:check',
          'pnpm check:contrast',
          'pnpm test:ingestion',
          'pnpm test:images',
          'pnpm test:licenses',
          'pnpm validate:licenses',
          'pnpm test:company',
          'pnpm test:models',
          'pnpm validate:models',
          'pnpm test:parts',
          'pnpm --filter @gap/db test:candidate-pool && pnpm --filter @gap/db test:importer-lib',
          'pnpm test:generations',
          'pnpm validate:generations',
          'pnpm test:centers',
          'pnpm check:legal',
          'node tools/legal/check-legal.mjs --self-test',
        ].join(' && '),
      ],
    },
    note: 'advisory network step `pnpm audit --prod` not run locally; it cannot fail the CI job either',
  },
  {
    id: 'dataset',
    ci: {
      workflow: 'ci.yml',
      job: 'Dataset invariants (schema, coverage, row counts, dedupe provenance)',
    },
    local: {
      command: 'sh',
      args: [
        '-c',
        [
          'python3 tools/dataset/validate.py --baseline',
          'python3 tools/dataset/invariants.py',
          'python3 tools/dataset/quality_selftest.py',
          'python3 tools/dataset/quality.py',
          'python3 tools/dataset/rowcounts.py --check',
          'python3 tools/dataset/test_rowcounts.py',
          'python3 tools/dataset/dedupe.py --check',
          'python3 tools/ci/python-deps.py',
          'PYTHONPATH=$PWD/.py-deps python3 tools/dataset/export.py',
          'PYTHONPATH=$PWD/.py-deps python3 tools/dataset/check_export_drift.py',
          'pnpm validate:all-data:check',
          'pnpm check:performance-budget -- --allow-partial',
          'pnpm validate:parts',
        ].join(' && '),
      ],
    },
    note: 'row-count and dedupe checks read git history, so a shallow clone cannot reproduce this job',
  },
  {
    id: 'database',
    ci: {
      workflow: 'ci.yml',
      job: 'Database (migrations, 87 constraint tests, rollback, seed) in postgres:16 container',
    },
    local: {
      command: 'sh',
      args: [
        '-c',
        [
          'pnpm test:db',
          'pnpm --filter @gap/db test',
          'node packages/db/scripts/run-db-tests.mjs',
          'pnpm test:backup',
          'pnpm --filter @gap/db test:model-lookup',
          'pnpm --filter @gap/db test:mutations',
          'pnpm db:rollback:test',
          'pnpm --filter @gap/db test:license-approval',
          'pnpm --filter @gap/db test:seed',
          'pnpm db:migrate:deploy',
          'pnpm db:seed',
          'pnpm tsx scripts/ingestion/validate-all.ts --min-vpic 0',
          'pnpm --filter @gap/db test:image-registry',
          'pnpm validate:image-registry',
          'pnpm --filter @gap/db exec tsx ../../scripts/ingestion/validate-data.ts',
          'pnpm validate:licenses --database',
          'pnpm --filter @gap/db test:backup-restore',
          'pnpm db:types',
          'git diff --exit-code packages/db/src/generated/db-types.ts && test -z "$(git status --porcelain -- packages/db/src/generated/db-types.ts)"',
        ].join(' && '),
      ],
    },
    note: 'needs a local postgres 16 (DATABASE_URL) and postgresql-client-16 for backup-restore; PGlite runs are not this gate',
  },
  {
    id: 'compose',
    ci: {
      workflow: 'ci.yml',
      job: 'docker compose (postgres 16 + redis healthy, connection test, migrations)',
    },
    local: null,
    note: 'no local equivalent: it starts docker compose, which this machine does not run',
  },
  {
    id: 'api',
    ci: { workflow: 'ci.yml', job: 'API tests with coverage gate (80%)' },
    local: {
      command: 'sh',
      args: [
        '-c',
        // The base must not be HEAD: after a commit, comparing the committed
        // openapi.json with HEAD compares it with itself and every committed
        // break passes. CI compares against the PR base / push-before; the
        // local mirror compares against the merge-base with main (override
        // with OPENAPI_BASE). No resolvable base fails the step, like CI.
        'BASE="${OPENAPI_BASE:-$(git merge-base HEAD origin/main 2>/dev/null || git merge-base HEAD main 2>/dev/null)}"; if [ -n "$BASE" ] && [ "$(git rev-parse "$BASE" 2>/dev/null)" = "$(git rev-parse HEAD)" ]; then BASE="$(git rev-parse HEAD^1 2>/dev/null)"; fi; test -n "$BASE" && test "$(git rev-parse "$BASE")" != "$(git rev-parse HEAD)" && pnpm --filter @gap/api openapi:breaking -- --base "$BASE" && pnpm --filter @gap/api test',
      ],
    },
  },
  {
    id: 'web-build',
    ci: { workflow: 'ci.yml', job: 'Web build + Storybook build (against the real API)' },
    local: {
      command: 'sh',
      args: ['-c', 'pnpm --filter @gap/web build && pnpm --filter @gap/ui build-storybook'],
    },
    note: 'CI also seeds/imports a postgres catalogue, builds the API, runs the catalogue tests and the bundle budget; those need the database job setup and are not reproduced here',
  },
  {
    id: 'a11y-lighthouse',
    ci: {
      workflow: 'ci.yml',
      job: 'axe WCAG 2.2 (app + Storybook) and Lighthouse CI (mobile, median of 3)',
    },
    local: { command: 'pnpm', args: ['--filter', '@gap/web', 'test:a11y'] },
    note: 'the local run covers axe; the Lighthouse median-of-3 needs a running server and Chrome',
  },
  {
    id: 'admin-e2e',
    ci: { workflow: 'ci.yml', job: 'Admin console e2e (Playwright) with axe and screenshots' },
    local: { command: 'pnpm', args: ['--filter', '@gap/web', 'exec', 'playwright', 'test'] },
    note: 'needs the Playwright browsers and a running API and web server',
  },
  {
    id: 'a11y-pages',
    ci: { workflow: 'a11y.yml', job: 'axe over every page, ar + en' },
    local: null,
    note: 'shares the local axe command with a11y-lighthouse; the every-page sweep needs a running server',
  },
  {
    id: 'data-ci',
    ci: { workflow: 'data-ci.yml', job: 'validate' },
    local: null,
    note: 'no local equivalent: it migrates and seeds a throwaway postgres 16, then runs the live NHTSA/Wikimedia ingestion before validate-data',
  },
  {
    id: 'governance',
    ci: { workflow: 'governance.yml', job: 'Prohibited-actions matrix (META-010 §1)' },
    local: {
      command: 'sh',
      args: [
        '-c',
        'node tools/governance/check-prohibited-actions-matrix.mjs && node scripts/governance/build-matrix.mjs && git diff --exit-code docs/governance/prohibited-actions-matrix.json docs/governance/prohibited-actions-matrix.md && test -z "$(git status --porcelain -- docs/governance/prohibited-actions-matrix.json docs/governance/prohibited-actions-matrix.md)"',
      ],
    },
  },
  {
    id: 'visual',
    ci: { workflow: 'visual-car-title.yml', job: 'Car page screenshots (ar + en)' },
    local: null,
    note: 'manual dispatch, or a guarded pull request into main from feat/catalogue-server-search only; needs seeded postgres, API, web server and a browser',
  },
  {
    id: '3d-smoke',
    ci: { workflow: '3d-ci.yml', job: 'Optimizer smoke (coupe)' },
    local: null,
    note: 'no local equivalent: downloads the pinned Blender 5.3.1 tarball and runs scripts/3d/optimize_glb.py inside it',
  },
  {
    id: '3d-models',
    ci: { workflow: '3d-ci.yml', job: 'Optimize the four studio vehicles' },
    local: null,
    note: 'no local equivalent: same pinned Blender download, twelve optimize_glb.py runs and the artifacts summary',
  },
  {
    id: '3d-target',
    ci: { workflow: '3d-ci.yml', job: 'Achievable-savings target (per model)' },
    local: null,
    note: 'no local equivalent: consumes the 3d-models job artifacts, which only exist inside that CI run',
  },
];

/**
 * Workflows that are deliberately not acceptance gates: they run only on
 * workflow_dispatch and mutate a shared database. They are named here so a
 * missing gate entry reads as a decision, not an omission. The drift test
 * in gate.test.mjs requires every workflow job to be either a GATE_STEPS
 * entry or listed here.
 */
export const MANUAL_WORKFLOWS = [
  {
    workflow: 'preview-migrate.yml',
    jobId: 'migrate',
    note: 'workflow_dispatch only; migrates the preview database',
  },
  {
    workflow: 'production-migrate.yml',
    jobId: 'migrate',
    note: 'workflow_dispatch only; migrates production (0053 then 0054), never an acceptance gate',
  },
];

/**
 * The jobs a workflow file declares, as `{ id, name }` where name falls back
 * to the job id (GitHub's own display rule). Deliberately a small line
 * parser, not YAML: it only has to see the two-space job ids under `jobs:`
 * and their four-space `name:`, and the drift test fails loudly if a
 * workflow is ever written in a shape it cannot read.
 */
export function parseWorkflowJobs(text) {
  const jobs = [];
  let inJobs = false;
  for (const line of text.split('\n')) {
    if (line === 'jobs:') {
      inJobs = true;
      continue;
    }
    if (!inJobs) continue;
    const job = line.match(
      /^ {2}(?:"([A-Za-z0-9_-]+)"|'([A-Za-z0-9_-]+)'|([A-Za-z0-9_-]+)):\s*(?:#.*)?$/,
    );
    if (job) {
      const id = job[1] ?? job[2] ?? job[3];
      jobs.push({ id, name: id });
      continue;
    }
    const name = line.match(/^ {4}(?:"name"|'name'|name): (.+)$/);
    if (name && jobs.length > 0)
      jobs[jobs.length - 1].name = name[1].trim().replace(/^(["'])(.*)\1$/, '$2');
  }
  return jobs;
}

/** Gates that exist only for wave zero, with no CI job behind them. */
export const EXTRA_STEPS = [
  {
    id: 'phase',
    ci: null,
    local: {
      command: 'sh',
      args: [
        '-c',
        'node --test apps/web/scripts/check-phase.test.mjs && node apps/web/scripts/check-phase.mjs',
      ],
    },
  },
  {
    id: 'preview',
    ci: null,
    local: { command: 'node', args: ['--test', 'apps/web/scripts/preview-mode.test.mjs'] },
  },
  {
    id: 'web-server-units',
    ci: null,
    local: {
      command: 'node',
      args: [
        '--test',
        '--conditions=react-server',
        '--experimental-strip-types',
        'apps/web/tests/image-display-db-url.test.ts',
        'apps/web/tests/api-trusted-source.test.ts',
      ],
    },
  },
  {
    id: 'wave-zero',
    ci: null,
    local: {
      command: 'node',
      args: [
        '--test',
        'scripts/ci/gate.test.mjs',
        'scripts/ci/preview-oidc-guard.test.mjs',
        'scripts/ci/schema-inventory.test.mjs',
        'scripts/ci/production-migrate-plan.test.mjs',
      ],
    },
  },
];

export function allSteps() {
  return [...GATE_STEPS, ...EXTRA_STEPS];
}

export function selectSteps(steps, only) {
  if (!only || only.length === 0) return steps.slice();
  const known = new Set(steps.map((step) => step.id));
  const unknown = only.filter((id) => !known.has(id));
  if (unknown.length > 0) {
    throw new Error(
      `unknown gate step(s): ${unknown.join(', ')}. Known steps: ${[...known].join(', ')}`,
    );
  }
  const wanted = new Set(only);
  return steps.filter((step) => wanted.has(step.id));
}

export function parseArgs(argv) {
  const options = { only: [], list: false, dryRun: false, certify: null };
  const seen = new Set();
  for (const arg of argv) {
    const flag = arg.startsWith('--only=')
      ? '--only'
      : arg.startsWith('--certify=')
        ? '--certify'
        : arg;
    if (seen.has(flag)) throw new Error(`duplicate argument: ${flag}`);
    seen.add(flag);
    if (arg === '--list') options.list = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg.startsWith('--only=')) {
      options.only = arg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (options.only.length === 0) throw new Error('--only needs at least one gate step');
    } else if (arg.startsWith('--certify=')) {
      options.certify = arg.slice('--certify='.length).trim();
      if (!options.certify) throw new Error('--certify needs a file path');
    } else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

/**
 * Run the steps in order, stop at the first failure, and record what happened. A step with no
 * local command is recorded as unmapped: it neither passes nor fails the run, and it keeps the
 * run from being called complete.
 */
export async function runGate({ steps, exec }) {
  const results = [];
  for (const step of steps) {
    if (!step.local) {
      results.push({
        id: step.id,
        ci: step.ci,
        status: 'unmapped',
        exitCode: null,
        ms: 0,
        note: step.note ?? '',
      });
      continue;
    }
    const startedAt = Date.now();
    const code = await exec(step.local.command, step.local.args);
    const status = code === 0 ? 'pass' : 'fail';
    results.push({
      id: step.id,
      ci: step.ci,
      status,
      exitCode: code,
      ms: Date.now() - startedAt,
      note: step.note ?? '',
    });
    if (code !== 0) break;
  }
  const failed = results.find((r) => r.status === 'fail') ?? null;
  const unmapped = results.filter((r) => r.status === 'unmapped');
  return { ok: !failed && unmapped.length === 0, failed, unmapped, results };
}

export function formatSummary(results, ok) {
  const lines = results.map((r) => {
    const label = `${r.id} <- ${r.ci ? `${r.ci.workflow} / ${r.ci.job}` : 'wave zero'}`;
    const verdict = r.status === 'pass' ? 'PASS' : r.status === 'fail' ? 'FAIL' : 'NONE';
    return `${verdict}  ${label}${r.note ? `  (${r.note})` : ''}`;
  });
  const passed = results.filter((r) => r.status === 'pass').length;
  const unmapped = results.filter((r) => r.status === 'unmapped').length;
  lines.push('');
  lines.push(
    ok
      ? `gate: ${passed}/${results.length} passed, ${unmapped} without a local command`
      : `gate: stopped at ${results[results.length - 1].id}, ${passed}/${results.length} passed, ${unmapped} without a local command`,
  );
  return lines.join('\n');
}

/** The record of a run: what ran, against which CI job, on which head. */
export function formatCertificate(
  results,
  { headSha, startedAt, ok, unmappedTotal, partial = false, dirty = false, notRun = [] },
) {
  const rows = results.map((r) => {
    const ci = r.ci ? `${r.ci.workflow} / ${r.ci.job}` : 'wave zero (no CI job)';
    const verdict =
      r.status === 'pass' ? 'pass' : r.status === 'fail' ? `fail (exit ${r.exitCode})` : 'not run';
    return `| ${r.id} | ${ci} | ${verdict} | ${(r.ms / 1000).toFixed(1)}s |${r.note ? ` ${r.note} |` : ' |'}`;
  });
  const unmapped = unmappedTotal ?? results.filter((r) => r.status === 'unmapped').length;
  return [
    '# Local gate certificate',
    '',
    `- head: \`${headSha}\``,
    `- started: ${startedAt}`,
    `- result: ${ok ? 'all selected gates passed' : 'incomplete or failed'}`,
    `- partial selection: ${partial ? 'yes' : 'no'}`,
    `- dirty worktree: ${dirty ? 'yes' : 'no'}`,
    `- steps not run: ${notRun.length ? notRun.join(', ') : 'none'}`,
    `- gates without a local command: ${unmapped}`,
    `- equivalence with CI: **not claimed** while ${unmapped} gate(s) have no local command`,
    `- manual workflows excluded by decision, not omission: ${MANUAL_WORKFLOWS.map((w) => `${w.workflow} (${w.note})`).join('; ')}`,
    '',
    '| gate | CI job it stands for | result | time | note |',
    '|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n');
}

function headSha() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const steps = selectSteps(allSteps(), options.only);
  if (options.list) {
    for (const step of steps) {
      const ci = step.ci ? `${step.ci.workflow} / ${step.ci.job}` : 'wave zero';
      const local = step.local
        ? `${step.local.command} ${step.local.args.join(' ')}`
        : `no local command (${step.note})`;
      console.log(`${step.id}\t${ci}\t${local}`);
    }
    for (const manual of MANUAL_WORKFLOWS) {
      console.log(`(manual)\t${manual.workflow} / ${manual.jobId}\texcluded: ${manual.note}`);
    }
    return 0;
  }
  if (options.dryRun) {
    for (const step of steps) {
      console.log(
        step.local
          ? `would run: ${step.id} -> ${step.local.command} ${step.local.args.join(' ')}`
          : `would skip: ${step.id} (${step.note})`,
      );
    }
    return 0;
  }
  const { spawn } = await import('node:child_process');
  const exec = (command, args) =>
    new Promise((resolve) => {
      const child = spawn(command, args, { stdio: 'inherit', shell: false });
      child.on('error', () => resolve(127));
      child.on('close', (code) => resolve(code ?? 1));
    });
  const startedAt = new Date().toISOString();
  const startHead = headSha();
  const worktreeDirty = () => {
    try {
      return execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim().length > 0;
    } catch {
      return true;
    }
  };
  const startDirty = worktreeDirty();
  const { ok, results } = await runGate({ steps, exec });
  const endHead = headSha();
  const dirty = startDirty || worktreeDirty() || endHead !== startHead;
  const completeOk = ok && options.only.length === 0 && !dirty && results.length === steps.length;
  console.log(`\n${formatSummary(results, completeOk)}`);
  if (options.certify) {
    const { writeFileSync } = await import('node:fs');
    const unmappedTotal = steps.filter((step) => !step.local).length;
    writeFileSync(
      options.certify,
      formatCertificate(results, {
        headSha: startHead,
        startedAt,
        ok: completeOk,
        unmappedTotal,
        partial: options.only.length > 0,
        dirty,
        notRun: steps.slice(results.length).map((s) => s.id),
      }),
    );
    console.log(`certificate: ${options.certify}`);
  }
  return completeOk ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(`gate: ${error.message}`);
      process.exit(2);
    },
  );
}

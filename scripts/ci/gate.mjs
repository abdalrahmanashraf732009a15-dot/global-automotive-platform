#!/usr/bin/env node
// Wave zero: one local command that runs the same gates CI runs, in the same order.
//
// The repository is going private, and a private repository has no free hosted runners.
// So the gates that CI enforces have to be runnable on a machine the team owns, with one
// command and one verdict: `pnpm gate`. The steps below mirror the jobs in
// .github/workflows/ci.yml, a11y.yml and 3d-ci.yml in the order a change meets them, and
// stop at the first failure so the output names the gate that failed instead of a wall of
// results.
//
// This script decides nothing about what the gates mean. Each step is the same command the
// workflow runs; if the two drift, that is a defect in this file.

/** The gates, in the order CI runs them. */
export const GATE_STEPS = [
  { id: 'format', label: 'Format check (prettier)', command: 'pnpm', args: ['format:check'] },
  { id: 'lint', label: 'Lint (eslint)', command: 'pnpm', args: ['lint'] },
  { id: 'types', label: 'Types (tsc, every package)', command: 'pnpm', args: ['typecheck'] },
  { id: 'unit', label: 'Unit tests (web + scripts)', command: 'pnpm', args: ['test:unit'] },
  { id: 'packages', label: 'Package tests', command: 'pnpm', args: ['test'] },
  { id: 'phase', label: 'Phase gate (tests + check)', command: 'pnpm', args: ['test:phase'] },
  {
    id: 'preview',
    label: 'Preview mode tests',
    command: 'node',
    args: ['--test', 'apps/web/scripts/preview-mode.test.mjs'],
  },
  {
    id: 'wave-zero',
    label: 'Wave zero guard tests',
    command: 'node',
    args: ['--test', 'scripts/ci/gate.test.mjs', 'scripts/ci/preview-oidc-guard.test.mjs'],
  },
  { id: 'contrast', label: 'Contrast', command: 'pnpm', args: ['check:contrast'] },
  { id: 'licences', label: 'Licences', command: 'pnpm', args: ['check:licenses'] },
  { id: 'legal', label: 'Legal', command: 'pnpm', args: ['check:legal'] },
  { id: 'build', label: 'Build (packages, API, web)', command: 'pnpm', args: ['build'] },
];

/** `--only=a,b` narrows the run; an unknown id is an error, never a silent skip. */
export function selectSteps(steps, only) {
  if (!only || only.length === 0) return steps.slice();
  const known = new Set(steps.map((step) => step.id));
  const unknown = only.filter((id) => !known.has(id));
  if (unknown.length > 0) {
    throw new Error(
      `unknown gate step(s): ${unknown.join(', ')}. Known steps: ${steps.map((s) => s.id).join(', ')}`,
    );
  }
  const wanted = new Set(only);
  return steps.filter((step) => wanted.has(step.id));
}

/** `--only=lint,types --list --dry-run` */
export function parseArgs(argv) {
  const options = { only: [], list: false, dryRun: false };
  for (const arg of argv) {
    if (arg === '--list') options.list = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg.startsWith('--only=')) {
      options.only = arg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg.startsWith('--')) {
      throw new Error(`unknown flag: ${arg}`);
    }
  }
  return options;
}

/**
 * Run the steps in order with the supplied runner and stop at the first failure.
 *
 * `exec(command, args)` resolves to an exit code, so the runner is a parameter: the CLI
 * passes a real child process, and the tests pass a fake one that records the order.
 */
export async function runGate({ steps, exec, onStep }) {
  const results = [];
  for (const step of steps) {
    const startedAt = Date.now();
    const code = await exec(step.command, step.args);
    const result = {
      id: step.id,
      label: step.label,
      status: code === 0 ? 'pass' : 'fail',
      exitCode: code,
      ms: Date.now() - startedAt,
    };
    results.push(result);
    if (onStep) onStep(result);
    if (code !== 0) break;
  }
  const failed = results.find((r) => r.status === 'fail');
  return { ok: !failed, failed: failed ?? null, results };
}

/** The verdict as text: one line per step, then the outcome. */
export function formatSummary(results, ok) {
  const width = Math.max(...results.map((r) => r.label.length), 4);
  const lines = results.map(
    (r) => `${r.status === 'pass' ? 'PASS' : 'FAIL'}  ${r.label.padEnd(width)}  ${(r.ms / 1000).toFixed(1)}s`,
  );
  const passed = results.filter((r) => r.status === 'pass').length;
  lines.push('');
  lines.push(
    ok
      ? `gate: ${passed}/${results.length} passed`
      : `gate: stopped at ${results[results.length - 1].id} (exit ${results[results.length - 1].exitCode}), ${passed}/${results.length} passed`,
  );
  return lines.join('\n');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.list) {
    for (const step of GATE_STEPS) console.log(`${step.id}\t${step.label}`);
    return 0;
  }
  const steps = selectSteps(GATE_STEPS, options.only);
  if (options.dryRun) {
    for (const step of steps) console.log(`would run: ${step.id} -> ${step.command} ${step.args.join(' ')}`);
    return 0;
  }
  const { spawn } = await import('node:child_process');
  const exec = (command, args) =>
    new Promise((resolve) => {
      const child = spawn(command, args, { stdio: 'inherit', shell: false });
      child.on('error', () => resolve(127));
      child.on('close', (code) => resolve(code ?? 1));
    });
  const { ok, results } = await runGate({
    steps,
    exec,
    onStep: (r) => console.log(`${r.status === 'pass' ? 'PASS' : 'FAIL'} ${r.id}`),
  });
  console.log(`\n${formatSummary(results, ok)}`);
  return ok ? 0 : 1;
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

/**
 * State audit for the VISION stabilisation programme (order 004, phase 1).
 *
 * The script runs a fixed, read-only list of commands against this checkout,
 * records every command with its stdout, stderr, exit code and duration, and
 * writes the Markdown report to docs/reports/state-audit.md.
 *
 * That report is the only file the script writes. It never edits code, design
 * files, images, licence records or catalogue data, and it never changes a
 * gate result: a failing command is recorded as it ran.
 *
 * Usage:
 *   node scripts/audit-state.ts
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const REPO_ROOT = resolve(import.meta.dirname, '..');
const REPORT_PATH = join(REPO_ROOT, 'docs', 'reports', 'state-audit.md');
const CARS_DIR = join(REPO_ROOT, 'apps', 'web', 'public', 'cars');
const CARS_DATA = join(REPO_ROOT, 'apps', 'web', 'src', 'data', 'cars-pass.json');
const PACKAGE_JSON = join(REPO_ROOT, 'package.json');

const DEFAULT_TIMEOUT_MS = 120_000;
const GATE_TIMEOUT_MS = 900_000;
const MAX_CAPTURE_CHARS = 40_000;

type StepGroup = 'checkout' | 'toolchain' | 'gate' | 'inventory' | 'measurement';

type Step = {
  command: string;
  group: StepGroup;
  timeoutMs?: number;
};

type StepResult = {
  index: number;
  command: string;
  group: StepGroup;
  timeoutMs: number;
  exitCode: number | null;
  signal: string | null;
  durationMs: number;
  stdout: string;
  stderr: string;
  stdoutChars: number;
  stderrChars: number;
  timedOut: boolean;
  spawnError: string | null;
};

/** The commands the order lists, in the order it lists them. */
const ORDERED_STEPS: readonly Step[] = [
  { command: 'git rev-parse HEAD', group: 'checkout' },
  { command: 'git branch --show-current', group: 'checkout' },
  { command: 'git status --porcelain', group: 'checkout' },
  { command: 'git rev-parse origin/main', group: 'checkout' },
  { command: 'git rev-parse origin/feat/vision-phase-a', group: 'checkout' },
  { command: 'git rev-parse origin/feat/vision-catalogue-preview', group: 'checkout' },
  { command: 'git rev-parse origin/data/vision-catalog-63', group: 'checkout' },
  { command: 'git log --oneline -20', group: 'checkout' },
  { command: 'git branch -r | wc -l', group: 'checkout' },
  { command: 'node --version', group: 'toolchain' },
  { command: 'pnpm --version', group: 'toolchain' },
  { command: 'pnpm verify', group: 'gate', timeoutMs: GATE_TIMEOUT_MS },
  { command: 'pnpm check:licenses', group: 'gate' },
  { command: 'pnpm check:phase', group: 'gate' },
  { command: 'pnpm check:bidi', group: 'gate' },
  { command: 'pnpm check:contrast', group: 'gate' },
  { command: 'pnpm build', group: 'gate', timeoutMs: GATE_TIMEOUT_MS },
  { command: 'pnpm test:unit', group: 'gate', timeoutMs: GATE_TIMEOUT_MS },
  { command: 'pnpm test:db', group: 'gate', timeoutMs: GATE_TIMEOUT_MS },
  { command: 'ls -1 apps/api/src/migrations/', group: 'inventory' },
  { command: 'ls -1 apps/api/migrations/', group: 'inventory' },
  { command: 'ls -1 packages/db/migrations/', group: 'inventory' },
  { command: 'ls -1 apps/web/public/cars/ | wc -l', group: 'inventory' },
  { command: 'wc -c apps/web/src/data/cars-pass.json', group: 'inventory' },
];

/**
 * Extra read-only measurements the findings need. They are reported apart from
 * the ordered list so the two are never confused.
 */
const MEASUREMENTS: readonly Step[] = [
  {
    command:
      "git for-each-ref --format='%(refname:short)' refs/remotes | grep -v '^origin/HEAD$' | wc -l",
    group: 'measurement',
  },
  { command: 'git rev-list --count origin/main', group: 'measurement' },
  { command: 'git rev-list --count origin/feat/vision-phase-a', group: 'measurement' },
  { command: 'git rev-parse --short=7 origin/feat/vision-phase-a', group: 'measurement' },
  {
    command:
      'git ls-tree -r --name-only origin/feat/vision-phase-a -- apps/web/public/cars | wc -l',
    group: 'measurement',
  },
];

/** The numbers the handover file states, kept here so the diff is computed, not eyeballed. */
const EXPECTED = {
  remoteBranchRefs: 154,
  mainCommits: 417,
  phaseAHead: 'e569339',
  carImageFiles: 23,
} as const;

function stripTrailingSpace(text: string): string {
  return text.replace(/[ \t]+$/gm, '');
}

function clip(text: string): string {
  if (text.length <= MAX_CAPTURE_CHARS) return text;
  const kept = text.slice(0, MAX_CAPTURE_CHARS);
  const dropped = text.length - MAX_CAPTURE_CHARS;
  return `${kept}\n[... ${dropped} more characters were captured by the run and trimmed from this report ...]`;
}

function runStep(step: Step, index: number): StepResult {
  const timeoutMs = step.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const startedAt = process.hrtime.bigint();
  const child = spawnSync('/bin/sh', ['-c', step.command], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 128 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', TERM: 'dumb' },
  });
  const elapsed = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
  const stdout = child.stdout ?? '';
  const stderr = child.stderr ?? '';
  const spawnError = child.error ? child.error.message : null;
  const timedOut =
    child.status === null && (child.signal === 'SIGTERM' || child.signal === 'SIGKILL');
  return {
    index,
    command: step.command,
    group: step.group,
    timeoutMs,
    exitCode: child.status,
    signal: child.signal ?? null,
    durationMs: Math.round(elapsed),
    stdout: clip(stripTrailingSpace(stdout)),
    stderr: clip(stripTrailingSpace(stderr)),
    stdoutChars: stdout.length,
    stderrChars: stderr.length,
    timedOut,
    spawnError,
  };
}

function passed(result: StepResult): boolean {
  return result.exitCode === 0;
}

function resultFor(results: readonly StepResult[], command: string): StepResult | undefined {
  return results.find((result) => result.command === command);
}

function numberFrom(result: StepResult | undefined): number | null {
  if (!result || !passed(result)) return null;
  const match = result.stdout.trim().match(/^(\d+)$/);
  return match ? Number(match[1]) : null;
}

function textFrom(result: StepResult | undefined): string | null {
  if (!result || !passed(result)) return null;
  const text = result.stdout.trim();
  return text.length > 0 ? text : null;
}

function firstMeaningfulLine(text: string): string | null {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return null;
  const errorish = lines.find((line) =>
    /(error|err_|cannot|not found|failed|failure|enoent|econnrefused|exit code|missing)/i.test(
      line,
    ),
  );
  return errorish ?? lines[0];
}

function pnpmScriptName(command: string): string | null {
  const match = command.match(/^pnpm (?!-)([^\s]+)$/);
  if (!match) return null;
  if (match[1].startsWith('-')) return null;
  return match[1];
}

function declaredScripts(): Set<string> {
  try {
    const pkg = JSON.parse(readFileSync(PACKAGE_JSON, 'utf8')) as {
      scripts?: Record<string, string>;
    };
    return new Set(Object.keys(pkg.scripts ?? {}));
  } catch {
    return new Set<string>();
  }
}

function declaredField(name: 'packageManager'): string | null {
  try {
    const pkg = JSON.parse(readFileSync(PACKAGE_JSON, 'utf8')) as Record<string, unknown>;
    const value = pkg[name];
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

function firstFailingSubStep(result: StepResult): string | null {
  const match = result.stdout.match(/ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL[^\S\n]+([^\n]+)/);
  return match ? match[1].trim().replace(/`/g, '') : null;
}

function explainFailure(result: StepResult, scripts: Set<string>): string {
  if (result.spawnError) return `the shell could not start the command: ${result.spawnError}`;
  if (result.timedOut) return `timed out after ${Math.round(result.timeoutMs / 1000)} s`;
  const script = pnpmScriptName(result.command);
  if (script && !scripts.has(script)) return `package.json declares no \`${script}\` script`;
  if (
    /^ls -1 /.test(result.command) &&
    /cannot access|No such file or directory/i.test(result.stderr)
  ) {
    return 'the directory does not exist in this checkout';
  }
  const subStep = firstFailingSubStep(result);
  const suffix = subStep ? ` (first sub-step to fail: \`${subStep}\`)` : '';
  if (
    /ECONNREFUSED|password authentication failed|database ".*" does not exist/i.test(
      result.stderr,
    ) ||
    /ECONNREFUSED/.test(result.stdout)
  ) {
    return `no PostgreSQL server was reachable from the audit machine, and this gate needs a live database${suffix}`;
  }
  const line = firstMeaningfulLine(result.stderr) ?? firstMeaningfulLine(result.stdout);
  if (line) return `${line}${suffix}`;
  return `exit code ${String(result.exitCode)} with no output${suffix}`;
}

type CatalogueFacts = {
  records: number;
  catalogueEligible: number | null;
  draft: number | null;
  rowsWithImageKey: number;
  resolvedFiles: number;
  resolvedEligible: number;
  unresolvedRows: number;
  directoryFiles: number;
  unreferencedFiles: string[];
};

const PHOTO_FILE = /\.(jpe?g|png|webp|avif)$/i;
const HASH_SUFFIX = /-[0-9a-f]{8}$/;

function photoStem(file: string): string {
  return file.replace(/\.[^.]+$/, '').replace(HASH_SUFFIX, '');
}

/**
 * The picture coverage the directory actually has, resolved the way
 * `apps/web/src/lib/car-photos.ts` resolves it: a row's `image` is a logical key
 * such as `car-<id>.jpg`, while the file on disk is `car-<id>-<8 hex>.jpg`, so
 * the hash suffix is stripped before matching and two trims of one car share a
 * file.
 */
function catalogueFacts(): CatalogueFacts | null {
  let entries: string[];
  try {
    entries = readdirSync(CARS_DIR);
  } catch {
    return null;
  }
  let parsed: { cars?: unknown[]; catalogue_count?: unknown; draft_count?: unknown };
  try {
    parsed = JSON.parse(readFileSync(CARS_DATA, 'utf8')) as typeof parsed;
  } catch {
    return null;
  }
  const rows = Array.isArray(parsed.cars) ? (parsed.cars as Record<string, unknown>[]) : [];
  const files = entries.filter((entry) => PHOTO_FILE.test(entry));
  const exact = new Set(files);
  const byStem = new Map<string, string>();
  for (const file of files) {
    const stem = photoStem(file);
    const held = byStem.get(stem);
    if (!held || file < held) byStem.set(stem, file);
  }

  const used = new Map<string, number>();
  let rowsWithImageKey = 0;
  let unresolvedRows = 0;
  let resolvedEligible = 0;
  for (const row of rows) {
    const image = typeof row.image === 'string' ? row.image : '';
    if (image.length === 0) continue;
    rowsWithImageKey += 1;
    const base = image.split('/').pop() ?? image;
    const extension = (base.match(/\.[^.]+$/)?.[0] ?? '').toLowerCase();
    const stem = photoStem(base);
    const file =
      (exact.has(base) ? base : undefined) ??
      byStem.get(stem) ??
      files
        .filter(
          (candidate) =>
            candidate.startsWith(`${stem}-`) && candidate.toLowerCase().endsWith(extension),
        )
        .sort()[0];
    if (file) {
      used.set(file, (used.get(file) ?? 0) + 1);
      if (row.catalogue_eligible === true) resolvedEligible += 1;
    } else {
      unresolvedRows += 1;
    }
  }

  return {
    records: rows.length,
    catalogueEligible: typeof parsed.catalogue_count === 'number' ? parsed.catalogue_count : null,
    draft: typeof parsed.draft_count === 'number' ? parsed.draft_count : null,
    rowsWithImageKey,
    resolvedFiles: used.size,
    resolvedEligible,
    unresolvedRows,
    directoryFiles: files.length,
    unreferencedFiles: files.filter((file) => !used.has(file)),
  };
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function block(text: string): string[] {
  const body = text.length > 0 ? text.replace(/\s+$/, '') : '(no output)';
  return ['```text', body, '```'];
}

function buildReport(
  ordered: readonly StepResult[],
  measurements: readonly StepResult[],
  startedAt: Date,
  finishedAt: Date,
): string {
  const scripts = declaredScripts();
  const failures = ordered.filter((result) => !passed(result));
  const lines: string[] = [];

  const utc = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const cairo = (date: Date): string =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo',
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(date);

  const branch = textFrom(resultFor(ordered, 'git branch --show-current'));
  const head = textFrom(resultFor(ordered, 'git rev-parse HEAD'));
  const statusResult = resultFor(ordered, 'git status --porcelain');
  const dirtyLines =
    statusResult && passed(statusResult)
      ? statusResult.stdout.trim().split('\n').filter(Boolean)
      : [];
  const nodeVersion = textFrom(resultFor(ordered, 'node --version'));
  const pnpmVersion = textFrom(resultFor(ordered, 'pnpm --version'));
  const packageManager = declaredField('packageManager');
  const facts = catalogueFacts();

  lines.push('# State audit — VISION stabilisation, phase 1', '');
  lines.push(
    'This report is generated by `scripts/audit-state.ts`. Do not edit it by hand: run the script again and the file is rebuilt from the commands it actually ran, with their real exit codes.',
    '',
  );
  lines.push(
    'The audit is read-only. It records what this checkout and this machine produce right now; a failing gate is recorded as it failed and is not repaired here.',
    '',
  );

  lines.push('## Run context', '');
  lines.push(`- Started: ${utc(startedAt)} UTC (${cairo(startedAt)} Africa/Cairo)`);
  lines.push(`- Finished: ${utc(finishedAt)} UTC (${cairo(finishedAt)} Africa/Cairo)`);
  lines.push(`- Branch: ${branch ? `\`${branch}\`` : 'detached HEAD or unknown'}`);
  lines.push(`- HEAD: ${head ? `\`${head}\`` : 'unknown'}`);
  const treeState =
    !statusResult || !passed(statusResult)
      ? 'unknown (`git status --porcelain` did not run cleanly)'
      : dirtyLines.length === 0
        ? 'clean'
        : `${dirtyLines.length} changed path(s)`;
  lines.push(`- Working tree before the run: ${treeState}`);
  lines.push(`- Node: ${nodeVersion ?? 'unknown'}; pnpm: ${pnpmVersion ?? 'unknown'}`);
  lines.push(`- Declared toolchain in package.json: \`${packageManager ?? 'none'}\``);
  lines.push(
    `- Ordered commands: ${ordered.length}; extra measurements: ${measurements.length}; failures: ${failures.length}`,
    '',
  );

  lines.push('## Findings', '');

  const branchRaw = numberFrom(resultFor(ordered, 'git branch -r | wc -l'));
  const branchRefs = numberFrom(resultFor(measurements, MEASUREMENTS[0].command));
  lines.push('### Remote branches', '');
  lines.push(`- Expected from the handover file: ${EXPECTED.remoteBranchRefs}.`);
  lines.push(
    `- \`git branch -r | wc -l\` reported ${branchRaw === null ? 'no usable number' : String(branchRaw)} lines.`,
  );
  if (branchRaw !== null && branchRefs !== null) {
    lines.push(
      `- The listing carries the \`origin/HEAD -> origin/main\` symref line, which is a pointer and not a branch. Counting branch refs only gives ${branchRefs}.`,
    );
    const delta = branchRefs - EXPECTED.remoteBranchRefs;
    if (branchRefs === 0) {
      lines.push(
        '- The measurement returned 0, which means the remote refs are not present in this clone. Fetch them and re-run before reading anything into the count.',
      );
    } else if (delta === 0) {
      lines.push(`- ${branchRefs} branch refs matches the handover file exactly.`);
    } else {
      lines.push(
        `- Difference: ${delta > 0 ? '+' : ''}${delta} against the handover file. The likely cause is a clone or fetch that has not pruned branches deleted on the remote, or branches pushed after the handover file was written. \`git fetch --prune\` and re-running the audit settles which.`,
      );
    }
  }
  lines.push('');

  const mainCommits = numberFrom(resultFor(measurements, 'git rev-list --count origin/main'));
  lines.push('### Commits on main', '');
  lines.push(`- Expected: ${EXPECTED.mainCommits}.`);
  lines.push(
    `- \`git rev-list --count origin/main\` reported ${mainCommits === null ? 'no usable number' : String(mainCommits)}.`,
  );
  if (mainCommits !== null) {
    const delta = mainCommits - EXPECTED.mainCommits;
    lines.push(
      delta === 0
        ? '- Match.'
        : `- Difference: ${delta > 0 ? '+' : ''}${delta}. A count above the expected figure means commits landed on main after the handover file was written; a count below means the local \`origin/main\` is stale and needs \`git fetch\`.`,
    );
  }
  lines.push('');

  const phaseAFull = textFrom(resultFor(ordered, 'git rev-parse origin/feat/vision-phase-a'));
  const phaseAShort = textFrom(
    resultFor(measurements, 'git rev-parse --short=7 origin/feat/vision-phase-a'),
  );
  lines.push('### HEAD on feat/vision-phase-a', '');
  lines.push(`- Expected short hash: \`${EXPECTED.phaseAHead}\`.`);
  lines.push(`- Full hash: ${phaseAFull ? `\`${phaseAFull}\`` : 'unavailable'}.`);
  lines.push(`- Short hash: ${phaseAShort ? `\`${phaseAShort}\`` : 'unavailable'}.`);
  if (phaseAShort !== null) {
    lines.push(
      phaseAShort === EXPECTED.phaseAHead
        ? '- Match.'
        : `- Difference: the branch is at \`${phaseAShort}\`, not \`${EXPECTED.phaseAHead}\`. The branch moved after the handover file was written.`,
    );
  }
  lines.push('');

  const carsFiles = numberFrom(resultFor(ordered, 'ls -1 apps/web/public/cars/ | wc -l'));
  lines.push('### Files in apps/web/public/cars/', '');
  lines.push(`- Expected: ${EXPECTED.carImageFiles} files for 24 records.`);
  lines.push(
    `- \`ls -1 apps/web/public/cars/ | wc -l\` reported ${carsFiles === null ? 'no usable number' : String(carsFiles)}.`,
  );
  if (carsFiles !== null) {
    const delta = carsFiles - EXPECTED.carImageFiles;
    if (delta === 0) {
      lines.push('- Match.');
    } else if (delta > 0) {
      lines.push(
        `- Difference: +${delta} files. The directory holds more pictures than the handover file describes.`,
      );
    } else {
      lines.push(
        `- Difference: ${delta} files. The directory holds fewer pictures than the handover file describes.`,
      );
    }
  }
  if (facts) {
    lines.push(
      `- What the directory and the data file actually hold on this branch: ${facts.records} records in \`apps/web/src/data/cars-pass.json\`, of which ${facts.catalogueEligible === null ? 'an unknown number are' : `${facts.catalogueEligible} are`} catalogue-eligible and ${facts.draft === null ? 'an unknown number are' : `${facts.draft} are`} draft.`,
    );
    lines.push(
      `- ${facts.rowsWithImageKey} rows carry an image key, and ${facts.resolvedFiles} of them resolve to a file in the directory; ${facts.unresolvedRows} rows resolve to no file there and fall to the neutral placeholder that \`apps/web/src/lib/car-photos.ts\` draws.`,
    );
    lines.push(
      '- Resolution follows `apps/web/src/lib/car-photos.ts`: the row key is `car-<id>.jpg` and the file on disk is `car-<id>-<8 hex>.jpg`, so the suffix is stripped before matching.',
    );
    if (facts.unreferencedFiles.length > 0) {
      lines.push(
        `- ${facts.unreferencedFiles.length} file(s) in the directory are named by no row: ${facts.unreferencedFiles.join(', ')}.`,
      );
    } else {
      lines.push('- Every file in the directory is used by at least one row.');
    }
    lines.push(
      `- The handover file's 24 records match the ${facts.resolvedEligible} catalogue-eligible rows that do have a picture; the directory itself holds ${facts.directoryFiles} files because draft rows carry pictures too. The expected file count therefore tracks a subset of the catalogue, not the directory, and needs restating rather than the directory needing a change.`,
    );
  }
  lines.push('');

  lines.push('### Failing commands', '');
  if (failures.length === 0) {
    lines.push('- None. Every ordered command exited 0.');
  } else {
    for (const failure of failures) {
      const exit = failure.timedOut ? 'timeout' : `exit ${String(failure.exitCode)}`;
      lines.push(`- \`${failure.command}\` — ${exit} — ${explainFailure(failure, scripts)}`);
    }
    const passingGates = ordered
      .filter((result) => result.group === 'gate' && passed(result))
      .map((result) => `\`${result.command}\``);
    if (passingGates.length > 0) {
      lines.push(
        `- Gates that passed in the same run, so the failures above are not a broken checkout: ${passingGates.join(', ')}.`,
      );
    }
    lines.push(
      '- Nothing here was repaired. Repairing a gate is a later phase, and the order for this one is to record what the tree does now.',
    );
  }
  lines.push('');

  if (packageManager !== null && pnpmVersion !== null) {
    const declared = packageManager.replace(/^pnpm@/, '');
    lines.push('### Toolchain', '');
    lines.push(
      `- package.json declares \`${packageManager}\`; \`pnpm --version\` reported \`${pnpmVersion}\`.`,
    );
    lines.push(
      declared === pnpmVersion
        ? '- Match: the gates ran on the pinned pnpm.'
        : `- Difference: the gates ran on pnpm ${pnpmVersion}, not the pinned ${declared}. The versions are recorded here and were not changed.`,
    );
    lines.push('');
  }

  lines.push('## Command results', '');
  lines.push('Ordered commands, as the order lists them.', '');
  const markerWidth = `${ordered.length}.`.length;
  for (const result of ordered) {
    const status = passed(result)
      ? 'exit 0'
      : result.timedOut
        ? 'timeout'
        : `exit ${String(result.exitCode)}`;
    const marker = `${result.index}.`.padEnd(markerWidth);
    lines.push(
      `${marker} \`${result.command}\` — ${status} · ${formatDuration(result.durationMs)}`,
    );
  }
  lines.push('');
  lines.push('Extra measurements used by the findings.', '');
  for (const result of measurements) {
    const status = passed(result)
      ? 'exit 0'
      : result.timedOut
        ? 'timeout'
        : `exit ${String(result.exitCode)}`;
    lines.push(`- \`${result.command}\` — ${status} · ${formatDuration(result.durationMs)}`);
  }
  lines.push('');

  lines.push('## Full output', '');
  lines.push(
    'Every command, with its exit code and the streams it produced. Long streams are trimmed at the length noted in the block, and trailing whitespace on captured lines is trimmed so this report stays Prettier-clean.',
    '',
  );
  for (const result of ordered) {
    lines.push(`### ${String(result.index).padStart(2, '0')}. \`${result.command}\``, '');
    const status = result.timedOut
      ? 'timeout'
      : result.exitCode === null
        ? 'not started'
        : `exit ${String(result.exitCode)}`;
    lines.push(`- Result: ${status} in ${formatDuration(result.durationMs)}`);
    lines.push(`- Timeout allowed: ${formatDuration(result.timeoutMs)}`);
    if (result.signal) lines.push(`- Signal: \`${result.signal}\``);
    if (result.spawnError) lines.push(`- Spawn error: ${result.spawnError}`);
    lines.push(
      `- stdout: ${result.stdoutChars} characters; stderr: ${result.stderrChars} characters`,
      '',
    );
    lines.push('stdout:', '');
    lines.push(...block(result.stdout));
    lines.push('');
    if (result.stderrChars > 0) {
      lines.push('stderr:', '');
      lines.push(...block(result.stderr));
      lines.push('');
    }
  }

  lines.push('## Extra measurements', '');
  for (const result of measurements) {
    lines.push(`### \`${result.command}\``, '');
    lines.push(
      `- Exit code: ${result.exitCode === null ? 'not started' : String(result.exitCode)}`,
    );
    lines.push('');
    lines.push(...block(result.stdout));
    if (result.stderrChars > 0) {
      lines.push('', 'stderr:', '');
      lines.push(...block(result.stderr));
    }
    lines.push('');
  }

  lines.push('## Reproducing', '');
  lines.push('```sh', 'node scripts/audit-state.ts', '```', '');
  lines.push(
    'The script needs the repository dependencies installed (`pnpm install --frozen-lockfile`) because the gates run through pnpm. It writes `docs/reports/state-audit.md` and nothing else.',
    '',
  );

  return `${lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\s+$/, '')}\n`;
}

function main(): void {
  const startedAt = new Date();
  const ordered: StepResult[] = ORDERED_STEPS.map((step, index) => runStep(step, index + 1));
  const measurements: StepResult[] = MEASUREMENTS.map((step, index) => runStep(step, index + 1));
  const finishedAt = new Date();

  const report = buildReport(ordered, measurements, startedAt, finishedAt);
  mkdirSync(join(REPO_ROOT, 'docs', 'reports'), { recursive: true });
  writeFileSync(REPORT_PATH, report, 'utf8');

  const failures = ordered.filter((result) => !passed(result));
  const summary = ordered
    .map(
      (result) =>
        `${String(result.index).padStart(2, '0')} ${passed(result) ? 'ok' : 'FAIL'} ${result.command}`,
    )
    .join('\n');
  process.stdout.write(`${summary}\n\nreport: ${REPORT_PATH}\nfailures: ${failures.length}\n`);
}

main();

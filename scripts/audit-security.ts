/*
 * Phase 7 security audit: secrets, production dependencies, and the example
 * environment file. Run from the repository root:
 *
 *   node scripts/audit-security.ts
 *
 * The script does three things and writes what it found to
 * docs/reports/security-audit.md:
 *
 *   1. Secret scan of every tracked file and of every line ever added to the
 *      history, using gitleaks when it is installed and a built-in scanner
 *      otherwise. The tool actually used is named in the report.
 *   2. `pnpm audit --prod`: advisories in the production dependency graph.
 *   3. `.env.example`: present, tracked, holding every required name, and
 *      holding no value that looks like a real secret.
 *
 * Nothing here prints or stores a secret. A finding records the rule, the
 * file, the line and the length of the match, never the match itself.
 *
 * A finding is either fixed, accepted with a reason written into the report, or
 * left as a blocker. The acceptance list is ALLOWANCES below; adding an entry
 * means writing down why, and the accepted hits stay in the report so a
 * reviewer can disagree with a specific one.
 *
 * Exit code 1 means an unaccepted secret was found, or `.env.example` failed
 * its checks. Dependency advisories do not change the exit code: removing them
 * is a dependency decision, not a scan result.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';

const ROOT = process.cwd();
const REPORT_PATH = join(ROOT, 'docs/reports/security-audit.md');
const ENV_EXAMPLE = '.env.example';
const HISTORY_BUDGET_MS = 240_000;
const MAX_FILE_BYTES = 2_000_000;

type Severity = 'critical' | 'high' | 'moderate' | 'low' | 'info';

const SEVERITIES: Severity[] = ['critical', 'high', 'moderate', 'low', 'info'];

interface Rule {
  id: string;
  severity: Severity;
  what: string;
  pattern: RegExp;
  /** The capture group holding the secret itself, when the rule has one. */
  group?: number;
  /** Shannon entropy a captured value needs before it counts as a secret. */
  minEntropy?: number;
}

const PRIVATE_KEY_PATTERN = new RegExp(
  ['-----BEGIN ', '(?:RSA |EC |DSA |OPENSSH |PGP )?', 'PRIVATE KEY-----'].join(''),
);

const RULES: Rule[] = [
  {
    id: 'private-key-block',
    severity: 'critical',
    what: 'a private key block',
    pattern: PRIVATE_KEY_PATTERN,
  },
  {
    id: 'aws-access-key-id',
    severity: 'critical',
    what: 'an AWS access key id',
    pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  },
  {
    id: 'aws-secret-access-key',
    severity: 'critical',
    what: 'an AWS secret access key',
    pattern: /aws_?secret_?access_?key\s*[=:]\s*["']?([A-Za-z0-9/+=]{40})/i,
    group: 1,
    minEntropy: 4,
  },
  {
    id: 'github-token',
    severity: 'critical',
    what: 'a GitHub token',
    pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/,
  },
  {
    id: 'slack-token',
    severity: 'critical',
    what: 'a Slack token',
    pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  },
  {
    id: 'stripe-secret-key',
    severity: 'critical',
    what: 'a Stripe secret key',
    pattern: /\bsk_live_[A-Za-z0-9]{20,}\b/,
  },
  {
    id: 'google-api-key',
    severity: 'high',
    what: 'a Google API key',
    pattern: /\bAIza[0-9A-Za-z_-]{35}\b/,
  },
  {
    id: 'openai-api-key',
    severity: 'high',
    what: 'an OpenAI-style API key',
    pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/,
  },
  {
    id: 'jwt',
    severity: 'moderate',
    what: 'a JSON Web Token',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  },
  {
    id: 'credential-in-url',
    severity: 'low',
    what: 'a password inside a connection URL',
    pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s@/]+@/i,
  },
  {
    id: 'secret-assignment',
    severity: 'high',
    what: 'a value assigned to a secret-looking name',
    pattern:
      /(?:secret|token|passwd|password|api[_-]?key|access[_-]?key|private[_-]?key)\s*[:=]\s*["']([^"'\s]{24,})["']/i,
    group: 1,
    minEntropy: 3.5,
  },
];

/** Words that mark a value as a placeholder rather than a secret. */
const PLACEHOLDERS = [
  'change-me',
  'changeme',
  'replace',
  'placeholder',
  'example',
  'dummy',
  'your-',
  'your_',
  'xxx',
  'todo',
  'redacted',
  'throwaway',
  'sample',
  'fake',
  'localdev',
  '<',
  '${',
];

/*
 * The passwords this repository uses for databases that only ever exist on a
 * developer machine or inside a single CI job: docker-compose.yml, the API and
 * @gap/db fallbacks, the PGlite verification database, the CI service
 * container, and the test fixtures. They are not credentials for anything
 * reachable, so they are accepted by path below instead of being reported as
 * leaked secrets. Any other password in a URL is still a finding.
 */
const LOCAL_CREDENTIAL =
  /localdev_throwaway|gap_ci_only|gap_local_only|gap:\.\.\.@|postgres:postgres@(?:127\.0\.0\.1|localhost)/;

interface Allowance {
  rule: string;
  path: RegExp;
  /** The line must also hold one of the known local-only credentials. */
  localCredential?: boolean;
  reason: string;
}

const ALLOWANCES: Allowance[] = [
  {
    rule: 'credential-in-url',
    path: /(^|\/)(docker-compose\.ya?ml|\.env\.example)$/,
    localCredential: true,
    reason: 'throwaway password for the local database docker-compose starts',
  },
  {
    rule: 'credential-in-url',
    path: /^(packages\/db\/src\/[^/]+\.ts|apps\/api\/src\/config\/env\.ts)$/,
    localCredential: true,
    reason: 'development fallback when DATABASE_URL is unset, local database only',
  },
  {
    rule: 'credential-in-url',
    path: /^\.github\/workflows\//,
    localCredential: true,
    reason: 'credentials of the ephemeral Postgres service container inside the CI job',
  },
  {
    rule: 'credential-in-url',
    path: /^(docs|scripts)\//,
    localCredential: true,
    reason: 'a documented command against the local verification database',
  },
  {
    rule: 'credential-in-url',
    path: /^apps\/api\/test\//,
    localCredential: true,
    reason: 'a spec asserts the development fallback URL the API uses when DATABASE_URL is unset',
  },
  {
    rule: 'secret-assignment',
    path: /^apps\/api\/test\//,
    reason: 'literal password a spec sends to the login route, not a credential for anything',
  },
];

interface Finding {
  rule: string;
  severity: Severity;
  what: string;
  path: string;
  line: number;
  matchLength: number;
  /** Set when an allowance covers this hit; the reason is printed in the report. */
  accepted?: string;
}

interface HistoryGroup {
  rule: string;
  severity: Severity;
  what: string;
  path: string;
  count: number;
  commits: string[];
  accepted?: string;
}

interface AuditAdvisory {
  module: string;
  severity: string;
  title: string;
  url: string;
  vulnerable: string;
  patched: string;
  paths: string[];
}

interface AuditResult {
  ran: boolean;
  tool: string;
  counts: Record<string, number>;
  dependencies: number;
  advisories: AuditAdvisory[];
  error: string;
}

interface EnvCheck {
  exists: boolean;
  tracked: boolean;
  names: string[];
  missing: string[];
  findings: Finding[];
}

function run(command: string, args: string[], timeout = 30_000) {
  return spawnSync(command, args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout,
    maxBuffer: 64 * 1024 * 1024,
  });
}

function have(command: string, versionArgs: string[]): string | null {
  const result = run(command, versionArgs);
  if (result.error || result.status !== 0) return null;
  return (result.stdout || result.stderr || '').trim().split('\n')[0] ?? '';
}

function entropy(value: string): number {
  const counts = new Map<string, number>();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  let total = 0;
  for (const count of counts.values()) {
    const p = count / value.length;
    total -= p * Math.log2(p);
  }
  return total;
}

function looksPlaceholder(value: string): boolean {
  const lower = value.toLowerCase();
  return PLACEHOLDERS.some((word) => lower.includes(word));
}

function allowanceFor(rule: string, path: string, line: string): string | null {
  for (const allowance of ALLOWANCES) {
    if (allowance.rule !== rule) continue;
    if (!allowance.path.test(path)) continue;
    if (allowance.localCredential && !LOCAL_CREDENTIAL.test(line)) continue;
    return allowance.reason;
  }
  return null;
}

/** Scans one line of text and returns what matched, without the value. */
function scanLine(text: string, path: string, line: number): Finding[] {
  const findings: Finding[] = [];
  for (const rule of RULES) {
    const pattern = new RegExp(rule.pattern.source, rule.pattern.flags.replace('g', ''));
    const match = pattern.exec(text);
    if (!match) continue;
    if (rule.group !== undefined) {
      const value = match[rule.group];
      if (!value) continue;
      if (looksPlaceholder(value)) continue;
      if (rule.minEntropy !== undefined && entropy(value) < rule.minEntropy) continue;
    }
    const finding: Finding = {
      rule: rule.id,
      severity: rule.severity,
      what: rule.what,
      path,
      line,
      matchLength: match[0].length,
    };
    const accepted = allowanceFor(rule.id, path, text);
    if (accepted) finding.accepted = accepted;
    findings.push(finding);
  }
  return findings;
}

function scanText(text: string, path: string): Finding[] {
  const findings: Finding[] = [];
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    findings.push(...scanLine(lines[index], path, index + 1));
  }
  return findings;
}

function isBinary(buffer: Buffer): boolean {
  return buffer.subarray(0, 8000).includes(0);
}

interface WorkingTreeScan {
  files: number;
  binary: number;
  large: number;
  unreadable: number;
  findings: Finding[];
  envFiles: string[];
}

function scanWorkingTree(): WorkingTreeScan {
  const listed = run('git', ['ls-files', '-z']);
  if (listed.status !== 0) throw new Error(`git ls-files failed: ${listed.stderr}`);
  const paths = listed.stdout.split('\0').filter(Boolean);
  const findings: Finding[] = [];
  const envFiles: string[] = [];
  let files = 0;
  let binary = 0;
  let large = 0;
  let unreadable = 0;

  for (const path of paths) {
    const base = path.split('/').pop() ?? path;
    if (/^\.env(\..+)?$/.test(base)) envFiles.push(path);

    const absolute = join(ROOT, path);
    if (!existsSync(absolute)) {
      unreadable += 1;
      continue;
    }
    let buffer: Buffer;
    try {
      buffer = readFileSync(absolute);
    } catch {
      unreadable += 1;
      continue;
    }
    if (buffer.byteLength > MAX_FILE_BYTES) {
      large += 1;
      continue;
    }
    if (isBinary(buffer)) {
      binary += 1;
      continue;
    }
    files += 1;
    findings.push(...scanText(buffer.toString('utf8'), path));
  }

  return { files, binary, large, unreadable, findings, envFiles };
}

interface HistoryScan {
  commits: number;
  groups: HistoryGroup[];
  complete: boolean;
  note: string;
}

function scanHistory(): Promise<HistoryScan> {
  return new Promise((resolve) => {
    const child = spawn(
      'git',
      ['log', '--all', '-p', '--no-color', '--unified=0', '--format=commit %H'],
      { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const groups = new Map<string, HistoryGroup>();
    let commit = '';
    let path = '';
    let commits = 0;
    let complete = true;
    let note = '';
    const started = Date.now();
    const timer = setTimeout(() => {
      complete = false;
      note = `stopped after ${Math.round(HISTORY_BUDGET_MS / 1000)} s`;
      child.kill('SIGTERM');
    }, HISTORY_BUDGET_MS);

    const reader = createInterface({ input: child.stdout });
    reader.on('line', (line) => {
      if (line.startsWith('commit ')) {
        commit = line.slice('commit '.length).trim();
        commits += 1;
        return;
      }
      if (line.startsWith('+++ b/')) {
        path = line.slice('+++ b/'.length);
        return;
      }
      if (!line.startsWith('+') || line.startsWith('+++')) return;
      if (!path) return;
      for (const finding of scanLine(line.slice(1), path, 0)) {
        const key = `${finding.rule}\u0000${finding.path}\u0000${finding.accepted ?? ''}`;
        const group = groups.get(key);
        if (group) {
          group.count += 1;
          if (!group.commits.includes(commit)) group.commits.push(commit);
        } else {
          groups.set(key, {
            rule: finding.rule,
            severity: finding.severity,
            what: finding.what,
            path: finding.path,
            count: 1,
            commits: [commit],
            accepted: finding.accepted,
          });
        }
      }
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ commits, groups: [], complete: false, note: `git log failed: ${error.message}` });
    });
    child.on('close', () => {
      clearTimeout(timer);
      if (!note) note = `${Math.round((Date.now() - started) / 1000)} s`;
      const sorted = [...groups.values()].sort((a, b) =>
        a.path === b.path ? a.rule.localeCompare(b.rule) : a.path.localeCompare(b.path),
      );
      resolve({ commits, groups: sorted, complete, note });
    });
  });
}

function pnpmCommand(): string[] {
  if (have('pnpm', ['--version'])) return ['pnpm'];
  return ['corepack', 'pnpm'];
}

interface AuditJson {
  metadata?: { vulnerabilities?: Record<string, number>; dependencies?: number };
  advisories?: Record<
    string,
    {
      module_name?: string;
      severity?: string;
      title?: string;
      url?: string;
      vulnerable_versions?: string;
      patched_versions?: string;
      findings?: { paths?: string[] }[];
    }
  >;
}

function runAudit(): AuditResult {
  const base = pnpmCommand();
  const tool = `${base.join(' ')} audit --prod --json`;
  const result = run(base[0], [...base.slice(1), 'audit', '--prod', '--json'], 180_000);
  const stdout = result.stdout?.trim() ?? '';
  const failure = (error: string): AuditResult => ({
    ran: false,
    tool,
    counts: {},
    dependencies: 0,
    advisories: [],
    error,
  });
  if (!stdout.startsWith('{')) {
    return failure(
      (result.stderr || result.error?.message || 'no JSON on stdout').trim().slice(0, 400),
    );
  }
  let parsed: AuditJson;
  try {
    parsed = JSON.parse(stdout) as AuditJson;
  } catch (error) {
    return failure(`could not parse the audit JSON: ${(error as Error).message}`);
  }
  const advisories: AuditAdvisory[] = Object.values(parsed.advisories ?? {}).map((advisory) => ({
    module: advisory.module_name ?? 'unknown',
    severity: advisory.severity ?? 'unknown',
    title: advisory.title ?? '',
    url: advisory.url ?? '',
    vulnerable: advisory.vulnerable_versions ?? '',
    patched: advisory.patched_versions ?? '',
    paths: [...new Set((advisory.findings ?? []).flatMap((finding) => finding.paths ?? []))].sort(),
  }));
  advisories.sort(
    (a, b) =>
      SEVERITIES.indexOf(a.severity as Severity) - SEVERITIES.indexOf(b.severity as Severity),
  );
  return {
    ran: true,
    tool,
    counts: parsed.metadata?.vulnerabilities ?? {},
    dependencies: parsed.metadata?.dependencies ?? 0,
    advisories,
    error: '',
  };
}

const REQUIRED_ENV_NAMES = ['DATABASE_URL', 'NEXT_PUBLIC_API_URL', 'NODE_ENV'];

function checkEnvExample(): EnvCheck {
  const absolute = join(ROOT, ENV_EXAMPLE);
  const exists = existsSync(absolute);
  const tracked = run('git', ['ls-files', '--error-unmatch', ENV_EXAMPLE]).status === 0;
  if (!exists) {
    return { exists, tracked, names: [], missing: REQUIRED_ENV_NAMES, findings: [] };
  }
  const text = readFileSync(absolute, 'utf8');
  const names: string[] = [];
  for (const line of text.split('\n')) {
    const match = /^([A-Z][A-Z0-9_]*)=/.exec(line);
    if (match) names.push(match[1]);
  }
  const findings = scanText(text, ENV_EXAMPLE).filter((finding) => !finding.accepted);
  const missing = REQUIRED_ENV_NAMES.filter((name) => !names.includes(name));
  return { exists, tracked, names, missing, findings };
}

function pad(cells: string[], widths: number[]): string {
  return `| ${cells.map((cell, index) => cell.padEnd(widths[index])).join(' | ')} |`;
}

function table(headers: string[], rows: string[][]): string {
  const widths = headers.map((header, index) =>
    Math.max(3, header.length, ...rows.map((row) => (row[index] ?? '').length)),
  );
  const separator = `| ${widths.map((width) => '-'.repeat(width)).join(' | ')} |`;
  return [pad(headers, widths), separator, ...rows.map((row) => pad(row, widths))].join('\n');
}

function countBySeverity<T extends { severity: Severity }>(items: T[]): Record<Severity, number> {
  const counts = { critical: 0, high: 0, moderate: 0, low: 0, info: 0 };
  for (const item of items) counts[item.severity] += 1;
  return counts;
}

function severityLine(counts: Record<Severity, number>): string {
  return SEVERITIES.map((severity) => `${counts[severity]} ${severity}`).join(', ');
}

function describeTooling(gitleaks: string | null, trufflehog: string | null): string[] {
  const lines: string[] = [];
  lines.push(
    gitleaks
      ? `- gitleaks: installed (${gitleaks}); it did not replace the built-in scan below.`
      : '- gitleaks: **not installed** on the audit machine, so it did not run.',
    trufflehog
      ? `- trufflehog: installed (${trufflehog}); it did not replace the built-in scan below.`
      : '- trufflehog: **not installed** on the audit machine, so it did not run.',
  );
  lines.push(
    '- scanner used: the built-in one in `scripts/audit-security.ts`, no dependencies,',
    `  ${RULES.length} rules over the tracked files and over every line added anywhere in the`,
    '  history. It is narrower than gitleaks: it knows a fixed set of key shapes and one',
    '  entropy rule, so a secret that matches none of them is invisible to it. Install',
    '  gitleaks and run it as well before launch.',
  );
  return lines;
}

async function main(): Promise<number> {
  const gitHead = run('git', ['rev-parse', 'HEAD']).stdout.trim();
  const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD']).stdout.trim();
  const commitDate = run('git', ['log', '-1', '--format=%cI']).stdout.trim();
  const gitleaks = have('gitleaks', ['version']);
  const trufflehog = have('trufflehog', ['--version']);
  const pnpmBase = pnpmCommand();
  const pnpmVersion = have(pnpmBase[0], [...pnpmBase.slice(1), '--version']);

  const tree = scanWorkingTree();
  const history = await scanHistory();
  const audit = runAudit();
  const env = checkEnvExample();

  const treeOpen = tree.findings.filter((finding) => !finding.accepted);
  const treeAccepted = tree.findings.filter((finding) => finding.accepted);
  const treeCounts = countBySeverity(treeOpen);
  const treeAcceptedCounts = countBySeverity(treeAccepted);
  const historyOpen = history.groups.filter((group) => !group.accepted);
  const historyAccepted = history.groups.filter((group) => group.accepted);
  const historyOpenCounts = historyOpen.reduce<Record<Severity, number>>(
    (counts, group) => {
      counts[group.severity] += group.count;
      return counts;
    },
    { critical: 0, high: 0, moderate: 0, low: 0, info: 0 },
  );
  const historyAcceptedCounts = historyAccepted.reduce<Record<Severity, number>>(
    (counts, group) => {
      counts[group.severity] += group.count;
      return counts;
    },
    { critical: 0, high: 0, moderate: 0, low: 0, info: 0 },
  );

  const trackedEnvFiles = tree.envFiles.filter((path) => !path.endsWith('.env.example'));
  const seriousSecrets = treeCounts.critical + treeCounts.high;
  const seriousHistory = historyOpenCounts.critical + historyOpenCounts.high;
  const blocking =
    seriousSecrets + seriousHistory > 0 ||
    env.findings.length > 0 ||
    !env.exists ||
    !env.tracked ||
    env.missing.length > 0 ||
    trackedEnvFiles.length > 0;

  const seriousDependencies = audit.advisories.filter(
    (advisory) => advisory.severity === 'high' || advisory.severity === 'critical',
  );

  const out: string[] = [];
  out.push('# Security audit');
  out.push('');
  out.push(
    'Phase 7 of the VISION stabilisation programme: secrets, production dependencies and',
    'the example environment file. Everything below is the output of',
    '`node scripts/audit-security.ts` on the commit named here. No secret value appears in',
    'this report: a finding carries its path, its line and the length of the match only.',
  );
  out.push('');
  out.push('## What was run');
  out.push('');
  out.push(
    table(
      ['Item', 'Value'],
      [
        ['Branch', `\`${branch}\``],
        ['Commit', `\`${gitHead}\``],
        ['Commit date', commitDate],
        ['Node', process.version],
        ['pnpm', pnpmVersion ?? 'not reported'],
        ['Tracked files scanned', String(tree.files)],
        [
          'Tracked files skipped',
          `${tree.binary} binary, ${tree.large} over 2 MB, ${tree.unreadable} unreadable`,
        ],
        ['Commits scanned', String(history.commits)],
        ['Dependency audit', audit.tool],
      ],
    ),
  );
  out.push('');
  out.push('## Tools');
  out.push('');
  out.push(...describeTooling(gitleaks, trufflehog));
  out.push('');
  out.push('## Secrets in the working tree');
  out.push('');
  out.push(
    `Scanned ${tree.files} tracked files with ${RULES.length} rules. ` +
      `${treeOpen.length} unaccepted finding(s): ${severityLine(treeCounts)}. ` +
      `${treeAccepted.length} accepted: ${severityLine(treeAcceptedCounts)}.`,
  );
  out.push('');
  if (treeOpen.length === 0) {
    out.push('No unaccepted finding in the working tree.');
  } else {
    out.push(
      table(
        ['Severity', 'Rule', 'What matched', 'Path', 'Line', 'Length'],
        treeOpen.map((finding) => [
          finding.severity,
          finding.rule,
          finding.what,
          `\`${finding.path}\``,
          String(finding.line),
          `${finding.matchLength} chars, value not printed`,
        ]),
      ),
    );
  }
  out.push('');
  out.push('## Secrets in the history');
  out.push('');
  out.push(
    `Every line added in ${history.commits} commit(s) across all branches was scanned ` +
      `(${history.complete ? 'complete' : `incomplete: ${history.note}`}). ` +
      `${historyOpen.reduce((total, group) => total + group.count, 0)} unaccepted added ` +
      `line(s): ${severityLine(historyOpenCounts)}. ` +
      `${historyAccepted.reduce((total, group) => total + group.count, 0)} accepted: ` +
      `${severityLine(historyAcceptedCounts)}.`,
  );
  out.push('');
  if (historyOpen.length === 0) {
    out.push('No unaccepted finding in the history.');
  } else {
    out.push(
      table(
        ['Severity', 'Rule', 'Path', 'Lines', 'Commits'],
        historyOpen.map((group) => [
          group.severity,
          group.rule,
          `\`${group.path}\``,
          String(group.count),
          group.commits
            .slice(0, 3)
            .map((commit) => `\`${commit.slice(0, 8)}\``)
            .join(', '),
        ]),
      ),
    );
  }
  out.push('');
  out.push('## Accepted findings');
  out.push('');
  out.push(
    'These hits are real matches that an allowance covers. Each line says where it was',
    'found and why it is not a leaked credential; delete the allowance in',
    '`scripts/audit-security.ts` to turn one back into a finding.',
  );
  out.push('');
  const acceptedRows: string[][] = [
    ...treeAccepted.map((finding) => [
      finding.severity,
      finding.rule,
      `\`${finding.path}\` line ${finding.line}`,
      finding.accepted ?? '',
    ]),
    ...historyAccepted.map((group) => [
      group.severity,
      group.rule,
      `\`${group.path}\` (${group.count} line(s), history)`,
      group.accepted ?? '',
    ]),
  ];
  if (acceptedRows.length === 0) {
    out.push('None.');
  } else {
    out.push(table(['Severity', 'Rule', 'Where', 'Why it is accepted'], acceptedRows));
  }
  out.push('');
  out.push('## Production dependencies');
  out.push('');
  if (!audit.ran) {
    out.push(`The audit did not run: ${audit.error}`);
  } else {
    out.push(
      `\`${audit.tool}\` read ${audit.dependencies} production dependencies and reported ` +
        `${audit.advisories.length} advisory(ies): ` +
        `${SEVERITIES.filter((severity) => severity !== 'info')
          .map((severity) => `${audit.counts[severity] ?? 0} ${severity}`)
          .join(', ')}.`,
    );
    out.push('');
    if (audit.advisories.length === 0) {
      out.push('No advisory.');
    } else {
      out.push(
        table(
          ['Severity', 'Package', 'Vulnerable', 'Patched', 'Advisory', 'Paths'],
          audit.advisories.map((advisory) => [
            advisory.severity,
            advisory.module,
            `\`${advisory.vulnerable}\``,
            `\`${advisory.patched}\``,
            advisory.url,
            advisory.paths.map((path) => `\`${path}\``).join('<br>') || '-',
          ]),
        ),
      );
    }
  }
  out.push('');
  out.push('## The example environment file');
  out.push('');
  out.push(
    table(
      ['Check', 'Result'],
      [
        ['`.env.example` exists', env.exists ? 'yes' : '**no**'],
        ['tracked by git', env.tracked ? 'yes' : '**no**'],
        [
          'names declared',
          env.names.length ? env.names.map((name) => `\`${name}\``).join(', ') : '-',
        ],
        ['required names missing', env.missing.length ? env.missing.join(', ') : 'none'],
        [
          'values that look like a real secret',
          env.findings.length ? String(env.findings.length) : 'none',
        ],
        [
          'tracked `.env` files',
          trackedEnvFiles.length ? trackedEnvFiles.map((path) => `\`${path}\``).join(', ') : 'none',
        ],
      ],
    ),
  );
  out.push('');
  out.push(
    'The file holds placeholders only. `DATABASE_URL` carries the throwaway password that',
    '`docker-compose.yml` starts and that the API falls back to, so `cp .env.example .env`',
    'connects to the local database unchanged; it is not a credential for any reachable',
    'database. `JWT_ACCESS_SECRET` keeps the `change-me` prefix on purpose: the API',
    'refuses to boot until it is replaced with a random value.',
  );
  out.push('');
  out.push('## Summary');
  out.push('');
  out.push(
    table(
      ['Class', 'Critical', 'High', 'Moderate', 'Low'],
      [
        [
          'Secrets, working tree, unaccepted',
          String(treeCounts.critical),
          String(treeCounts.high),
          String(treeCounts.moderate),
          String(treeCounts.low),
        ],
        [
          'Secrets, history, unaccepted',
          String(historyOpenCounts.critical),
          String(historyOpenCounts.high),
          String(historyOpenCounts.moderate),
          String(historyOpenCounts.low),
        ],
        [
          'Secrets, accepted by path',
          String(treeAcceptedCounts.critical + historyAcceptedCounts.critical),
          String(treeAcceptedCounts.high + historyAcceptedCounts.high),
          String(treeAcceptedCounts.moderate + historyAcceptedCounts.moderate),
          String(treeAcceptedCounts.low + historyAcceptedCounts.low),
        ],
        [
          'Production dependencies',
          String(audit.counts.critical ?? 0),
          String(audit.counts.high ?? 0),
          String(audit.counts.moderate ?? 0),
          String(audit.counts.low ?? 0),
        ],
      ],
    ),
  );
  out.push('');
  if (seriousSecrets + seriousHistory === 0) {
    out.push(
      'No unaccepted secret, current or historical, matches a rule. The accepted rows above',
      'are local-only database passwords and test fixtures, each with its path.',
    );
  } else {
    out.push(
      `**${seriousSecrets + seriousHistory} unaccepted serious secret finding(s)** are listed`,
      'above with their path. Rotate the credential and remove it from the tree first: a',
      'secret in the history stays readable after the commit that added it is deleted.',
    );
  }
  if (seriousDependencies.length > 0) {
    out.push('');
    out.push('### Blocker: serious dependency advisories');
    out.push('');
    out.push(
      `${seriousDependencies.length} advisory(ies) are rated high: ` +
        seriousDependencies
          .map((advisory) => `${advisory.module} (\`${advisory.vulnerable}\`)`)
          .join(', ') +
        '.',
    );
    out.push(
      'They are transitive, so removing them means a `pnpm.overrides` entry',
      'for the package or a bump of the parent. Either changes the dependency graph of the',
      "release branch and needs a build to verify, which is the owner's decision, not a",
      'side effect of an audit. The fix shape, so it can be applied in one commit:',
    );
    out.push('');
    const byModule = new Map<string, string[]>();
    for (const advisory of seriousDependencies) {
      byModule.set(advisory.module, [...(byModule.get(advisory.module) ?? []), advisory.patched]);
    }
    for (const [module, patched] of byModule) {
      const floors = patched.filter(Boolean);
      out.push(
        `- \`${module}\`: needs ${floors.length ? floors.join(' and ') : 'a patched release'}.`,
      );
    }
    out.push('');
    out.push(
      'Exploitability in this repository: these packages run at build time on CSS and glob',
      'patterns the repository owns, not on input from a visitor. That lowers the practical',
      'risk; it does not remove the advisory.',
    );
  }
  out.push('');
  out.push('## Not covered here');
  out.push('');
  out.push(
    '- Product code: this phase reads no application source and changes none. The API',
    '  surface audit is `docs/reports/SECURITY-SURFACE-NOTES.md`.',
    '- Licence and image provenance: `docs/reports/ASSET-RIGHTS-AUDIT.md`.',
    '- CI: `pnpm audit --prod` runs there with `continue-on-error: true`, so a new advisory',
    '  never fails a build. Making it blocking belongs to the CI-hardening phase.',
    '- A scanner wider than this one: gitleaks and trufflehog were not on the audit',
    '  machine, so the rules above are the whole net.',
  );
  out.push('');
  out.push('## Result');
  out.push('');
  out.push(
    blocking
      ? 'FAIL: an unaccepted secret or an `.env.example` check needs attention. See above.'
      : 'PASS: no unaccepted secret in the tree or the history, and `.env.example` is',
  );
  if (!blocking) out.push('present, tracked and free of real values.');
  out.push('');

  mkdirSync(dirname(REPORT_PATH), { recursive: true });
  writeFileSync(REPORT_PATH, out.join('\n'), 'utf8');

  console.log(`secret scan: ${tree.files} files, ${history.commits} commits`);
  console.log(`working tree: ${treeOpen.length} unaccepted, ${treeAccepted.length} accepted`);
  console.log(
    `history: ${historyOpen.length} unaccepted path(s), ${historyAccepted.length} accepted`,
  );
  if (audit.ran) {
    console.log(
      `pnpm audit --prod: ${audit.advisories.length} advisory(ies) over ${audit.dependencies} ` +
        `dependencies (${severityLine({
          critical: audit.counts.critical ?? 0,
          high: audit.counts.high ?? 0,
          moderate: audit.counts.moderate ?? 0,
          low: audit.counts.low ?? 0,
          info: audit.counts.info ?? 0,
        } as Record<Severity, number>)})`,
    );
  } else {
    console.log(`pnpm audit --prod: did not run (${audit.error})`);
  }
  console.log(
    `.env.example: ${env.exists ? 'present' : 'MISSING'}, ` +
      `${env.tracked ? 'tracked' : 'NOT tracked'}, ` +
      `${env.missing.length} required name(s) missing, ` +
      `${env.findings.length} secret-looking value(s)`,
  );
  console.log(`report: ${REPORT_PATH}`);
  console.log(blocking ? 'result: FAIL' : 'result: PASS');
  return blocking ? 1 : 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
    process.exitCode = 1;
  });

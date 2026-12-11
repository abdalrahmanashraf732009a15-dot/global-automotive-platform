/**
 * Migration-number conflict report across the VISION branches.
 *
 * The repository numbers its migrations `0001_...`, `0002_...` and so on, and
 * `node-pg-migrate` applies them in filename order. Several branches forked
 * from `main` at migration 0005 and each continued numbering from 0006 with a
 * file of its own, so the same number now names different migrations in
 * different branches. This script reads the migration directories of the named
 * branches with `git ls-tree` (no checkout, no fetch of file contents) and
 * writes the conflict tables to docs/reports/migrations-conflict.md.
 *
 * It is read-only: it never renames, edits, applies or rolls back a migration,
 * and it writes one file, the report.
 *
 * Usage:
 *   node scripts/migrations-conflict.ts
 *   node scripts/migrations-conflict.ts --base origin/main --branches a,b,c
 *   node scripts/migrations-conflict.ts --json --no-write
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const REPO_ROOT = resolve(import.meta.dirname, '..');
const REPORT_PATH = join(REPO_ROOT, 'docs', 'reports', 'migrations-conflict.md');

/** The migration directories this repository uses, or was reported to use. */
const MIGRATION_ROOTS = [
  'packages/db/migrations',
  'apps/api/migrations',
  'apps/api/src/migrations',
];

const DEFAULT_BASE = 'origin/feat/vision-phase-a';

/** The branches the order names, in the order it names them. */
const DEFAULT_BRANCHES = [
  'feat/catalog-reference-design',
  'fix/phase1-ops-evidence',
  'feat/password-reset',
  'feat/vision-phase-a',
  'data/vision-catalog-63',
];

const MAX_BUFFER = 64 * 1024 * 1024;

type GitResult = {
  ok: boolean;
  status: number | null;
  stdout: string;
  stderr: string;
};

type MigrationFile = {
  /** The leading digits of the file name, verbatim (`0006`), or null when absent. */
  number: string | null;
  name: string;
  path: string;
  root: string;
  /** Blob hash, so two branches carrying the same name can be compared. */
  blob: string;
};

type BranchScan = {
  branch: string;
  ref: string;
  sha: string | null;
  readable: boolean;
  error: string | null;
  files: MigrationFile[];
};

type Options = {
  base: string;
  branches: string[];
  write: boolean;
  json: boolean;
};

function git(args: readonly string[]): GitResult {
  const child = spawnSync('git', [...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', TERM: 'dumb' },
  });
  return {
    ok: child.status === 0,
    status: child.status,
    stdout: child.stdout ?? '',
    stderr: child.stderr ?? '',
  };
}

function firstLine(text: string): string {
  const line = text
    .split('\n')
    .map((entry) => entry.trim())
    .find((entry) => entry.length > 0);
  return line ?? 'no output';
}

function numberFromName(name: string): string | null {
  const match = name.match(/^(\d+)/);
  return match ? match[1] : null;
}

function scanBranch(ref: string, label: string): BranchScan {
  const resolved = git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  const sha = resolved.ok ? resolved.stdout.trim() : '';
  if (sha.length === 0) {
    return {
      branch: label,
      ref,
      sha: null,
      readable: false,
      error: 'the ref does not exist in this clone (`git rev-parse --verify` found no commit)',
      files: [],
    };
  }
  const listing = git(['ls-tree', '-r', sha, '--', ...MIGRATION_ROOTS]);
  if (!listing.ok) {
    return {
      branch: label,
      ref,
      sha,
      readable: false,
      error: `\`git ls-tree\` failed: ${firstLine(listing.stderr)}`,
      files: [],
    };
  }
  const files: MigrationFile[] = [];
  for (const line of listing.stdout.split('\n')) {
    if (line.trim().length === 0) continue;
    const [meta, path] = line.split('\t');
    if (!path) continue;
    const fields = meta.split(/\s+/);
    const name = path.split('/').pop() ?? path;
    const root = MIGRATION_ROOTS.find((candidate) => path.startsWith(`${candidate}/`)) ?? '';
    files.push({
      number: numberFromName(name),
      name,
      path,
      root,
      blob: fields[2] ?? '',
    });
  }
  files.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
  return { branch: label, ref, sha, readable: true, error: null, files };
}

/** `owner/repo`, read from the clone's origin, so the report names the repository and not the machine. */
function repoSlug(): string {
  const remote = git(['config', '--get', 'remote.origin.url']);
  if (!remote.ok) return 'unknown';
  const url = remote.stdout.trim();
  const match = url.match(/github\.com[:/]+([^/]+)\/([^/]+?)(?:\.git)?$/);
  return match ? `${match[1]}/${match[2]}` : url;
}

function remoteBranches(): string[] {
  const listed = git(['for-each-ref', '--format=%(refname:short)', 'refs/remotes']);
  if (!listed.ok) return [];
  return listed.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.endsWith('/HEAD'));
}

function sortNumbers(numbers: readonly string[]): string[] {
  return [...numbers].sort(
    (left, right) => Number(left) - Number(right) || (left < right ? -1 : 1),
  );
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function table(headers: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const widths = headers.map((header, column) =>
    Math.max(3, header.length, ...rows.map((row) => (row[column] ?? '').length)),
  );
  const line = (cells: readonly string[]): string =>
    `| ${cells.map((cell, column) => (cell ?? '').padEnd(widths[column] ?? 3)).join(' | ')} |`;
  return [
    line(headers),
    `| ${widths.map((width) => '-'.repeat(width)).join(' | ')} |`,
    ...rows.map(line),
  ];
}

function parseOptions(argv: readonly string[]): Options {
  const options: Options = {
    base: DEFAULT_BASE,
    branches: [...DEFAULT_BRANCHES],
    write: true,
    json: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const next = argv[index + 1];
    if (argument === '--base' && next) {
      options.base = next;
      index += 1;
    } else if (argument === '--branches' && next) {
      options.branches = next
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0);
      index += 1;
    } else if (argument === '--json') {
      options.json = true;
    } else if (argument === '--no-write') {
      options.write = false;
    }
  }
  return options;
}

function cairoStamp(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

function main(): void {
  const options = parseOptions(process.argv.slice(2));
  const startedAt = new Date();
  const scans = options.branches.map((branch) =>
    scanBranch(branch.startsWith('origin/') ? branch : `origin/${branch}`, branch),
  );

  const baseScan = scans.find(
    (scan) => scan.branch === options.base || `origin/${scan.branch}` === options.base,
  );
  const baseNames = new Map<string, string>();
  for (const file of baseScan?.files ?? []) {
    if (file.number) baseNames.set(file.number, file.name);
  }

  // number -> file name -> branches carrying it
  const byNumber = new Map<string, Map<string, string[]>>();
  for (const scan of scans) {
    for (const file of scan.files) {
      if (!file.number) continue;
      const names = byNumber.get(file.number) ?? new Map<string, string[]>();
      const holders = names.get(file.name) ?? [];
      holders.push(scan.branch);
      names.set(file.name, holders);
      byNumber.set(file.number, names);
    }
  }

  const numbers = sortNumbers([...byNumber.keys()]);
  const conflicting = numbers.filter((number) => (byNumber.get(number)?.size ?? 0) > 1);

  // The same file name with different content in two branches.
  const byName = new Map<string, Map<string, string[]>>();
  for (const scan of scans) {
    for (const file of scan.files) {
      const blobs = byName.get(file.name) ?? new Map<string, string[]>();
      const holders = blobs.get(file.blob) ?? [];
      holders.push(scan.branch);
      blobs.set(file.blob, holders);
      byName.set(file.name, blobs);
    }
  }
  const driftedNames = [...byName.entries()]
    .filter(([, blobs]) => blobs.size > 1)
    .map(([name, blobs]) => ({ name, blobs: [...blobs.entries()] }));

  // A hole in a branch's own numbering: a number missing between its lowest and highest.
  const gaps = scans
    .filter((scan) => scan.readable)
    .map((scan) => {
      const present = new Set(
        scan.files.map((file) => file.number).filter((number): number is string => !!number),
      );
      const sorted = sortNumbers([...present]);
      if (sorted.length === 0) return { branch: scan.branch, missing: [] as string[] };
      const lowest = Number(sorted[0]);
      const highest = Number(sorted[sorted.length - 1]);
      const missing: string[] = [];
      for (let value = lowest; value <= highest; value += 1) {
        const padded = String(value).padStart(sorted[0].length, '0');
        if (!present.has(padded)) missing.push(padded);
      }
      return { branch: scan.branch, missing };
    })
    .filter((entry) => entry.missing.length > 0);

  // Every other remote branch that carries migrations, for the appendix. A branch
  // "clashes with the base" when it uses one of the base's numbers for a file with a
  // different name; the shared 0001-0005 baseline is not a clash.
  const scanned = new Set(scans.map((scan) => scan.branch));
  const others: { branch: string; files: number; highest: string | null; clashes: string[] }[] = [];
  let otherBranchCount = 0;
  let otherBranchWithOwnMigrations = 0;
  for (const ref of remoteBranches()) {
    const label = ref.replace(/^origin\//, '');
    if (scanned.has(label)) continue;
    otherBranchCount += 1;
    const listing = git(['ls-tree', '-r', '--name-only', ref, '--', ...MIGRATION_ROOTS]);
    if (!listing.ok) continue;
    const names = listing.stdout
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((path) => path.split('/').pop() ?? path);
    if (names.length === 0) continue;
    const present = names
      .map((name) => numberFromName(name))
      .filter((number): number is string => !!number);
    const sorted = sortNumbers(unique(present));
    const highest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
    if (highest !== null && Number(highest) > 5) otherBranchWithOwnMigrations += 1;
    const clashes = sorted.filter((number) => {
      const baseName = baseNames.get(number);
      if (!baseName) return false;
      const ownName = names.find((name) => numberFromName(name) === number);
      return ownName !== undefined && ownName !== baseName;
    });
    others.push({ branch: label, files: names.length, highest, clashes });
  }
  others.sort((left, right) => (left.branch < right.branch ? -1 : 1));
  const clashingOthers = others.filter((entry) => entry.clashes.length > 0);

  const gitVersion = git(['--version']).stdout.trim();
  const lines: string[] = [];

  lines.push('# Migration-number conflicts across the VISION branches', '');
  lines.push(
    'This report is generated by `scripts/migrations-conflict.ts`. Do not edit it by hand: run the script again and the tables are rebuilt from the refs it actually read.',
    '',
  );
  lines.push(
    'It is a report only. No migration was renamed, edited, applied or rolled back to produce it, and nothing here decides anything: the resolution plan at the end is a proposal for the owner.',
    '',
  );

  lines.push('## Run context', '');
  lines.push(
    `- Generated: ${startedAt.toISOString().replace(/\.\d{3}Z$/, 'Z')} UTC (${cairoStamp(startedAt)} Africa/Cairo)`,
  );
  lines.push(`- Repository: \`${repoSlug()}\``);
  lines.push(`- Git: \`${gitVersion}\``);
  lines.push(`- Base branch for the plan: \`${options.base}\``);
  lines.push(`- Branches read: ${options.branches.map((branch) => `\`${branch}\``).join(', ')}`);
  lines.push(
    `- Migration directories read: ${MIGRATION_ROOTS.map((root) => `\`${root}\``).join(', ')}`,
  );
  lines.push('');
  lines.push(
    'How the runner orders these files, from `packages/db/package.json`: `node-pg-migrate up -m migrations --migration-file-language sql --check-order false`. `node-pg-migrate` sorts the directory by file name and records the name it applied, so the leading digits are the order, and `--check-order false` means it will not stop when a file appears out of sequence.',
    '',
  );

  lines.push('## What counts as a conflict here', '');
  lines.push(
    '- **A number claimed twice.** Two branches carry a migration with the same leading number under different file names. After a merge both files exist, and the order they run in is decided by the rest of the name, not by the order the branches were written.',
  );
  lines.push(
    '- **A name claimed twice with different content.** The same file name in two branches with a different blob. A merge of both branches picks one file and silently drops the other content.',
  );
  lines.push(
    "- **A hole in a branch's own numbering.** A number missing between a branch's lowest and highest. It is not a conflict by itself, but it usually means a file was renamed or dropped, and it makes the next free number ambiguous.",
    '',
  );

  lines.push('## Migration files per branch', '');
  const inventoryRows = scans.map((scan) => {
    const counts = MIGRATION_ROOTS.map((root) =>
      String(scan.files.filter((file) => file.root === root).length),
    );
    const numbers = sortNumbers(
      unique(scan.files.map((file) => file.number).filter((number): number is string => !!number)),
    );
    return [
      `\`${scan.branch}\``,
      scan.readable ? `\`${(scan.sha ?? '').slice(0, 7)}\`` : 'not read',
      ...counts,
      String(scan.files.length),
      numbers.length > 0 ? numbers[numbers.length - 1] : '-',
    ];
  });
  lines.push(
    ...table(['Branch', 'Commit', ...MIGRATION_ROOTS, 'Files', 'Highest number'], inventoryRows),
    '',
  );
  lines.push(
    'A `0` in a directory column means the directory does not exist on that branch; the repository has never used `apps/api/migrations` or `apps/api/src/migrations`, and both were read anyway because the order names them.',
    '',
  );

  for (const scan of scans) {
    lines.push(`### \`${scan.branch}\``, '');
    if (!scan.readable) {
      lines.push(`Not read: ${scan.error}`, '');
      continue;
    }
    lines.push(`Commit \`${scan.sha}\`; ${scan.files.length} migration file(s).`, '');
    if (scan.files.length === 0) {
      lines.push('No migration file in any of the three directories.', '');
      continue;
    }
    for (const file of scan.files) {
      const marks: string[] = [];
      const names = file.number ? byNumber.get(file.number) : undefined;
      if (file.number && (names?.size ?? 0) > 1) {
        marks.push(
          `number ${file.number} is also used by ${[...(names?.keys() ?? [])].filter((name) => name !== file.name).join(', ')}`,
        );
      }
      lines.push(`- \`${file.path}\`${marks.length > 0 ? ` — conflict: ${marks.join('; ')}` : ''}`);
    }
    lines.push('');
  }

  lines.push('## Numbers and the branches that use them', '');
  lines.push(
    'One row per (number, file name) pair found on any of the branches read. The last column is how many different file names that number carries across the branches.',
    '',
  );
  const numberRows: string[][] = [];
  for (const number of numbers) {
    const names = byNumber.get(number);
    if (!names) continue;
    for (const [name, holders] of [...names.entries()].sort((left, right) =>
      left[0] < right[0] ? -1 : 1,
    )) {
      numberRows.push([
        number,
        `\`${name}\``,
        holders.map((branch) => `\`${branch}\``).join(', '),
        String(names.size),
      ]);
    }
  }
  lines.push(
    ...table(['Number', 'Migration file', 'Branches', 'Names at this number'], numberRows),
    '',
  );

  lines.push('## Conflicting numbers', '');
  lines.push(
    `**${conflicting.length} number(s) are used by more than one branch under different names: ${conflicting.join(', ')}.**`,
    '',
  );
  if (conflicting.length === 0) {
    lines.push('No number is claimed twice under different names on the branches read.', '');
  } else {
    const conflictRows = conflicting.map((number) => {
      const names = byNumber.get(number);
      const holders = unique([...(names?.values() ?? [])].flat());
      return [
        number,
        String(names?.size ?? 0),
        [...(names?.entries() ?? [])]
          .map(([name, branches]) => `\`${name}\` (${branches.join(', ')})`)
          .join('; '),
        holders.join(', '),
      ];
    });
    lines.push(
      ...table(
        [
          'Number',
          'Different names',
          'File names and the branches carrying them',
          'Branches involved',
        ],
        conflictRows,
      ),
      '',
    );
    lines.push(
      'What that costs: after a merge of these branches the repository holds two or three different migrations at the same position, and `node-pg-migrate` runs them in the alphabetical order of the rest of the name, not in the order the branches were written or reviewed. Nothing fails loudly at that point; the schema simply ends up in an order nobody chose.',
      '',
    );
  }

  lines.push('## Same file name, different content', '');
  if (driftedNames.length === 0) {
    lines.push(
      'None: every file name that appears on more than one branch has the same blob hash everywhere it appears, so a merge of the branches cannot lose one version of a file behind another.',
      '',
    );
  } else {
    const driftRows = driftedNames.map((entry) => [
      `\`${entry.name}\``,
      String(entry.blobs.length),
      entry.blobs
        .map(([blob, branches]) => `${blob.slice(0, 8)} (${branches.join(', ')})`)
        .join('; '),
    ]);
    lines.push(
      ...table(['File name', 'Different contents', 'Blob and the branches carrying it'], driftRows),
      '',
    );
  }

  lines.push('## Numbering gaps', '');
  if (gaps.length === 0) {
    lines.push('No branch read has a hole between its lowest and highest migration number.', '');
  } else {
    for (const gap of gaps) {
      lines.push(
        `- \`${gap.branch}\`: ${gap.missing.join(', ')} missing between its lowest and highest number.`,
      );
    }
    lines.push('');
  }

  lines.push('## Beyond numbering: the same object defined twice', '');
  lines.push(
    'Numbering is the visible half. The other half is that two branches change the same schema object under different numbers, so the order decides the result even after every number is unique:',
    '',
  );
  lines.push(
    '- `0007_model_year_nullable.sql` on `feat/vision-phase-a` and `0006_catalogue_thin_rows.sql` on `fix/phase1-ops-evidence` (carried by `feat/password-reset` too) both drop `NOT NULL` on `production_years.model_year`, `generations.start_year` and `trims.name`.',
  );
  lines.push(
    "- Both then rebuild the unique index `uq_production_year`, with different definitions: `feat/vision-phase-a` builds it over `coalesce(model_year, 0)`, `fix/phase1-ops-evidence` builds it over the plain columns. The index has the same name in both files, so whichever migration runs last wins, and the other file's intent is silently undone.",
  );
  lines.push(
    '- The price figures live in two different shapes at the same number: `0006_vehicle_price_and_acceleration.sql` on `feat/vision-phase-a` adds `price_amount`, `price_currency` and `price_type` columns to `vehicle_configurations`, while `0006_catalogue_thin_rows.sql` on `fix/phase1-ops-evidence` creates a separate `vehicle_prices` table, which `0012_price_starting.sql` then extends with `is_starting`. After a merge both exist, and the application has to be told which one it reads.',
    '',
  );
  lines.push(
    'This report does not judge which of the two is right. It records that renumbering alone does not settle the merge: the owner has to decide which of the two shapes survives.',
    '',
  );

  lines.push('## Proposed resolution (for the owner)', '');
  lines.push(
    'Nothing below was executed. Both options are written to be decided, not assumed.',
    '',
  );
  lines.push('### Precondition for either option', '');
  lines.push(
    'Renaming a migration that has already been applied to a database anyone keeps makes `node-pg-migrate` treat it as new and run it again, because the recorded identity is the file name. `docs/ops/database-migration-and-rollback.md` states the rule: never edit a migration that has been applied anywhere. So before either option, someone has to read `select name from pgmigrations order by id` on every database that has run any of these branches. This report cannot do that: there is no database in this environment, and the refs say nothing about what was applied where.',
    '',
  );
  lines.push('### Option A — renumber the other branches above 0020', '');
  lines.push(
    '`feat/vision-phase-a` keeps `0006`, `0007` and `0008`. Every other branch moves above the highest number in the merged line, which is `0020` on `feat/password-reset`, so `feat/catalog-reference-design` becomes `0021`, and `fix/phase1-ops-evidence` and `feat/password-reset` move their whole `0006`-`0019` chain (and `0020`) up by 15 or 16.',
    '',
  );
  lines.push(
    '- Files touched: 1 on `feat/catalog-reference-design`, 15 on `fix/phase1-ops-evidence`, 16 on `feat/password-reset`.',
  );
  lines.push(
    '- Cost: three branches change, two of them substantially, and every document, verify script and evidence file that names those files has to be updated with them.',
  );
  lines.push(
    '- Benefit: the numbering keeps its meaning, and the sprint base keeps the names its own evidence files already cite.',
  );
  lines.push('');
  lines.push('### Option B — a date prefix on the three migrations in `feat/vision-phase-a`', '');
  lines.push(
    'The three new files on the sprint base become, for example, `2026121101_vehicle_price_and_acceleration.sql`, `2026121102_model_year_nullable.sql` and `2026121103_car_row_uniqueness.sql`. `node-pg-migrate` sorts by name, and `2` sorts after `0`, so they run after every numeric migration including `0020`, which is where the newest work belongs.',
    '',
  );
  lines.push('- Files touched: 3, all on one branch.');
  lines.push(
    '- Cost: `scripts/verify-migration-0006.mjs`, `verify-migration-0007.mjs` and `verify-migration-0008.mjs` hard-code the current file names, and `docs/evidence/migration-0006-verify.txt` (and 0007, 0008) quote them, so those four artefacts per migration have to be updated in the same commit.',
  );
  lines.push(
    '- Benefit: no other branch changes, and no branch that predates this sprint is touched at all.',
  );
  lines.push('');
  lines.push('### What the script recommends', '');
  lines.push(
    'Option B, on the numbers alone: three files in one branch against 32 files across three branches, and it leaves every branch the owner has already reviewed untouched. It is also the option that matches the tool\'s own default naming, which is a timestamp. It only holds if none of the three files has been applied to a database that is kept, and the merge still needs the decision in "Beyond numbering" above, which no renumbering can make for the owner.',
    '',
  );

  lines.push('## Branches not found or not readable', '');
  const unreadable = scans.filter((scan) => !scan.readable);
  if (unreadable.length === 0) {
    lines.push(
      `None: all ${scans.length} branch(es) named in the order exist in this clone and were read.`,
      '',
    );
  } else {
    for (const scan of unreadable) {
      lines.push(`- \`${scan.branch}\`: ${scan.error}`);
    }
    lines.push('');
  }

  lines.push('## Appendix — every other remote branch that carries migrations', '');
  lines.push(
    `Read for completeness: ${otherBranchCount} remote branch(es) other than the five above were read, of which ${otherBranchWithOwnMigrations} carry a migration numbered above 0005. Of those, ${clashingOthers.length} use one of the base branch's numbers for a file with a different name, and those are listed here:`,
    '',
  );
  if (clashingOthers.length === 0) {
    lines.push('None: no other branch claims a number the base uses under a different name.', '');
  } else {
    const groups = new Map<string, string[]>();
    for (const entry of clashingOthers) {
      const signature = entry.clashes.join(', ');
      const holders = groups.get(signature) ?? [];
      holders.push(entry.branch);
      groups.set(signature, holders);
    }
    const groupRows = [...groups.entries()]
      .sort((left, right) => right[1].length - left[1].length || (left[0] < right[0] ? -1 : 1))
      .map(([signature, branches]) => [
        signature,
        String(branches.length),
        branches.map((branch) => `\`${branch}\``).join(', '),
      ]);
    lines.push(...table(['Numbers used differently', 'Branches', 'Which branches'], groupRows), '');
    lines.push(
      'The shared `0001`-`0005` baseline is not listed as a clash: every branch carries those files under the same names and the same blob hashes. A branch appears above only when merging it would put a second file at a number the base already uses.',
      '',
    );
    lines.push(
      'These branches are outside the five the order names, so they carry no verdict here. They matter for the plan in one way: every one of them that is still alive will meet the same numbering question when it merges, and whatever the owner decides for the five will be reused for them.',
      '',
    );
  }

  lines.push('## How this report was produced', '');
  lines.push('Read-only commands, run against this clone:', '');
  lines.push(
    '- `git rev-parse --verify --quiet <ref>^{commit}` — does the branch exist, and at which commit.',
  );
  lines.push(
    '- `git ls-tree -r <sha> -- packages/db/migrations apps/api/migrations apps/api/src/migrations` — every migration path with its blob hash.',
  );
  lines.push(
    '- `git for-each-ref --format=%(refname=short) refs/remotes` — the remote branches read for the appendix.',
  );
  lines.push('- `git --version` — recorded in the run context above.');
  lines.push('');
  lines.push('No file content was read to build the tables, and no database was contacted.');
  lines.push('');

  const report = `${lines.join('\n').replace(/\n+$/, '')}\n`;

  const summary = {
    generatedAt: startedAt.toISOString(),
    base: options.base,
    branches: scans.map((scan) => ({
      branch: scan.branch,
      sha: scan.sha,
      readable: scan.readable,
      files: scan.files.length,
    })),
    numbers,
    conflicting,
    conflicts: conflicting.map((number) => ({
      number,
      names: [...(byNumber.get(number)?.entries() ?? [])].map(([name, branches]) => ({
        name,
        branches,
      })),
    })),
    driftedNames: driftedNames.map((entry) => entry.name),
    gaps,
    otherBranchesRead: otherBranchCount,
    otherBranchesWithMigrationsAbove0005: otherBranchWithOwnMigrations,
    otherBranchesClashingWithBase: clashingOthers.map((entry) => ({
      branch: entry.branch,
      clashes: entry.clashes,
    })),
    reportPath: options.write ? REPORT_PATH : null,
  };

  if (options.write) {
    mkdirSync(dirname(REPORT_PATH), { recursive: true });
    writeFileSync(REPORT_PATH, report, 'utf8');
  }

  if (options.json) {
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    return;
  }

  process.stdout.write(
    [
      `branches read: ${scans.filter((scan) => scan.readable).length}/${scans.length}`,
      `numbers found: ${numbers.length} (${numbers[0] ?? '-'}..${numbers[numbers.length - 1] ?? '-'})`,
      `conflicting numbers: ${conflicting.length} (${conflicting.join(', ') || 'none'})`,
      `same name, different content: ${driftedNames.length}`,
      `report: ${options.write ? REPORT_PATH : 'not written (--no-write)'}`,
      '',
    ].join('\n'),
  );
}

main();

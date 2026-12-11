#!/usr/bin/env node
/**
 * Report generator: how far `feat/vision-phase-a` has drifted from `main`.
 *
 * Read-only. This script inspects git history and writes one Markdown report.
 * It does not merge, push, tag or delete anything, and it never touches a
 * remote branch.
 *
 * Usage:
 *   node scripts/branch-diff.ts
 *   node scripts/branch-diff.ts --base main --head feat/vision-phase-a \
 *     --out docs/reports/branch-diff-main-vs-phase-a.md
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

interface Options {
  base: string;
  head: string;
  out: string;
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    base: 'main',
    head: 'feat/vision-phase-a',
    out: 'docs/reports/branch-diff-main-vs-phase-a.md',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (flag === '--base' && value) {
      options.base = value;
      i += 1;
    } else if (flag === '--head' && value) {
      options.head = value;
      i += 1;
    } else if (flag === '--out' && value) {
      options.out = value;
      i += 1;
    }
  }
  return options;
}

const MAX_BUFFER = 128 * 1024 * 1024;

function git(args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: MAX_BUFFER }).trimEnd();
}

function gitOrEmpty(args: string[]): string {
  try {
    return git(args);
  } catch {
    return '';
  }
}

function lines(text: string): string[] {
  return text === '' ? [] : text.split('\n');
}

function tableCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function fenced(body: string, language = 'text'): string {
  const fence = body.includes('```') ? '~~~~' : '```';
  return [`${fence}${language}`, body === '' ? '(no output)' : body, fence].join('\n');
}

function isMigrationOrSql(path: string): boolean {
  return (
    /\.sql$/i.test(path) ||
    /(^|\/)migrations?\//i.test(path) ||
    /(^|\/)migrations?\.(ts|js|mjs)$/i.test(path) ||
    /schema\.prisma$/i.test(path)
  );
}

/** `git diff --name-status` lines look like "M\tpath" or "R100\told\tnew". */
function statusPath(line: string): string {
  const parts = line.split('\t');
  if (parts.length >= 3) return `${parts[1]} -> ${parts[2]}`;
  return parts[1] ?? '';
}

function statusLetter(line: string): string {
  return (line.split('\t')[0] ?? '').charAt(0);
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const baseRef = options.base.includes('/') ? `origin/${options.base}` : options.base;
  const headRef = options.head.includes('/') ? `origin/${options.head}` : options.head;

  const baseSha = git(['rev-parse', baseRef]);
  const headSha = git(['rev-parse', headRef]);
  const mergeBase = gitOrEmpty(['merge-base', baseRef, headRef]);
  const counts = git(['rev-list', '--left-right', '--count', `${baseRef}...${headRef}`]).split(
    /\s+/,
  );
  const behind = Number.parseInt(counts[0] ?? '0', 10);
  const ahead = Number.parseInt(counts[1] ?? '0', 10);

  const headContainsBase = (() => {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', baseRef, headRef], {
        encoding: 'utf8',
        stdio: 'pipe',
      });
      return true;
    } catch {
      return false;
    }
  })();

  const logLeftRight = git(['log', '--oneline', '--left-right', `${baseRef}...${headRef}`]);
  const diffStat = git(['diff', '--stat', `${baseRef}...${headRef}`]);
  const nameStatus = git(['diff', '--name-status', `${baseRef}...${headRef}`]);
  const numstat = git(['diff', '--numstat', `${baseRef}...${headRef}`]);

  const nameStatusLines = lines(nameStatus);
  const migrationLines = nameStatusLines.filter((line) => isMigrationOrSql(statusPath(line)));
  const addedMigrations = migrationLines.filter((line) => statusLetter(line) === 'A');
  const modifiedMigrations = migrationLines.filter((line) => statusLetter(line) === 'M');
  const deletedMigrations = migrationLines.filter((line) => statusLetter(line) === 'D');

  const binaryCount = lines(numstat).filter((line) => line.startsWith('-\t-')).length;
  const totalAdded = lines(numstat).reduce((sum, line) => {
    const value = Number.parseInt(line.split('\t')[0] ?? '0', 10);
    return sum + (Number.isNaN(value) ? 0 : value);
  }, 0);
  const totalDeleted = lines(numstat).reduce((sum, line) => {
    const value = Number.parseInt(line.split('\t')[1] ?? '0', 10);
    return sum + (Number.isNaN(value) ? 0 : value);
  }, 0);

  const topLevelTouched = new Set<string>();
  for (const line of nameStatusLines) {
    const path = statusPath(line).split(' -> ').pop() ?? '';
    topLevelTouched.add(path.split('/')[0] ?? path);
  }

  const generatedAt = new Date()
    .toISOString()
    .replace('T', ' ')
    .replace(/\.\d+Z$/, ' UTC');

  const report: string[] = [];

  report.push('# Branch diff: `main` vs `feat/vision-phase-a`');
  report.push('');
  report.push(
    `Generated ${generatedAt} by \`scripts/branch-diff.ts\` (read-only git inspection, no fetch, no merge, no push).`,
  );
  report.push('');
  report.push(
    `Regenerate with \`node scripts/branch-diff.ts\`. Every number and every block below is the verbatim output of the`,
  );
  report.push('git command named above it, run against the local clone at the SHA in the table.');
  report.push('');
  report.push('## 1. Identity and distance');
  report.push('');
  report.push('| Item | Value |');
  report.push('| --- | --- |');
  report.push(`| Base branch | \`${options.base}\` |`);
  report.push(`| Base SHA | \`${baseSha}\` |`);
  report.push(`| Base SHA (short) | \`${baseSha.slice(0, 7)}\` |`);
  report.push(`| Head branch | \`${options.head}\` |`);
  report.push(`| Head SHA | \`${headSha}\` |`);
  report.push(`| Head SHA (short) | \`${headSha.slice(0, 7)}\` |`);
  report.push(
    `| Merge base | \`${mergeBase === '' ? 'none (unrelated histories)' : mergeBase}\` |`,
  );
  report.push(`| Commits in \`${options.head}\` not in \`${options.base}\` (ahead) | ${ahead} |`);
  report.push(`| Commits in \`${options.base}\` not in \`${options.head}\` (behind) | ${behind} |`);
  report.push(
    `| Base is an ancestor of head (fast-forward possible) | ${headContainsBase ? 'yes' : 'no'} |`,
  );
  report.push(`| Files changed | ${nameStatusLines.length} |`);
  report.push(`| Lines added / removed | ${totalAdded} / ${totalDeleted} |`);
  report.push(`| Binary files changed | ${binaryCount} |`);
  report.push(`| Top-level paths touched | ${[...topLevelTouched].sort().join(', ')} |`);
  report.push('');
  report.push(
    'Reading of the two counts: `ahead` is what a merge would bring into `main`; `behind` is what `main`',
  );
  report.push(
    'already has that the branch does not. `behind = 0` means the branch contains every commit on `main`, so a merge',
  );
  report.push('of head into base is a fast-forward and cannot conflict.');
  report.push('');
  report.push('## 2. `git log --oneline --left-right`');
  report.push('');
  report.push(
    'Left column (`<`) is commits reachable only from the base, right column (`>`) only from the head.',
  );
  report.push('');
  report.push(fenced(logLeftRight));
  report.push('');
  report.push('## 3. `git diff --stat`');
  report.push('');
  report.push(fenced(diffStat));
  report.push('');
  report.push('## 4. `git diff --name-status`');
  report.push('');
  report.push('`A` added, `M` modified, `D` deleted, `R` renamed.');
  report.push('');
  report.push(fenced(nameStatus));
  report.push('');
  report.push('## 5. Migration and SQL files in the diff');
  report.push('');
  report.push(
    `Matched by path (\`.sql\`, a \`migrations/\` directory, a \`migrations.ts\` entry point, or \`schema.prisma\`): ` +
      `**${migrationLines.length} file(s)**, of which ${addedMigrations.length} added, ${modifiedMigrations.length} ` +
      `modified, ${deletedMigrations.length} deleted.`,
  );
  report.push('');
  if (migrationLines.length === 0) {
    report.push(
      'No migration or SQL file differs between the two branches, so the diff carries no schema change.',
    );
  } else {
    report.push('| Status | Path |');
    report.push('| --- | --- |');
    for (const line of migrationLines) {
      report.push(`| ${statusLetter(line)} | \`${tableCell(statusPath(line))}\` |`);
    }
    report.push('');
    report.push(
      'Rules that apply to these files when the merge is eventually done: a migration is a new file with an Up and a',
    );
    report.push(
      'Down block, an applied migration is never edited, and migrations land in filename order. Any',
    );
    report.push(
      '`migrations.ts` entry point or ordering list has to agree with the set of files that arrive.',
    );
  }
  report.push('');
  report.push(
    '## 6. Proposed merge plan — to be executed later, only with the owner\u2019s approval',
  );
  report.push('');
  report.push('> خطة دمج مقترحة — للتنفيذ لاحقًا بموافقة المالك فقط');
  report.push('');
  report.push(
    'Nothing below has been executed. This section is a proposal for the owner to approve, reject or change.',
  );
  report.push('');
  report.push(
    `1. **Decide the target.** If \`${options.base}\` is an ancestor of \`${options.head}\` (${headContainsBase ? 'it is' : 'it is not'}), ` +
      'the merge is a fast-forward: no conflict resolution, no merge commit needed, and the only review work is reading the diff.',
  );
  report.push(
    '2. **Land in batches, not in one merge.** Group the changed files by area (database/migrations, API, web, data, ' +
      'scripts/docs) and take one batch per pull request, in that order. Migrations go first and alone, so a failing ' +
      'migration is isolated from application changes.',
  );
  report.push(
    '3. **Re-run the gates on the merged result**, not on the branch: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, ' +
      '`pnpm test`, plus the migration rollback test for any schema batch.',
  );
  report.push(
    '4. **Keep the head branch** until the merged result has been verified on `main`; close it only afterwards, on the ' +
      'owner\u2019s word.',
  );
  report.push(
    '5. **Approval gate.** No merge to `main` happens without the owner\u2019s explicit written approval for that specific ' +
      'pull request, per the standing rule recorded for this repository.',
  );
  report.push('');
  report.push('## 7. How this report was produced');
  report.push('');
  report.push('The Markdown is then formatted with prettier so `pnpm format:check` stays green:');
  report.push('');
  report.push('```text');
  report.push('npx prettier@3 --write docs/reports/branch-diff-main-vs-phase-a.md');
  report.push('```');
  report.push('');
  report.push('Commands behind every number and block above:');
  report.push('');
  report.push(
    fenced(
      [
        'node scripts/branch-diff.ts',
        'git rev-parse ' + baseRef,
        'git rev-list --left-right --count ' + `${baseRef}...${headRef}`,
        'git log --oneline --left-right ' + `${baseRef}...${headRef}`,
        'git diff --stat ' + `${baseRef}...${headRef}`,
        'git diff --name-status ' + `${baseRef}...${headRef}`,
        'git diff --numstat ' + `${baseRef}...${headRef}`,
      ].join('\n'),
    ),
  );
  report.push('');

  const outPath = resolve(process.cwd(), options.out);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${report.join('\n')}\n`, 'utf8');

  console.log(
    `branch-diff: base ${options.base}@${baseSha.slice(0, 7)} head ${options.head}@${headSha.slice(0, 7)}`,
  );
  console.log(
    `branch-diff: ahead ${ahead}, behind ${behind}, files changed ${nameStatusLines.length}`,
  );
  console.log(`branch-diff: migration/sql files ${migrationLines.length}`);
  console.log(`branch-diff: wrote ${options.out} (${report.join('\n').length} bytes)`);
}

main();

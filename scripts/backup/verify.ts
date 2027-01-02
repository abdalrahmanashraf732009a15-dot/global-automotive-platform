#!/usr/bin/env node
/**
 * Verify a backup (WP26, order 042/044).
 *
 *   tsx scripts/backup/verify.ts --manifest backups/gap-daily-20261215T020000Z.dump.manifest.json
 *
 * Answers one question: does this dump still hold what the manifest says it holds? Four checks,
 * none of which needs a database:
 *   1. the manifest is one this version can read,
 *   2. the dump's size and sha256 are the ones recorded when it was written,
 *   3. the dump's table of contents lists exactly the tables the manifest lists,
 *   4. every table's COPY block, read back out of the dump, has the same row count and the same
 *      sha256 as the manifest recorded.
 *
 * With --database-url it also compares the dump against the live database, and says by how much
 * the source has moved on since the backup. That is drift, not corruption, so it is reported
 * rather than failed unless --require-no-drift is given (useful right after a backup).
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  UsageError,
  digestQuery,
  humanBytes,
  parseArgs,
  parseDigestRows,
  parseTableList,
  readManifest,
  redactUrl,
  report,
  sha256File,
  type CheckResult,
} from './lib.js';
import { dumpTableOfContents, psql, scanDump, tableNames } from './pg.js';

const USAGE = `Verify a backup dump against its manifest.

  tsx scripts/backup/verify.ts --manifest FILE [options]
  tsx scripts/backup/verify.ts --latest DIR [options]

  --manifest FILE       the .manifest.json written next to the dump
  --latest DIR          verify the newest .manifest.json in DIR (the documented daily check)
  --dump FILE           check this dump instead of the one the manifest names
  --database-url URL    also compare the dump with the live database
  --require-no-drift    fail when the live database has moved on since the backup
  --samples N           print N sampled tables (default: 5)
  --max-age-hours N     fail when the backup is older than N hours (a freshness check)
  --help                this text

Environment: PG_RESTORE, PSQL. The live-database comparison runs only with an explicit --database-url.
Exit codes: 0 every check passed, 1 a check failed, 2 a usage mistake.`;

interface Options {
  manifest: string;
  dump?: string;
  databaseUrl?: string;
  requireNoDrift: boolean;
  samples: number;
  maxAgeHours?: number;
}

function parseOptions(argv: readonly string[]): Options | null {
  const args = parseArgs(argv, {
    value: ['manifest', 'latest', 'dump', 'database-url', 'samples', 'max-age-hours'],
    flag: ['require-no-drift', 'help'],
  });
  if (args.flags.has('help')) {
    console.log(USAGE);
    return null;
  }
  const latestDir = args.values.get('latest');
  let manifest = args.values.get('manifest');
  if (manifest !== undefined && latestDir !== undefined)
    throw new UsageError('pass either --manifest or --latest, not both');
  if (manifest === undefined && latestDir !== undefined) {
    let entries: string[];
    try {
      entries = readdirSync(latestDir).filter((name) => name.endsWith('.manifest.json'));
    } catch {
      throw new UsageError(`--latest ${latestDir}: cannot read that directory`);
    }
    if (entries.length === 0)
      throw new UsageError(`--latest ${latestDir}: no .manifest.json found there`);
    entries.sort(
      (a, b) =>
        statSync(join(latestDir, b)).mtimeMs - statSync(join(latestDir, a)).mtimeMs ||
        b.localeCompare(a),
    );
    manifest = join(latestDir, entries[0] as string);
  }
  if (manifest === undefined) throw new UsageError('--manifest or --latest is required');
  const samples = Number(args.values.get('samples') ?? 5);
  if (!Number.isInteger(samples) || samples < 0) {
    throw new UsageError('--samples must be a whole number, 0 or more');
  }
  const maxAge = args.values.get('max-age-hours');
  const maxAgeHours = maxAge === undefined ? undefined : Number(maxAge);
  if (maxAgeHours !== undefined && (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0)) {
    throw new UsageError('--max-age-hours must be a number greater than 0');
  }
  return {
    manifest,
    dump: args.values.get('dump'),
    // Explicit only: the four file checks need no database, and an ambient
    // DATABASE_URL must not fail a sound dump on an unreachable server.
    databaseUrl: args.values.get('database-url'),
    requireNoDrift: args.flags.has('require-no-drift'),
    samples,
    maxAgeHours,
  };
}

async function verify(options: Options): Promise<boolean> {
  const checks: CheckResult[] = [];
  let manifest;
  try {
    manifest = readManifest(options.manifest);
    checks.push({
      name: 'manifest',
      ok: true,
      detail: `${manifest.database}, written ${manifest.finished_at} by ${manifest.pg_dump_version}`,
    });
  } catch (error) {
    report(`verify ${options.manifest}`, [
      { name: 'manifest', ok: false, detail: (error as Error).message },
    ]);
    return false;
  }

  const dumpPath = options.dump ?? `${options.manifest.replace(/\.manifest\.json$/, '')}`;
  if (!existsSync(dumpPath)) {
    checks.push({ name: 'dump file', ok: false, detail: `${dumpPath} does not exist` });
    return report(`verify ${dumpPath}`, checks);
  }
  const bytes = statSync(dumpPath).size;
  const sha256 = sha256File(dumpPath);
  checks.push({
    name: 'dump file',
    ok: bytes === manifest.bytes && sha256 === manifest.sha256,
    detail:
      bytes === manifest.bytes && sha256 === manifest.sha256
        ? `${humanBytes(bytes)}, sha256 matches`
        : `size ${bytes} (manifest ${manifest.bytes}), sha256 ${sha256} (manifest ${manifest.sha256})`,
  });

  const listed = parseTableList(dumpTableOfContents(dumpPath));
  const expected = Object.keys(manifest.tables).sort();
  const missing = expected.filter((table) => !listed.includes(table));
  const extra = listed.filter((table) => !expected.includes(table));
  checks.push({
    name: 'table of contents',
    ok: missing.length === 0 && extra.length === 0,
    detail:
      missing.length === 0 && extra.length === 0
        ? `${listed.length} tables with data, as the manifest says`
        : `missing: ${missing.join(', ') || 'none'}; unexpected: ${extra.join(', ') || 'none'}`,
  });

  const blocks = await scanDump(dumpPath);
  const rowsWrong: string[] = [];
  const hashWrong: string[] = [];
  let rows = 0;
  for (const table of expected) {
    const block = blocks.get(table);
    const recorded = manifest.tables[table];
    if (block === undefined || recorded === undefined) {
      rowsWrong.push(`${table} (absent)`);
      continue;
    }
    rows += block.rows;
    if (block.rows !== recorded.rows) rowsWrong.push(`${table} ${block.rows} vs ${recorded.rows}`);
    if (block.sha256 !== recorded.copy_sha256) hashWrong.push(table);
  }
  checks.push({
    name: 'row counts',
    ok: rowsWrong.length === 0 && rows === manifest.row_count,
    detail:
      rowsWrong.length === 0 && rows === manifest.row_count
        ? `${rows} rows across ${expected.length} tables`
        : `differs for: ${rowsWrong.join(', ') || 'none'}; total ${rows} vs ${manifest.row_count}`,
  });
  checks.push({
    name: 'copy checksums',
    ok: hashWrong.length === 0,
    detail:
      hashWrong.length === 0
        ? `sha256 of every COPY block matches`
        : `differs for: ${hashWrong.join(', ')}`,
  });

  if (options.databaseUrl !== undefined && options.databaseUrl !== '') {
    const live = tableNames(options.databaseUrl);
    const digests =
      live.length === 0
        ? []
        : parseDigestRows(psql(options.databaseUrl, digestQuery(live), 'live table digests'));
    const byTable = new Map(digests.map((row) => [row.table, row]));
    const gone = expected.filter((table) => !live.includes(table));
    const added = live.filter((table) => !expected.includes(table));
    const changed: string[] = [];
    for (const table of expected) {
      const recorded = manifest.tables[table];
      const now = byTable.get(table);
      if (recorded === undefined || now === undefined) continue;
      if (now.rows !== recorded.rows || now.content_sha256 !== recorded.content_sha256) {
        changed.push(`${table} ${recorded.rows} -> ${now.rows}`);
      }
    }
    const drifted = gone.length > 0 || added.length > 0 || changed.length > 0;
    checks.push({
      name: 'live database',
      ok: !(drifted && options.requireNoDrift),
      detail: drifted
        ? `moved on since the backup: ${[...gone.map((t) => `${t} dropped`), ...added.map((t) => `${t} added`), ...changed].join(', ')}`
        : `${redactUrl(options.databaseUrl)} is identical to the dump`,
    });
  }

  if (options.maxAgeHours !== undefined) {
    const ageHours = (Date.now() - new Date(manifest.finished_at).getTime()) / 3_600_000;
    checks.push({
      name: 'freshness',
      ok: ageHours <= options.maxAgeHours,
      detail: `${ageHours.toFixed(1)} h old (limit ${options.maxAgeHours} h)`,
    });
  }

  const sampled = expected
    .filter((table) => (manifest.tables[table]?.rows ?? 0) > 0)
    .slice(0, options.samples);
  for (const table of sampled) {
    const recorded = manifest.tables[table] as NonNullable<(typeof manifest.tables)[string]>;
    console.log(
      `  sample  ${table}: ${recorded.rows} rows, copy ${recorded.copy_sha256.slice(0, 16)}, content ${recorded.content_sha256.slice(0, 16)}`,
    );
  }

  return report(`verify ${dumpPath}`, checks);
}

async function main(argv: readonly string[]): Promise<number> {
  const options = parseOptions(argv);
  if (options === null) return 0;
  const ok = await verify(options);
  return ok ? 0 : 1;
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      if (error instanceof UsageError) {
        console.error(`verify: ${(error as Error).message}`);
        console.error(USAGE);
        process.exitCode = 2;
      } else {
        console.error(`verify failed: ${(error as Error).message}`);
        process.exitCode = 1;
      }
    },
  );
}

export { main, verify };

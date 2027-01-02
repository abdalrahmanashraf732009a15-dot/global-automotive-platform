#!/usr/bin/env node
/**
 * Daily backup (WP26, order 042/044).
 *
 *   tsx scripts/backup/backup.ts [--out DIR] [--retention-days 30] [--label daily]
 *
 * Takes a `pg_dump` of the database in `DATABASE_URL` (custom format, so `pg_restore` can replay
 * it and `verify.ts` can read it without a server), writes a manifest next to it holding the
 * dump's sha256, every table's row count and two digests, and then applies the 30-day retention
 * policy. No paid service is involved: the dump is a file on the host, and the manifest is JSON.
 *
 * The dump is the backup. A Neon snapshot would be a second copy inside a service the project
 * does not pay for and whose retention window the project does not control, so the policy counts
 * only what this script writes (see docs/ops/backup-policy.md).
 */
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  MANIFEST_VERSION,
  UsageError,
  databaseName,
  digestQuery,
  humanBytes,
  parseArgs,
  parseDigestRows,
  readManifest,
  redactUrl,
  selectExpired,
  sha256File,
  type BackupManifest,
  type RetentionEntry,
  type TableDigest,
} from './lib.js';
import {
  TABLE_NAMES_QUERY,
  openSnapshotSession,
  pgConnection,
  pgDumpBin,
  requireMatchingMajor,
  run,
  scanDump,
} from './pg.js';

const USAGE = `Daily backup of DATABASE_URL.

  tsx scripts/backup/backup.ts [options]

  --database-url URL    database to dump (default: DATABASE_URL)
  --out DIR             where dumps and manifests go (default: BACKUP_DIR, then ./backups)
  --retention-days N    how long a backup is kept (default: BACKUP_RETENTION_DAYS, then 30)
  --keep-last N         never delete the newest N backups (default: 7)
  --label NAME          name in the file name (default: daily)
  --no-prune            take the backup, delete nothing
  --prune-only          delete expired backups and stop; no new dump
  --dry-run             print what would happen; write and delete nothing
  --strict              fail when the source changed while the dump was being taken
  --help                this text

Environment: DATABASE_URL, BACKUP_DIR, BACKUP_RETENTION_DAYS, PG_DUMP, PG_RESTORE, PSQL.
Exit codes: 0 ok, 1 a check or the dump failed, 2 a usage mistake.`;

function stamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
}

function positiveInteger(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new UsageError(`--${name} must be a whole number of at least 1, got "${value}"`);
  }
  return parsed;
}

/** Verified backups only: a partial dump or unreadable manifest never
 * occupies a keep-last slot and can never cause a documented backup to be
 * pruned. Such files are left for an operator, not silently deleted. */
function existingBackups(out: string): RetentionEntry[] {
  if (!existsSync(out)) return [];
  const entries: RetentionEntry[] = [];
  for (const name of readdirSync(out)) {
    if (!name.endsWith('.dump')) continue;
    const file = join(out, name);
    const manifestPath = `${file}.manifest.json`;
    if (!existsSync(manifestPath)) continue;
    try {
      const manifest = readManifest(manifestPath);
      const finishedAt = new Date(manifest.finished_at);
      if (!Number.isFinite(finishedAt.getTime())) continue;
      if (statSync(file).size !== manifest.bytes) continue;
      /* Size alone is not verification: a same-size corrupt dump must not
         occupy a keep-last slot or displace a documented backup. */
      if (sha256File(file) !== manifest.sha256) continue;
      entries.push({ file, created_at: finishedAt });
    } catch {
      continue;
    }
  }
  return entries;
}

function prune(
  out: string,
  retentionDays: number,
  keepLast: number,
  protect: string | undefined,
  dryRun: boolean,
): void {
  const entries = existingBackups(out);
  const expired = selectExpired(entries, new Date(), retentionDays, keepLast, protect);
  if (expired.length === 0) {
    console.log(
      `retention: ${entries.length} backup(s) kept, nothing older than ${retentionDays} days`,
    );
    return;
  }
  for (const file of expired) {
    const bytes = statSync(file).size;
    const manifestPath = `${file}.manifest.json`;
    if (dryRun) {
      console.log(`retention: would delete ${file} (${humanBytes(bytes)})`);
      continue;
    }
    unlinkSync(file);
    if (existsSync(manifestPath)) unlinkSync(manifestPath);
    console.log(`retention: deleted ${file} (${humanBytes(bytes)})`);
  }
  console.log(
    `retention: ${expired.length} deleted, ${entries.length - (dryRun ? 0 : expired.length)} kept (policy: ${retentionDays} days, newest ${keepLast} always kept)`,
  );
}

async function main(argv: readonly string[]): Promise<number> {
  const args = parseArgs(argv, {
    value: ['database-url', 'out', 'retention-days', 'keep-last', 'label'],
    flag: ['dry-run', 'no-prune', 'prune-only', 'strict', 'help'],
  });
  if (args.flags.has('help')) {
    console.log(USAGE);
    return 0;
  }

  const url = args.values.get('database-url') ?? process.env.DATABASE_URL?.trim() ?? '';
  if (url === '') throw new UsageError('no database: pass --database-url or set DATABASE_URL');
  const out = resolve(args.values.get('out') ?? process.env.BACKUP_DIR?.trim() ?? 'backups');
  const retentionDays = positiveInteger(
    args.values.get('retention-days') ?? process.env.BACKUP_RETENTION_DAYS?.trim(),
    30,
    'retention-days',
  );
  const keepLast = positiveInteger(args.values.get('keep-last'), 7, 'keep-last');
  const label = (args.values.get('label') ?? 'daily').replace(/[^A-Za-z0-9-]/g, '');
  const dryRun = args.flags.has('dry-run');
  const pruneOnly = args.flags.has('prune-only');
  const startedAt = new Date();
  const file = join(out, `gap-${label}-${stamp(startedAt)}.dump`);

  console.log(`backup: ${databaseName(url)} at ${redactUrl(url)}`);
  console.log(`backup: out ${out}, retention ${retentionDays} days, keep newest ${keepLast}`);
  if (dryRun) console.log(`backup: dry run, would write ${file}`);
  if (pruneOnly) {
    if (!existsSync(out)) {
      console.log(`backup: ${out} does not exist, nothing to prune`);
      return 0;
    }
    prune(out, retentionDays, keepLast, undefined, dryRun);
    return 0;
  }
  if (dryRun) {
    prune(out, retentionDays, keepLast, undefined, true);
    return 0;
  }

  const { server, dump } = requireMatchingMajor(url);
  mkdirSync(out, { recursive: true, mode: 0o700 });
  if (existsSync(file)) {
    throw new Error(`${file} already exists; two backups in the same second would overwrite one`);
  }

  const connection = pgConnection(url);
  /* Dump and manifest digests share one exported snapshot, so the manifest
     describes the dump itself even while the source keeps changing. */
  const session = await openSnapshotSession(url);
  let tables: string[];
  let digestOutput: string;
  let head: string | null;
  try {
    run(
      pgDumpBin(),
      [
        '--format=custom',
        '--no-owner',
        '--compress=6',
        `--snapshot=${session.snapshot}`,
        `--file=${file}`,
        connection.database,
      ],
      `pg_dump of ${redactUrl(url)}`,
      connection.env,
    );
    tables = (await session.query(TABLE_NAMES_QUERY))
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
    digestOutput = tables.length === 0 ? '' : await session.query(digestQuery(tables));
    const probe = (
      await session.query(`SELECT to_regclass('public.pgmigrations') IS NOT NULL`)
    ).trim();
    head =
      probe === 't'
        ? (await session.query('SELECT name FROM pgmigrations ORDER BY id DESC LIMIT 1')).trim() ||
          null
        : null;
  } finally {
    await session.close();
  }
  chmodSync(file, 0o600);
  const finishedAt = new Date();
  const bytes = statSync(file).size;
  const sha256 = sha256File(file);
  const digests = new Map(parseDigestRows(digestOutput).map((row) => [row.table, row]));
  const blocks = await scanDump(file);

  const tableDigests: Record<string, TableDigest> = {};
  const sourceDrift: string[] = [];
  let rowCount = 0;
  for (const table of tables) {
    const block = blocks.get(table);
    if (block === undefined) {
      throw new Error(
        `the dump carries no data for table ${table}: the backup is incomplete, so it is not written as one`,
      );
    }
    const digest = digests.get(table);
    if (digest === undefined) throw new Error(`no digest for table ${table}`);
    if (digest.rows !== block.rows) sourceDrift.push(table);
    tableDigests[table] = {
      rows: block.rows,
      copy_sha256: block.sha256,
      content_sha256: digest.content_sha256,
    };
    rowCount += block.rows;
  }
  const extra = [...blocks.keys()].filter((table) => !tables.includes(table));
  if (extra.length > 0) {
    throw new Error(`the dump holds tables the database does not list: ${extra.join(', ')}`);
  }

  const manifest: BackupManifest = {
    manifest_version: MANIFEST_VERSION,
    label,
    database: databaseName(url),
    created_at: startedAt.toISOString(),
    finished_at: finishedAt.toISOString(),
    duration_ms: finishedAt.getTime() - startedAt.getTime(),
    server_version: server,
    pg_dump_version: dump,
    format: 'custom',
    file: file.split('/').pop() ?? file,
    bytes,
    sha256,
    migration_head: head,
    table_count: tables.length,
    row_count: rowCount,
    source_drift: sourceDrift,
    retention_days: retentionDays,
    tables: tableDigests,
  };
  const manifestPath = `${file}.manifest.json`;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });

  console.log(`backup: wrote ${file} (${humanBytes(bytes)}, ${manifest.duration_ms} ms)`);
  console.log(`backup: sha256 ${sha256}`);
  console.log(
    `backup: ${tables.length} tables, ${rowCount} rows, migration head ${manifest.migration_head ?? 'none'}`,
  );
  console.log(`backup: manifest ${manifestPath}`);
  if (sourceDrift.length > 0) {
    console.log(
      `backup: WARNING the source changed while the dump ran; row counts differ for ${sourceDrift.join(', ')}`,
    );
  }

  if (args.flags.has('no-prune')) console.log('retention: skipped (--no-prune)');
  else prune(out, retentionDays, keepLast, file, false);

  if (sourceDrift.length > 0 && args.flags.has('strict')) {
    console.error('backup: --strict and the source changed mid-dump');
    return 1;
  }
  return 0;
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
        console.error(`backup: ${(error as Error).message}`);
        console.error(USAGE);
        process.exitCode = 2;
      } else {
        console.error(`backup failed: ${(error as Error).message}`);
        process.exitCode = 1;
      }
    },
  );
}

export { main };

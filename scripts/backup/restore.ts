#!/usr/bin/env node
/**
 * Restore a backup (WP26, order 042/044).
 *
 *   tsx scripts/backup/restore.ts --latest backups --scratch        # a rehearsal, then dropped
 *   tsx scripts/backup/restore.ts --manifest ... --into postgresql://.../gap_dev --force
 *
 * Two ways to run it, both real restores through `pg_restore`:
 *   --scratch   creates a throwaway database on the server in DATABASE_URL, restores into it,
 *               checks the result against the manifest and drops it again. This is the monthly
 *               restore drill, and the same path the Database job in CI uses.
 *   --into URL  restores into a database the operator names. It refuses a database that already
 *               holds tables unless --force is given, because a restore into a live database is
 *               a destructive act that has to be asked for on purpose.
 *
 * After the restore it compares the result with the manifest: table count, every table's row
 * count and content md5, and the newest migration. A restore that does not match is a failed
 * restore, and exits non-zero.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  UsageError,
  databaseName,
  digestQuery,
  humanBytes,
  parseArgs,
  parseDigestRows,
  readManifest,
  redactUrl,
  report,
  sha256File,
  type BackupManifest,
  type CheckResult,
} from './lib.js';
import {
  createDatabase,
  dropDatabase,
  hasTables,
  migrationHead,
  pgConnection,
  pgRestoreBin,
  psql,
  run,
  tableNames,
  urlForDatabase,
} from './pg.js';

const USAGE = `Restore a backup, and check what came back.

  tsx scripts/backup/restore.ts (--manifest FILE | --latest DIR) (--scratch | --into URL) [options]

  --manifest FILE       the .manifest.json of the backup to restore
  --latest DIR          use the newest backup in DIR
  --scratch             restore into a throwaway database, verify it, then drop it
  --into URL            restore into this database
  --database-url URL    the server used to create the throwaway database (default: DATABASE_URL)
  --force               restore into a database that already holds tables
  --keep                keep the throwaway database and print its URL
  --no-verify           restore without comparing the result with the manifest
  --help                this text

Environment: DATABASE_URL, PG_RESTORE, PSQL.
Exit codes: 0 restored and verified, 1 the restore or a check failed, 2 a usage mistake.`;

interface Options {
  manifest: string;
  into?: string;
  scratch: boolean;
  databaseUrl?: string;
  force: boolean;
  keep: boolean;
  verify: boolean;
}

function newestManifest(directory: string): string {
  if (!existsSync(directory)) throw new UsageError(`${directory} does not exist`);
  const manifests = readdirSync(directory)
    .filter((name) => name.endsWith('.manifest.json'))
    .map((name) => join(directory, name));
  if (manifests.length === 0) throw new UsageError(`no .manifest.json in ${directory}`);
  let newest = manifests[0] as string;
  let newestAt = 0;
  for (const path of manifests) {
    const manifest = readManifest(path);
    const at = new Date(manifest.finished_at).getTime();
    if (at > newestAt) {
      newest = path;
      newestAt = at;
    }
  }
  return newest;
}

function parseOptions(argv: readonly string[]): Options | null {
  const args = parseArgs(argv, {
    value: ['manifest', 'latest', 'into', 'database-url'],
    flag: ['scratch', 'force', 'keep', 'no-verify', 'help'],
  });
  if (args.flags.has('help')) {
    console.log(USAGE);
    return null;
  }
  const explicit = args.values.get('manifest');
  const latest = args.values.get('latest');
  if (explicit === undefined && latest === undefined) {
    throw new UsageError('pass --manifest FILE or --latest DIR');
  }
  const into = args.values.get('into');
  const scratch = args.flags.has('scratch');
  if (scratch === (into !== undefined)) {
    throw new UsageError('pass exactly one of --scratch and --into URL');
  }
  return {
    manifest: explicit ?? newestManifest(latest as string),
    into,
    scratch,
    databaseUrl: args.values.get('database-url') ?? process.env.DATABASE_URL?.trim(),
    force: args.flags.has('force'),
    keep: args.flags.has('keep'),
    verify: !args.flags.has('no-verify'),
  };
}

function compareWithManifest(target: string, manifest: BackupManifest): CheckResult[] {
  const checks: CheckResult[] = [];
  const tables = tableNames(target);
  const expected = Object.keys(manifest.tables).sort();
  const missing = expected.filter((table) => !tables.includes(table));
  checks.push({
    name: 'tables',
    ok: missing.length === 0 && tables.length === manifest.table_count,
    detail:
      missing.length === 0 && tables.length === manifest.table_count
        ? `${tables.length} tables, as the manifest says`
        : `${tables.length} tables (manifest ${manifest.table_count}), missing: ${missing.join(', ') || 'none'}`,
  });

  const digests =
    tables.length === 0
      ? []
      : parseDigestRows(psql(target, digestQuery(tables), 'restored digests'));
  const byTable = new Map(digests.map((row) => [row.table, row]));
  const wrong: string[] = [];
  let rows = 0;
  for (const table of expected) {
    const recorded = manifest.tables[table];
    const now = byTable.get(table);
    if (recorded === undefined || now === undefined) {
      wrong.push(`${table} (absent)`);
      continue;
    }
    rows += now.rows;
    if (now.rows !== recorded.rows)
      wrong.push(`${table}: ${now.rows} rows, manifest ${recorded.rows}`);
    else if (now.content_sha256 !== recorded.content_sha256)
      wrong.push(`${table}: content differs`);
  }
  checks.push({
    name: 'rows and content',
    ok: wrong.length === 0 && rows === manifest.row_count,
    detail:
      wrong.length === 0 && rows === manifest.row_count
        ? `${rows} rows, every table's content md5 matches`
        : `${wrong.join(', ') || 'none'}; total ${rows} vs ${manifest.row_count}`,
  });

  const head = migrationHead(target);
  checks.push({
    name: 'migration head',
    ok: head === manifest.migration_head,
    detail: `${head ?? 'none'} (manifest ${manifest.migration_head ?? 'none'})`,
  });
  return checks;
}

async function main(argv: readonly string[]): Promise<number> {
  const options = parseOptions(argv);
  if (options === null) return 0;

  const manifest = readManifest(options.manifest);
  const dumpPath = options.manifest.replace(/\.manifest\.json$/, '');
  if (!existsSync(dumpPath)) throw new Error(`${dumpPath} does not exist`);
  /* Integrity first: never replay a corrupted or truncated dump into a
     database and diagnose it afterwards. */
  const dumpBytes = statSync(dumpPath).size;
  const dumpSha256 = sha256File(dumpPath);
  if (dumpBytes !== manifest.bytes || dumpSha256 !== manifest.sha256) {
    throw new Error(
      `dump integrity check failed: size ${dumpBytes} (manifest ${manifest.bytes}), sha256 ${dumpSha256} (manifest ${manifest.sha256})`,
    );
  }
  console.log(
    `restore: ${manifest.file} (${humanBytes(manifest.bytes)}, ${manifest.table_count} tables, ${manifest.row_count} rows)`,
  );

  let target: string;
  let scratchName: string | null = null;
  if (options.scratch) {
    const server = options.databaseUrl;
    if (server === undefined || server === '') {
      throw new UsageError('--scratch needs --database-url or DATABASE_URL to create the database');
    }
    scratchName = `gap_restore_${randomBytes(4).toString('hex')}`;
    createDatabase(server, scratchName);
    target = urlForDatabase(server, scratchName);
    console.log(`restore: created ${scratchName} on ${redactUrl(server)}`);
  } else {
    target = options.into as string;
    if (hasTables(target) && !options.force) {
      throw new UsageError(
        `${databaseName(target)} already holds tables. A restore replaces them: pass --force to say so, or --scratch for a rehearsal.`,
      );
    }
    console.log(`restore: into ${databaseName(target)} at ${redactUrl(target)}`);
  }

  let failed = false;
  try {
    const startedAt = Date.now();
    const connection = pgConnection(target);
    run(
      pgRestoreBin(),
      [
        '--no-owner',
        '--exit-on-error',
        /* Atomic replay: a failed --force restore rolls back instead of
           leaving a half-cleaned, half-restored database. */
        '--single-transaction',
        /* --force means the restore replaces what is there; without
           --clean/--if-exists pg_restore fails on the first CREATE TABLE. */
        ...(options.force && !options.scratch ? ['--clean', '--if-exists'] : []),
        `--dbname=${connection.database}`,
        dumpPath,
      ],
      `pg_restore of ${dumpPath}`,
      connection.env,
    );
    const elapsed = Date.now() - startedAt;
    console.log(`restore: pg_restore finished in ${elapsed} ms`);

    if (options.verify) {
      const checks = compareWithManifest(target, manifest);
      const ok = report(`restore check: ${databaseName(target)}`, checks);
      if (!ok) {
        failed = true;
        console.log(`restore: ${databaseName(target)} was left in place so it can be inspected`);
      }
    }
  } catch (error) {
    /* Keep a failed scratch restore for inspection, as documented. */
    failed = true;
    throw error;
  } finally {
    if (scratchName !== null && !failed && !options.keep) {
      dropDatabase(options.databaseUrl as string, scratchName);
      console.log(`restore: dropped ${scratchName}`);
    } else if (scratchName !== null) {
      console.log(`restore: kept ${scratchName} at ${redactUrl(target)}`);
    }
  }

  if (failed) return 1;
  console.log(
    options.verify
      ? `restore: done, ${databaseName(target)} matches the backup`
      : `restore: done, ${databaseName(target)} restored without manifest verification (--no-verify)`,
  );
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
        console.error(`restore: ${(error as Error).message}`);
        console.error(USAGE);
        process.exitCode = 2;
      } else {
        console.error(`restore failed: ${(error as Error).message}`);
        process.exitCode = 1;
      }
    },
  );
}

export { main };

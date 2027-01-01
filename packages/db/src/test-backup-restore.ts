import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from './migrate.js';
import { createScratchDb } from './scratch-db.js';
import { seed } from './seed.js';

/**
 * Backup and restore test (review item 6).
 * 1. Build a database with every migration and the seed.
 * 2. pg_dump it (custom format), restore into a second empty database with pg_restore.
 * 3. Compare table row counts, a hash of every row's content, and a hash of the schema
 *    (columns, constraints, indexes, triggers) between the original and the restored copy.
 * pg_dump must be the same major version as the server, so a mismatch fails loudly.
 * PG_DUMP and PG_RESTORE point at the binaries (default: from PATH).
 */
const PG_DUMP = process.env.PG_DUMP ?? 'pg_dump';
const PG_RESTORE = process.env.PG_RESTORE ?? 'pg_restore';

const major = (v: string): string => /(\d+)(\.\d+)?/.exec(v)?.[1] ?? '?';

async function fingerprint(
  url: string,
): Promise<{ schema: string; parts: string[]; data: Record<string, string> }> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    const parts: string[] = [];
    const q = async (label: string, sql: string) => {
      const { rows } = await c.query<{ v: string }>(sql);
      parts.push(label, ...rows.map((r) => r.v));
    };
    const skip = `'pgmigrations'`;
    await q(
      'columns',
      `SELECT table_name||'.'||column_name||':'||data_type||':'||is_nullable||':'||coalesce(column_default,'') AS v FROM information_schema.columns WHERE table_schema='public' ORDER BY 1`,
    );
    await q(
      'constraints',
      // CHECK constraints are compared by name and validated flag, not by deparsed text:
      // pg_restore re-parses them and PostgreSQL may print the same predicate in a different
      // cast form (seen on ck_option_type_values). Every other constraint is compared in full.
      `SELECT conrelid::regclass||'.'||conname||':'||CASE WHEN contype='c' THEN 'CHECK validated='||convalidated ELSE pg_get_constraintdef(oid) END AS v FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY 1`,
    );
    await q('indexes', `SELECT indexdef AS v FROM pg_indexes WHERE schemaname='public' ORDER BY 1`);
    await q(
      'triggers',
      `SELECT tgrelid::regclass||'.'||tgname||':'||pg_get_triggerdef(oid) AS v FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1`,
    );
    await q(
      'functions',
      `SELECT proname||':'||md5(prosrc) AS v FROM pg_proc WHERE pronamespace='public'::regnamespace ORDER BY 1`,
    );
    const tables = (
      await c.query<{ t: string }>(
        `SELECT table_name AS t FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name <> ${skip} ORDER BY 1`,
      )
    ).rows.map((r) => r.t);
    const data: Record<string, string> = {};
    for (const t of tables) {
      const r = await c.query<{ n: string; h: string }>(
        `SELECT count(*)::text AS n, coalesce(md5(string_agg(x::text, '|' ORDER BY x::text)), '') AS h FROM "${t}" x`,
      );
      data[t] = `${r.rows[0].n}:${r.rows[0].h}`;
    }
    return { schema: createHash('sha256').update(parts.join('\n')).digest('hex'), parts, data };
  } finally {
    await c.end();
  }
}

const src = await createScratchDb('gap_bk_src');
const dst = await createScratchDb('gap_bk_dst');
const dir = mkdtempSync(join(tmpdir(), 'gap-backup-'));
const file = join(dir, 'gap.dump');
let failed = false;
try {
  const probe = new pg.Client({ connectionString: src.url });
  await probe.connect();
  const serverVersion = (await probe.query<{ server_version: string }>('SHOW server_version'))
    .rows[0].server_version;
  await probe.end();
  const dumpVersion = execFileSync(PG_DUMP, ['--version'], { encoding: 'utf8' }).trim();
  console.log(`server ${serverVersion}; ${dumpVersion}`);
  if (major(serverVersion) !== major(dumpVersion.replace(/^pg_dump \(PostgreSQL\) /, ''))) {
    throw new Error(
      `pg_dump major version (${dumpVersion}) differs from the server (${serverVersion}). Use a matching client.`,
    );
  }

  await migrate(src.url, 'up');
  await seed(src.url);
  const before = await fingerprint(src.url);

  execFileSync(PG_DUMP, ['--format=custom', '--no-owner', `--file=${file}`, src.url]);
  console.log(`dump written: ${statSync(file).size} bytes`);
  execFileSync(PG_RESTORE, ['--no-owner', '--exit-on-error', `--dbname=${dst.url}`, file]);

  const after = await fingerprint(dst.url);
  const tables = Object.keys(before.data);
  const rows = tables.reduce((n, t) => n + Number(before.data[t].split(':')[0]), 0);
  console.log(`tables: ${tables.length}, rows in source: ${rows}`);
  if (before.schema !== after.schema) {
    failed = true;
    console.error('FAIL schema fingerprint differs after restore');
    const a = new Set(before.parts);
    const b = new Set(after.parts);
    for (const x of before.parts) if (!b.has(x)) console.error(`  only in source:   ${x}`);
    for (const x of after.parts) if (!a.has(x)) console.error(`  only in restored: ${x}`);
  } else console.log('schema fingerprint identical after restore');
  for (const t of tables) {
    if (before.data[t] !== after.data[t]) {
      failed = true;
      console.error(`FAIL ${t}: ${before.data[t]} (source) vs ${after.data[t]} (restored)`);
    }
  }
  if (!failed) console.log('every table: same row count and same content hash after restore');

  // Before the scratch databases are dropped: the scripts need a live source database.
  if (!failed) await checkBackupScripts();
} finally {
  rmSync(dir, { recursive: true, force: true });
  await src.drop();
  await dst.drop();
}

/**
 * WP26: the backup, verify and restore scripts, end to end, on the database this job builds.
 *
 * The scripts are the thing an operator runs, so the job runs the scripts rather than a copy of
 * their logic: a backup with its manifest, a verify of that backup, a verify of a manifest that
 * was tampered with (which must fail), a scratch restore that checks itself, and a retention pass
 * that deletes an aged-out file and keeps the newest. The fake dumps are one-byte files with an
 * old mtime: they exist only to give the retention pass something to expire, and no database or
 * manifest is involved.
 */
function runScript(
  name: string,
  args: readonly string[],
): { status: number; stdout: string; stderr: string } {
  const dir = fileURLToPath(new URL('../../../scripts/backup/', import.meta.url));
  const result = spawnSync(process.execPath, ['--import', 'tsx', join(dir, name), ...args], {
    encoding: 'utf8',
    cwd: process.cwd(),
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

function mustRun(name: string, args: readonly string[]): string {
  const result = runScript(name, args);
  if (result.status !== 0) {
    throw new Error(
      `${name} exited ${result.status}\n--- stdout ---\n${result.stdout}\n--- stderr ---\n${result.stderr}`,
    );
  }
  return result.stdout;
}

async function checkBackupScripts(): Promise<void> {
  const out = mkdtempSync(join(tmpdir(), 'gap-wp26-'));
  try {
    const backup = mustRun('backup.ts', [
      '--out',
      out,
      '--database-url',
      src.url,
      '--retention-days',
      '30',
    ]);
    console.log(
      backup
        .trim()
        .split('\n')
        .map((line) => `wp26: ${line}`)
        .join('\n'),
    );

    const manifestPath = readdirSync(out).find((name) => name.endsWith('.manifest.json'));
    if (manifestPath === undefined) throw new Error('backup.ts wrote no manifest');
    const manifestFile = join(out, manifestPath);
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as {
      table_count: number;
      row_count: number;
      sha256: string;
      tables: Record<string, { rows: number; copy_sha256: string }>;
    };
    if (Object.keys(manifest.tables).length !== manifest.table_count) {
      throw new Error('the manifest table count does not match its table list');
    }
    const dumpPath = manifestFile.replace(/\.manifest\.json$/, '');
    if (!existsSync(dumpPath))
      throw new Error(`the dump the manifest names is missing: ${dumpPath}`);

    mustRun('verify.ts', [
      '--manifest',
      manifestFile,
      '--database-url',
      src.url,
      '--require-no-drift',
    ]);

    // A manifest whose checksum was changed must fail, or the check is decoration.
    const tampered = JSON.parse(readFileSync(manifestFile, 'utf8')) as typeof manifest;
    const firstTable = Object.keys(tampered.tables)[0] as string;
    (tampered.tables[firstTable] as { copy_sha256: string }).copy_sha256 = '0'.repeat(64);
    const tamperedFile = join(out, 'tampered.manifest.json');
    writeFileSync(tamperedFile, JSON.stringify(tampered));
    const tamperedRun = runScript('verify.ts', ['--manifest', tamperedFile, '--dump', dumpPath]);
    if (tamperedRun.status !== 1) {
      throw new Error(
        `verify.ts accepted a manifest with a wrong checksum (exit ${tamperedRun.status})`,
      );
    }
    console.log('wp26: verify.ts refused a manifest with a changed checksum, as it must');

    mustRun('restore.ts', ['--manifest', manifestFile, '--scratch', '--database-url', src.url]);

    const old = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    /* Retention counts manifest-verified backups only: a partial dump with
       no (or a mismatching) manifest is left for an operator and can never
       displace a documented backup, so the expired fixtures carry real
       manifests whose size and sha256 match their files. */
    const { createHash } = await import('node:crypto');
    for (const name of ['gap-daily-20260101T000000Z.dump', 'gap-daily-20260102T000000Z.dump']) {
      const path = join(out, name);
      const body = `expired fixture ${name}`;
      writeFileSync(path, body);
      utimesSync(path, old, old);
      const fixtureManifest = {
        ...manifest,
        file: name,
        bytes: Buffer.byteLength(body),
        sha256: createHash('sha256').update(body).digest('hex'),
        created_at: old.toISOString(),
        finished_at: old.toISOString(),
      };
      writeFileSync(`${path}.manifest.json`, JSON.stringify(fixtureManifest));
    }
    mustRun('backup.ts', [
      '--prune-only',
      '--out',
      out,
      '--retention-days',
      '30',
      '--keep-last',
      '1',
    ]);
    for (const name of ['gap-daily-20260101T000000Z.dump', 'gap-daily-20260102T000000Z.dump']) {
      if (existsSync(join(out, name)))
        throw new Error(`retention kept ${name}, which is 40 days old`);
    }
    if (!existsSync(dumpPath)) throw new Error('retention deleted the newest backup');
    console.log('wp26: retention expired the old dumps and kept the newest one');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

if (failed) process.exit(1);
console.log('backup and restore test passed');

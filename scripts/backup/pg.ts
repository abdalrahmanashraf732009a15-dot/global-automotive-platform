/**
 * The PostgreSQL client tools, wrapped. The scripts shell out instead of opening a connection so
 * that the same code runs on a host with `postgresql-client` and nothing else, and so that the
 * backup itself is the thing `pg_dump` produces, not a re-implementation of it.
 *
 * Binaries come from `PG_DUMP`, `PG_RESTORE` and `PSQL` when set (the CI job that runs this
 * installs `postgresql-client-16` next to a `postgres:16` service).
 */
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';

import { CopyBlockScanner, type CopyBlock, redactUrl } from './lib.js';

export const pgDumpBin = (): string => process.env.PG_DUMP?.trim() || 'pg_dump';
export const pgRestoreBin = (): string => process.env.PG_RESTORE?.trim() || 'pg_restore';
export const psqlBin = (): string => process.env.PSQL?.trim() || 'psql';

/** Run a command to completion and return stdout. A non-zero exit is an error, with stderr. */
export function run(
  command: string,
  args: readonly string[],
  what: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const result = spawnSync(command, [...args], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    env,
  });
  if (result.error !== undefined) {
    throw new Error(`${what}: cannot run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const stderr = (result.stderr ?? '').trim();
    throw new Error(
      `${what}: ${command} exited ${String(result.status)}${stderr ? `: ${stderr}` : ''}`,
    );
  }
  return result.stdout ?? '';
}

/** Query parameters libpq lets override the URI's own host/database/user. */
const OVERRIDING_QUERY_PARAMS = [
  'host',
  'hostaddr',
  'port',
  'dbname',
  'user',
  'password',
  'passfile',
  'service',
  'servicefile',
  'options',
];

/**
 * Connection settings for libpq tools without putting credentials in argv
 * (visible in a shared host's process list). The password travels only in
 * the child environment; arguments carry the database name alone.
 */
export function pgConnection(url: string): { database: string; env: NodeJS.ProcessEnv } {
  const parsed = new URL(url);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  if (!database) throw new Error('database URL has no database name');
  /* libpq override parameters would silently retarget the tools while the
     log names this URL; refuse them instead of ignoring them. Inherited
     PG* settings (PGSERVICE, PGPASSFILE, ...) are stripped for the same
     reason: the URL alone decides the target. */
  const overrides = OVERRIDING_QUERY_PARAMS.filter((param) => parsed.searchParams.has(param));
  if (overrides.length) {
    throw new Error(
      `database URL carries libpq override parameter(s) ${overrides.join(', ')}; refusing to guess the target`,
    );
  }
  const env: NodeJS.ProcessEnv = { PGDATABASE: database };
  for (const [key, value] of Object.entries(process.env)) {
    if (!key.startsWith('PG')) env[key] = value;
  }
  const set = (key: string, value: string | null | undefined) => {
    if (value) env[key] = decodeURIComponent(value);
    else delete env[key];
  };
  set('PGHOST', parsed.hostname);
  set('PGPORT', parsed.port);
  set('PGUSER', parsed.username);
  set('PGPASSWORD', parsed.password);
  const queryEnv: Record<string, string> = {
    sslmode: 'PGSSLMODE',
    sslcert: 'PGSSLCERT',
    sslkey: 'PGSSLKEY',
    sslrootcert: 'PGSSLROOTCERT',
    connect_timeout: 'PGCONNECT_TIMEOUT',
    application_name: 'PGAPPNAME',
  };
  for (const [param, key] of Object.entries(queryEnv)) set(key, parsed.searchParams.get(param));
  return { database, env };
}

/** One statement, tab-separated, no header, no psql noise. */
export function psql(url: string, sql: string, what = 'query'): string {
  const connection = pgConnection(url);
  return run(
    psqlBin(),
    [
      '-X',
      '-q',
      '-v',
      'ON_ERROR_STOP=1',
      '-t',
      '-A',
      '-F',
      '\t',
      '-d',
      connection.database,
      '-c',
      sql,
    ],
    `${what} on ${redactUrl(url)}`,
    connection.env,
  );
}

/** The server's version string, e.g. `16.16 (Ubuntu 16.16-1.pgdg22.04+1)`. */
export function serverVersion(url: string): string {
  return psql(url, 'SHOW server_version;', 'server version').trim();
}

/** `pg_dump (PostgreSQL) 16.16` -> `16`. */
export function majorOf(version: string): string {
  return (
    /(\d+)/.exec(
      version.replace(/^pg_dump \(PostgreSQL\) /, '').replace(/^PostgreSQL /, ''),
    )?.[1] ?? '?'
  );
}

export function toolVersion(bin: string): string {
  return run(bin, ['--version'], `version of ${bin}`).trim();
}

/**
 * pg_dump refuses to dump a server newer than itself, and a restore from a newer archive into an
 * older client fails too. Checked up front so the message names the fix instead of the symptom.
 */
export function requireMatchingMajor(url: string): { server: string; dump: string } {
  const server = serverVersion(url);
  const dump = toolVersion(pgDumpBin());
  const serverMajor = majorOf(server);
  const dumpMajor = majorOf(dump);
  if (serverMajor !== dumpMajor) {
    throw new Error(
      `pg_dump ${dumpMajor} cannot dump a PostgreSQL ${serverMajor} server. Install the matching client (Debian/Ubuntu: postgresql-client-${serverMajor}) and set PG_DUMP if it is not on PATH.`,
    );
  }
  return { server, dump };
}

/** Per-table digests read out of the dump's own COPY blocks. No server involved. */
export async function scanDump(dumpPath: string): Promise<Map<string, CopyBlock>> {
  const child = spawn(pgRestoreBin(), ['--data-only', '--file', '-', dumpPath], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const scanner = new CopyBlockScanner();
  const lines = createInterface({ input: child.stdout });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk: string) => {
    stderr += chunk;
  });
  try {
    for await (const line of lines) scanner.push(line);
  } finally {
    lines.close();
  }
  const code = await new Promise<number>((resolve) => {
    child.on('close', (status) => resolve(status ?? 1));
  });
  if (code !== 0) {
    throw new Error(`pg_restore --data-only exited ${code}: ${stderr.trim()}`);
  }
  return scanner.finish();
}

/** `pg_restore --list`: the table of contents, without touching a server. */
export function dumpTableOfContents(dumpPath: string): string {
  return run(pgRestoreBin(), ['--list', dumpPath], `table of contents of ${dumpPath}`);
}

export const TABLE_NAMES_QUERY = `SELECT n.nspname || '.' || c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND n.nspname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1;`;

export function tableNames(url: string): string[] {
  const output = psql(url, TABLE_NAMES_QUERY, 'table list');
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

export function migrationHead(url: string): string | null {
  const exists = psql(
    url,
    `SELECT to_regclass('public.pgmigrations') IS NOT NULL;`,
    'migration table probe',
  ).trim();
  if (exists !== 't') return null;
  const name = psql(
    url,
    `SELECT name FROM pgmigrations ORDER BY id DESC LIMIT 1;`,
    'migration head',
  ).trim();
  return name === '' ? null : name;
}

/**
 * The same server as `url`, addressing database `name`. Overriding query
 * parameters are stripped: `?dbname=production` (or `?host=...`) would
 * otherwise redirect a throwaway scratch restore into a real database
 * while every log line names the scratch one. Benign parameters such as
 * `sslmode` survive.
 */
export function urlForDatabase(url: string, name: string): string {
  const copy = new URL(url);
  copy.pathname = `/${name}`;
  for (const param of OVERRIDING_QUERY_PARAMS) copy.searchParams.delete(param);
  copy.hash = '';
  return copy.toString();
}

/** Creates a database on the same server as `url` and returns the name. */
export function createDatabase(url: string, name: string): void {
  psql(
    urlForDatabase(url, 'postgres'),
    `CREATE DATABASE "${name.replace(/"/g, '""')}";`,
    `create database ${name}`,
  );
}

export function dropDatabase(url: string, name: string): void {
  psql(
    urlForDatabase(url, 'postgres'),
    `DROP DATABASE IF EXISTS "${name.replace(/"/g, '""')}" WITH (FORCE);`,
    `drop database ${name}`,
  );
}

/** True when the database holds at least one table in `public`. */
export function hasTables(url: string): boolean {
  return tableNames(url).length > 0;
}

export interface SnapshotSession {
  /** Exported snapshot id for `pg_dump --snapshot=...`. */
  snapshot: string;
  /** Run one statement inside the snapshot transaction; tab-separated rows. */
  query(sql: string): Promise<string>;
  close(): Promise<void>;
}

/**
 * One REPEATABLE READ transaction held open in a psql session, exporting its
 * snapshot so pg_dump and the manifest digests read the exact same database
 * state. Without it, a row updated (same row count) between the dump and a
 * later digest query produced a manifest whose content digest described the
 * live database, not the dump — a "successful" backup that then failed
 * restore verification.
 */
export async function openSnapshotSession(url: string): Promise<SnapshotSession> {
  const connection = pgConnection(url);
  const child = spawn(
    psqlBin(),
    ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-t', '-A', '-F', '\t', '-d', connection.database],
    { stdio: ['pipe', 'pipe', 'pipe'], env: connection.env },
  );
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk: string) => {
    stderr += chunk;
  });
  const lines = createInterface({ input: child.stdout });
  const iterator = lines[Symbol.asyncIterator]();
  const marker = '__vision_snapshot_done__';
  async function query(sql: string): Promise<string> {
    child.stdin.write(`${sql.replace(/;\s*$/, '')};\nSELECT '${marker}';\n`);
    const out: string[] = [];
    for (;;) {
      const next = await iterator.next();
      if (next.done) {
        throw new Error(`snapshot session ended early${stderr.trim() ? `: ${stderr.trim()}` : ''}`);
      }
      if (next.value === marker) return out.join('\n');
      out.push(next.value);
    }
  }
  try {
    await query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const snapshot = (await query('SELECT pg_export_snapshot()')).trim();
    if (!snapshot) throw new Error('pg_export_snapshot returned nothing');
    return {
      snapshot,
      query,
      async close() {
        try {
          await query('COMMIT');
        } finally {
          child.stdin.end();
          lines.close();
          await new Promise<void>((resolve) => child.on('close', () => resolve()));
        }
      },
    };
  } catch (error) {
    child.stdin.end();
    lines.close();
    child.kill();
    throw error;
  }
}

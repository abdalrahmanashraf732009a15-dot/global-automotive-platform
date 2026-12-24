/**
 * Shared pieces for the backup, restore and verify scripts (WP26).
 *
 * Nothing here talks to a database and nothing here needs a package: the three scripts call
 * `pg_dump`, `pg_restore` and `psql`, so a backup can be taken, checked and restored on a host
 * that has the PostgreSQL client tools and Node and nothing else. No paid service is involved.
 *
 * The pure parts live here so they can be tested without a server: see `tests/backup.test.ts`.
 */
import { createHash, type Hash } from 'node:crypto';
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';

/** Version of the manifest shape. A manifest from another version is refused, not guessed at. */
export const MANIFEST_VERSION = 1;

export interface TableDigest {
  /** Rows counted on the source database when the backup ran. */
  rows: number;
  /** sha256 of the table's COPY block inside the dump: the bytes a restore will replay. */
  copy_sha256: string;
  /** md5 of the aggregated row text on the source: comparable against a restored database. */
  content_sha256: string;
}

export interface BackupManifest {
  manifest_version: number;
  label: string | null;
  /** Database name only. The URL is never written: it carries the password. */
  database: string;
  created_at: string;
  finished_at: string;
  duration_ms: number;
  server_version: string;
  pg_dump_version: string;
  format: 'custom';
  file: string;
  bytes: number;
  sha256: string;
  migration_head: string | null;
  table_count: number;
  row_count: number;
  /** Tables whose source row count changed while the dump was being taken. */
  source_drift: string[];
  retention_days: number;
  tables: Record<string, TableDigest>;
}

/** A command-line mistake. Exit code 2, so a caller can tell it apart from a failed check. */
export class UsageError extends Error {}

export interface ParsedArgs {
  values: Map<string, string>;
  flags: Set<string>;
  positionals: string[];
}

/**
 * Parse `--key value`, `--key=value` and `--flag`. An option that is not in the spec is a usage
 * error rather than something silently ignored: a typo in `--retention-days` must not fall back
 * to the default and quietly delete more than the operator asked for.
 */
export function parseArgs(
  argv: readonly string[],
  spec: { value?: readonly string[]; flag?: readonly string[] } = {},
): ParsedArgs {
  const withValue = new Set(spec.value ?? []);
  const asFlag = new Set(spec.flag ?? []);
  const values = new Map<string, string>();
  const flags = new Set<string>();
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] as string;
    if (!arg.startsWith('--')) {
      positionals.push(arg);
      continue;
    }
    const eq = arg.indexOf('=');
    const name = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    if (withValue.has(name)) {
      const value = eq === -1 ? argv[i + 1] : arg.slice(eq + 1);
      if (value === undefined) throw new UsageError(`--${name} needs a value`);
      if (eq === -1) i += 1;
      values.set(name, value);
      continue;
    }
    if (asFlag.has(name)) {
      if (eq !== -1) throw new UsageError(`--${name} takes no value`);
      flags.add(name);
      continue;
    }
    throw new UsageError(`unknown option --${name}`);
  }
  return { values, flags, positionals };
}

/** A connection string with the password replaced, safe to print in a log. */
export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.password !== '') parsed.password = '***';
    return parsed.toString();
  } catch {
    return url.replace(/\/\/[^@/]*@/, '//***@');
  }
}

/** The database name a URL points at, for the manifest. Never the credentials. */
export function databaseName(url: string): string {
  try {
    const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
    return name === '' ? 'postgres' : name;
  } catch {
    return 'unknown';
  }
}

/** sha256 of a file, read in 1 MiB chunks so a multi-gigabyte dump does not sit in memory. */
export function sha256File(path: string): string {
  const fd = openSync(path, 'r');
  try {
    const hash = createHash('sha256');
    const buffer = Buffer.allocUnsafe(1 << 20);
    let read = 0;
    do {
      read = readSync(fd, buffer, 0, buffer.length, null);
      if (read > 0) hash.update(buffer.subarray(0, read));
    } while (read > 0);
    return hash.digest('hex');
  } finally {
    closeSync(fd);
  }
}

export function humanBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KiB', 'MiB', 'GiB', 'TiB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

export interface CopyBlock {
  table: string;
  rows: number;
  sha256: string;
}

const COPY_HEADER = /^COPY (.+) \((.*)\) FROM stdin;$/;

/**
 * `"vdv_internal"."approval_context"` and `vdv_internal.approval_context` both become
 * `vdv_internal.approval_context`. Tables are keyed by schema and name, because the database has
 * more than one schema and two schemas may hold a table of the same name.
 */
export function qualifiedNameOf(raw: string): string {
  const parts = raw.match(/"(?:[^"]|"")*"|[^.]+/g) ?? [raw];
  return parts
    .map((part) => {
      const trimmed = part.trim();
      return trimmed.startsWith('"') && trimmed.endsWith('"')
        ? trimmed.slice(1, -1).replace(/""/g, '"')
        : trimmed;
    })
    .join('.');
}

/**
 * Reads the text form of a custom-format dump (`pg_restore --data-only --file -`) line by line
 * and records, per table, how many rows its COPY block holds and the sha256 of those bytes.
 *
 * This is what makes a dump checkable without a server: the manifest records the same digest
 * when the backup is taken, and `verify.ts` recomputes it from the file on disk. A dump that was
 * truncated or edited in place no longer matches.
 */
export class CopyBlockScanner {
  private block: { table: string; hash: Hash; rows: number } | null = null;
  private readonly blocks = new Map<string, CopyBlock>();

  push(line: string): void {
    if (this.block === null) {
      const header = COPY_HEADER.exec(line);
      if (header === null) return;
      const table = qualifiedNameOf(header[1] as string);
      if (this.blocks.has(table)) {
        throw new Error(
          `the dump copies table ${table} twice, which a single-pass check cannot hash`,
        );
      }
      this.block = { table, hash: createHash('sha256'), rows: 0 };
      return;
    }
    if (line === '\\.') {
      this.blocks.set(this.block.table, {
        table: this.block.table,
        rows: this.block.rows,
        sha256: this.block.hash.digest('hex'),
      });
      this.block = null;
      return;
    }
    this.block.hash.update(line).update('\n');
    this.block.rows += 1;
  }

  finish(): Map<string, CopyBlock> {
    if (this.block !== null) {
      throw new Error(`the dump ends inside the COPY block of ${this.block.table}`);
    }
    return new Map(this.blocks);
  }
}

/** Table names carrying data, from `pg_restore --list`. */
export function parseTableList(listOutput: string): string[] {
  const tables = new Set<string>();
  for (const line of listOutput.split('\n')) {
    const match = /TABLE DATA (\S+) (\S+)/.exec(line);
    if (match !== null) {
      tables.add(`${qualifiedNameOf(match[1] as string)}.${qualifiedNameOf(match[2] as string)}`);
    }
  }
  return [...tables].sort();
}

/** `"name"`, quoting the way PostgreSQL does. */
export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

/** `"schema"."table"` for a key like `public.vehicles`. */
export function qualifiedIdent(name: string): string {
  return name.split('.').map(quoteIdent).join('.');
}

/**
 * One statement that returns, per table, the row count and an md5 of every row's text. The same
 * statement runs on the source at backup time and on the restored database, so the two digests
 * are comparable. Tables are listed explicitly; `information_schema` supplies the list.
 */
export function digestQuery(tables: readonly string[]): string {
  const parts = tables.map((table) => {
    const ident = qualifiedIdent(table);
    const literal = `'${table.replace(/'/g, "''")}'`;
    return (
      `SELECT ${literal} AS t, (SELECT count(*) FROM ${ident}) AS n, ` +
      `(SELECT coalesce(md5(string_agg(x::text, '|' ORDER BY x::text)), '') FROM ${ident} x) AS h`
    );
  });
  return `${parts.join('\nUNION ALL\n')}\nORDER BY t;`;
}

export interface DigestRow {
  table: string;
  rows: number;
  content_sha256: string;
}

/** Parse the tab-separated output of `digestQuery`. */
export function parseDigestRows(output: string): DigestRow[] {
  const rows: DigestRow[] = [];
  for (const line of output.split('\n')) {
    if (line.trim() === '') continue;
    const [table, count, hash] = line.split('\t');
    if (table === undefined || count === undefined || hash === undefined) {
      throw new Error(`unexpected digest row: ${line}`);
    }
    rows.push({ table, rows: Number(count), content_sha256: hash });
  }
  return rows;
}

export interface RetentionEntry {
  file: string;
  created_at: Date;
}

/**
 * Which backups a retention pass deletes. Two rules, both needed:
 *  - older than `retentionDays` days, and
 *  - not among the newest `keepLast` backups.
 * The second rule stops a run of failed backups (or a wrong clock) from leaving the project with
 * no backup at all. The file passed in `protect` is never deleted: it is the one just written.
 */
export function selectExpired(
  entries: readonly RetentionEntry[],
  now: Date,
  retentionDays: number,
  keepLast: number,
  protect?: string,
): string[] {
  const newestFirst = [...entries].sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
  const keep = new Set(newestFirst.slice(0, Math.max(keepLast, 1)).map((e) => e.file));
  if (protect !== undefined) keep.add(protect);
  const cutoff = now.getTime() - retentionDays * 24 * 60 * 60 * 1000;
  return newestFirst
    .filter((e) => !keep.has(e.file) && e.created_at.getTime() < cutoff)
    .map((e) => e.file);
}

const REQUIRED_FIELDS: readonly (keyof BackupManifest)[] = [
  'manifest_version',
  'database',
  'created_at',
  'finished_at',
  'server_version',
  'pg_dump_version',
  'file',
  'bytes',
  'sha256',
  'table_count',
  'row_count',
  'tables',
];

/** Read a manifest and refuse anything that is not one this version can act on. */
export function readManifest(path: string): BackupManifest {
  let raw: string;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (error) {
    throw new Error(`cannot read manifest ${path}: ${(error as Error).message}`);
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    throw new Error(`manifest ${path} is not JSON: ${(error as Error).message}`);
  }
  return validateManifest(value, path);
}

export function validateManifest(value: unknown, source = 'manifest'): BackupManifest {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${source} is not a JSON object`);
  }
  const record = value as Record<string, unknown>;
  const missing = REQUIRED_FIELDS.filter((field) => record[field] === undefined);
  if (missing.length > 0) throw new Error(`${source} is missing: ${missing.join(', ')}`);
  if (record.manifest_version !== MANIFEST_VERSION) {
    throw new Error(
      `${source} has manifest_version ${String(record.manifest_version)}; this tool reads ${MANIFEST_VERSION}`,
    );
  }
  if (typeof record.tables !== 'object' || record.tables === null || Array.isArray(record.tables)) {
    throw new Error(`${source} has no tables object`);
  }
  const manifest = value as BackupManifest;
  if (manifest.table_count !== Object.keys(manifest.tables).length) {
    throw new Error(
      `${source} says ${manifest.table_count} tables but lists ${Object.keys(manifest.tables).length}`,
    );
  }
  return manifest;
}

export interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

/** One line per check, then a verdict. `fail` sets the exit code of the script. */
export function report(title: string, checks: readonly CheckResult[]): boolean {
  console.log(title);
  for (const check of checks) {
    console.log(`  ${check.ok ? 'PASS' : 'FAIL'}  ${check.name}: ${check.detail}`);
  }
  const failed = checks.filter((check) => !check.ok);
  if (failed.length === 0) {
    console.log(`  all ${checks.length} checks passed`);
    return true;
  }
  console.log(`  ${failed.length} of ${checks.length} checks failed`);
  return false;
}

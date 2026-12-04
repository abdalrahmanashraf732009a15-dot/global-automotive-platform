import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
} finally {
  rmSync(dir, { recursive: true, force: true });
  await src.drop();
  await dst.drop();
}
if (failed) process.exit(1);
console.log('backup and restore test passed');

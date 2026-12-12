/* The data verification (VDV) report.
 *
 * Counts, for every catalogue table, how many of its records stand at each VDV
 * level - verified, possible, unknown - and names the records whose confidence
 * is below 50, which are the ones that need a second source before anything is
 * shown as confirmed.
 *
 * Where the level comes from: the newest row in `verification_audit` for
 * (table_name, record_id). A record with no row there is `unknown`. That is the
 * only source: this script never reads a level off the record itself, so a level
 * cannot be claimed without an audit row saying who recorded it and why.
 *
 * Read-only. Every statement is a SELECT; nothing here inserts, updates, deletes
 * or creates anything, and no record is touched. The one thing it writes is the
 * report file.
 *
 *   DATABASE_URL=postgresql://... node scripts/verify-data.ts
 *   node scripts/verify-data.ts --out docs/reports/data-verification-report.md
 *   node scripts/verify-data.ts --json --top 20
 *
 * Tables the schema does not have yet (WP4 adds `models` and `variants`) are
 * reported as "table not found" and never stop the run: the point of the report
 * is the state of what exists, and a missing table is a fact about the schema,
 * not a failure of this script.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import pg from 'pg';

/** The trail. Its absence means the migration has not been applied. */
const AUDIT_TABLE = 'verification_audit';

/** The level below this one is reported as needing a second source. */
const LOW_CONFIDENCE = 50;

/** Every catalogue table whose records carry a VDV level, in report order. */
const SCOPE = [
  'brands',
  'vehicle_models',
  'generations',
  'production_years',
  'trims',
  'vehicle_configurations',
  'engine_configurations',
  'vehicle_specifications',
  'dimensions',
  'vehicle_images',
  'engines',
  'transmissions',
  'drivetrains',
  'markets',
  'media_assets',
  'data_sources',
  'compatibility_records',
];

/** Named by the order, not created yet. Missing is expected, and said so. */
const EXPECTED_LATER = new Set(['models', 'variants']);

/** The same default the database package uses, so a local run needs no env. */
const DEFAULT_DATABASE_URL = 'postgresql://gap:localdev_throwaway_7b3e91@localhost:5432/gap_dev';

const REPORT_PATH = 'docs/reports/data-verification-report.md';

type Level = 'verified' | 'possible' | 'unknown';

type TableReport = {
  table: string;
  found: boolean;
  /** Why the table cannot be counted, when it is present but unusable. */
  note: string | null;
  rows: number;
  counts: Record<Level, number>;
  /** Records whose newest audit row is below LOW_CONFIDENCE. */
  lowConfidence: number;
  /** The legacy `verification_status` column, when the table still has one. */
  legacy: Record<string, number> | null;
  auditRows: number;
};

type LowConfidenceRow = {
  table: string;
  recordId: string;
  level: Level;
  confidence: number | null;
  reviewer: string | null;
  at: Date;
};

type Options = {
  databaseUrl: string;
  out: string;
  top: number;
  json: boolean;
};

function usage(): string {
  return [
    'Usage: node scripts/verify-data.ts [--database-url URL] [--out FILE] [--top N] [--json]',
    '',
    'Reads DATABASE_URL when --database-url is absent.',
    `Writes ${REPORT_PATH} unless --json is given.`,
  ].join('\n');
}

function parseArgs(argv: string[]): Options {
  const opts: Options = {
    databaseUrl: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
    out: REPORT_PATH,
    top: 10,
    json: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(usage());
      process.exit(0);
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--database-url') {
      opts.databaseUrl = argv[++i] ?? '';
    } else if (arg === '--out') {
      opts.out = argv[++i] ?? '';
    } else if (arg === '--top') {
      opts.top = Number(argv[++i] ?? '');
    } else {
      throw new Error(`unknown argument: ${arg}\n\n${usage()}`);
    }
  }
  if (!opts.databaseUrl) throw new Error('--database-url was given with no value');
  if (!Number.isInteger(opts.top) || opts.top < 0) throw new Error('--top needs a whole number');
  return opts;
}

/** A double-quoted identifier. The names are this script's own list, but a
 *  quoted identifier is what keeps that true if the list ever grows. */
function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

/** The connection, with no credentials in anything printed or written. */
function describeDatabase(url: string): string {
  const u = new URL(url);
  const port = u.port || '5432';
  const user = u.username ? `${u.username}@` : '';
  return `${u.hostname}:${port}/${u.pathname.replace(/^\//, '')} (${user ? `${user}…` : 'no user'})`;
}

function gitSha(): string | null {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

const stamp = (d: Date): string =>
  `${d.toISOString()} (${d.toLocaleString('en-GB', {
    timeZone: 'Africa/Cairo',
    dateStyle: 'medium',
    timeStyle: 'medium',
  })} Africa/Cairo)`;

async function tablesPresent(client: pg.Client, names: string[]): Promise<Set<string>> {
  const { rows } = await client.query<{ relname: string }>(
    `SELECT c.relname
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname = ANY($1::text[])`,
    [names],
  );
  return new Set(rows.map((r) => r.relname));
}

/** The primary key, when it is exactly one uuid column. Anything else cannot be
 *  keyed by verification_audit.record_id, and the report says so. */
async function primaryKey(
  client: pg.Client,
  table: string,
): Promise<{ column: string; type: string } | null> {
  const { rows } = await client.query<{ column: string; type: string; cols: number }>(
    `SELECT a.attname AS column,
            format_type(a.atttypid, a.atttypmod) AS type,
            array_length(i.indkey::int2[], 1) AS cols
       FROM pg_index i
       JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
      WHERE i.indrelid = $1::regclass AND i.indisprimary`,
    [quoteIdent(table)],
  );
  const row = rows[0];
  if (!row || row.cols !== 1) return null;
  return { column: row.column, type: row.type };
}

async function hasColumn(client: pg.Client, table: string, column: string): Promise<boolean> {
  const { rows } = await client.query(
    `SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [table, column],
  );
  return rows.length > 0;
}

/** The newest audit row per record, joined onto the table. */
async function countTable(
  client: pg.Client,
  table: string,
  key: string,
): Promise<{
  rows: number;
  counts: Record<Level, number>;
  lowConfidence: number;
  auditRows: number;
}> {
  const sql = `
    WITH latest AS (
      SELECT DISTINCT ON (record_id)
             record_id, new_status, confidence_level, at, id
        FROM ${quoteIdent(AUDIT_TABLE)}
       WHERE table_name = $1
       ORDER BY record_id, at DESC, id DESC
    )
    SELECT count(*)::int AS rows,
           count(*) FILTER (WHERE l.new_status = 'verified')::int AS verified,
           count(*) FILTER (WHERE l.new_status = 'possible')::int AS possible,
           count(*) FILTER (WHERE l.new_status IS NULL OR l.new_status = 'unknown')::int AS unknown,
           count(*) FILTER (WHERE l.confidence_level IS NOT NULL
                              AND l.confidence_level < ${LOW_CONFIDENCE})::int AS low,
           count(l.record_id)::int AS audit_rows
      FROM ${quoteIdent(table)} t
      LEFT JOIN latest l ON l.record_id = t.${quoteIdent(key)}`;
  const { rows } = await client.query<{
    rows: number;
    verified: number;
    possible: number;
    unknown: number;
    low: number;
    audit_rows: number;
  }>(sql, [table]);
  const r = rows[0];
  return {
    rows: r.rows,
    counts: { verified: r.verified, possible: r.possible, unknown: r.unknown },
    lowConfidence: r.low,
    auditRows: r.audit_rows,
  };
}

async function legacyCounts(client: pg.Client, table: string): Promise<Record<string, number>> {
  const { rows } = await client.query<{ status: string; n: number }>(
    `SELECT verification_status::text AS status, count(*)::int AS n
       FROM ${quoteIdent(table)} GROUP BY 1 ORDER BY 1`,
  );
  const out: Record<string, number> = {};
  for (const r of rows) out[r.status] = r.n;
  return out;
}

async function lowConfidenceRows(
  client: pg.Client,
  table: string,
  key: string,
  limit: number,
): Promise<LowConfidenceRow[]> {
  if (limit === 0) return [];
  const sql = `
    WITH latest AS (
      SELECT DISTINCT ON (record_id)
             record_id, new_status, confidence_level, reviewer, at, id
        FROM ${quoteIdent(AUDIT_TABLE)}
       WHERE table_name = $1
       ORDER BY record_id, at DESC, id DESC
    )
    SELECT t.${quoteIdent(key)}::text AS record_id,
           l.new_status::text AS level,
           l.confidence_level AS confidence,
           l.reviewer,
           l.at
      FROM ${quoteIdent(table)} t
      JOIN latest l ON l.record_id = t.${quoteIdent(key)}
     WHERE l.confidence_level IS NOT NULL AND l.confidence_level < ${LOW_CONFIDENCE}
     ORDER BY l.confidence_level ASC, l.at DESC
     LIMIT $2`;
  const { rows } = await client.query<{
    record_id: string;
    level: Level;
    confidence: number;
    reviewer: string | null;
    at: Date;
  }>(sql, [table, limit]);
  return rows.map((r) => ({
    table,
    recordId: r.record_id,
    level: r.level,
    confidence: r.confidence,
    reviewer: r.reviewer,
    at: r.at,
  }));
}

function pct(part: number, whole: number): string {
  if (whole === 0) return 'n/a';
  return `${((part / whole) * 100).toFixed(1)}%`;
}

function renderMarkdown(input: {
  context: string[];
  reports: TableReport[];
  low: LowConfidenceRow[];
  totals: { rows: number; counts: Record<Level, number>; lowConfidence: number };
  missing: TableReport[];
}): string {
  const { context, reports, low, totals, missing } = input;
  const lines: string[] = [];
  lines.push('# Data verification report (VDV)');
  lines.push('');
  lines.push(
    'Generated by `scripts/verify-data.ts`. Do not edit by hand: run the script again and the tables are rebuilt from the database it actually read.',
  );
  lines.push('');
  lines.push('## Run context');
  lines.push('');
  for (const line of context) lines.push(`- ${line}`);
  lines.push('');
  lines.push('## What the levels mean here');
  lines.push('');
  lines.push(
    "- A record's level is the newest row in `verification_audit` for `(table_name, record_id)`. No row means `unknown`: nothing has checked it yet, which is not the same as a value that is not available.",
  );
  lines.push(
    '- `verified` means two independent sources agree; `possible` means one source says so and the value is never shown as confirmed; `unknown` means no level was recorded.',
  );
  lines.push(
    `- A record is listed under low confidence when that newest row's \`confidence_level\` is below ${LOW_CONFIDENCE}. The number is the reviewer's, and it is independent of the level.`,
  );
  lines.push('');
  lines.push('## Totals');
  lines.push('');
  lines.push('| Rows | verified | possible | unknown | low confidence |');
  lines.push('| ---- | -------- | -------- | ------- | -------------- |');
  lines.push(
    `| ${totals.rows} | ${totals.counts.verified} (${pct(totals.counts.verified, totals.rows)}) | ${totals.counts.possible} (${pct(totals.counts.possible, totals.rows)}) | ${totals.counts.unknown} (${pct(totals.counts.unknown, totals.rows)}) | ${totals.lowConfidence} |`,
  );
  lines.push('');
  lines.push('## Per table');
  lines.push('');
  lines.push(
    '| Table | Rows | verified | possible | unknown | low confidence | audit rows | legacy `verification_status` |',
  );
  lines.push(
    '| ----- | ---- | -------- | -------- | ------- | -------------- | ---------- | ---------------------------- |',
  );
  for (const r of reports) {
    const legacy = r.legacy
      ? Object.entries(r.legacy)
          .map(([k, v]) => `${k} ${v}`)
          .join(', ') || 'no rows'
      : 'not on this table';
    lines.push(
      `| \`${r.table}\`${r.note ? ` (${r.note})` : ''} | ${r.rows} | ${r.counts.verified} | ${r.counts.possible} | ${r.counts.unknown} | ${r.lowConfidence} | ${r.auditRows} | ${legacy} |`,
    );
  }
  lines.push('');
  lines.push(
    'The legacy column is the `verification_status` enum the schema already had. It is shown next to the VDV counts, not merged into them: the two are different vocabularies, and this script does not convert one into the other.',
  );
  lines.push('');
  lines.push(`## Low-confidence records (confidence < ${LOW_CONFIDENCE})`);
  lines.push('');
  if (low.length === 0) {
    lines.push(
      `None. Either no record has a confidence below ${LOW_CONFIDENCE}, or no record has an audit row at all (the per-table \`audit rows\` column says which).`,
    );
  } else {
    lines.push('| Table | Record | Level | Confidence | Reviewer | Recorded at |');
    lines.push('| ----- | ------ | ----- | ---------- | -------- | ----------- |');
    for (const r of low) {
      lines.push(
        `| \`${r.table}\` | \`${r.recordId}\` | ${r.level} | ${r.confidence ?? 'n/a'} | ${r.reviewer ?? 'unrecorded'} | ${stamp(r.at)} |`,
      );
    }
  }
  lines.push('');
  lines.push('## Tables not found');
  lines.push('');
  if (missing.length === 0) {
    lines.push('Every table in scope exists.');
  } else {
    for (const r of missing) {
      lines.push(
        `- \`${r.table}\` - table not found${EXPECTED_LATER.has(r.table) ? ' (expected: the order names it and WP4 creates it)' : ''}. Nothing was counted, and the run continued.`,
      );
    }
  }
  lines.push('');
  lines.push('## How to run it again');
  lines.push('');
  lines.push('```');
  lines.push('DATABASE_URL=postgresql://... node scripts/verify-data.ts');
  lines.push('```');
  lines.push('');
  lines.push(
    'It reads only: every statement is a SELECT, no record is modified, and the report file is the only thing it writes.',
  );
  lines.push('');
  return lines.join('\n');
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  const client = new pg.Client({ connectionString: opts.databaseUrl });
  await client.connect();

  const now = new Date();
  const { rows: versionRows } = await client.query<{ v: string }>(
    "SELECT current_setting('server_version') AS v",
  );
  const present = await tablesPresent(client, [...SCOPE, ...EXPECTED_LATER, AUDIT_TABLE]);
  if (!present.has(AUDIT_TABLE)) {
    throw new Error(
      `table ${AUDIT_TABLE} does not exist on ${describeDatabase(opts.databaseUrl)}: apply the migration (packages/db/migrations/2026121202_vdv_audit.sql) first`,
    );
  }
  const { rows: auditRows } = await client.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM ${quoteIdent(AUDIT_TABLE)}`,
  );

  const reports: TableReport[] = [];
  const missing: TableReport[] = [];
  const low: LowConfidenceRow[] = [];

  for (const table of SCOPE) {
    if (!present.has(table)) {
      const r: TableReport = {
        table,
        found: false,
        note: 'table not found',
        rows: 0,
        counts: { verified: 0, possible: 0, unknown: 0 },
        lowConfidence: 0,
        legacy: null,
        auditRows: 0,
      };
      reports.push(r);
      missing.push(r);
      continue;
    }
    const key = await primaryKey(client, table);
    if (!key || key.type !== 'uuid') {
      reports.push({
        table,
        found: true,
        note: key ? `primary key is ${key.type}, not uuid` : 'no single-column primary key',
        rows: 0,
        counts: { verified: 0, possible: 0, unknown: 0 },
        lowConfidence: 0,
        legacy: null,
        auditRows: 0,
      });
      continue;
    }
    const counted = await countTable(client, table, key.column);
    const legacy = (await hasColumn(client, table, 'verification_status'))
      ? await legacyCounts(client, table)
      : null;
    reports.push({ table, found: true, note: null, legacy, ...counted });
    low.push(...(await lowConfidenceRows(client, table, key.column, opts.top)));
  }

  for (const table of EXPECTED_LATER) {
    if (!present.has(table)) {
      const r: TableReport = {
        table,
        found: false,
        note: 'table not found',
        rows: 0,
        counts: { verified: 0, possible: 0, unknown: 0 },
        lowConfidence: 0,
        legacy: null,
        auditRows: 0,
      };
      reports.push(r);
      missing.push(r);
    }
  }

  const totals = reports.reduce(
    (acc, r) => ({
      rows: acc.rows + r.rows,
      counts: {
        verified: acc.counts.verified + r.counts.verified,
        possible: acc.counts.possible + r.counts.possible,
        unknown: acc.counts.unknown + r.counts.unknown,
      },
      lowConfidence: acc.lowConfidence + r.lowConfidence,
    }),
    { rows: 0, counts: { verified: 0, possible: 0, unknown: 0 }, lowConfidence: 0 },
  );

  const sha = gitSha();
  const context = [
    `Generated: ${stamp(now)}`,
    `Database: ${describeDatabase(opts.databaseUrl)}`,
    `Server: PostgreSQL ${versionRows[0].v}`,
    `Script: \`scripts/verify-data.ts\`${sha ? ` at \`${sha}\`` : ''}`,
    `Audit trail: \`${AUDIT_TABLE}\`, ${auditRows[0].n} row(s)`,
    `Tables in scope: ${SCOPE.length} catalogue tables, plus ${[...EXPECTED_LATER].join(' and ')} when they exist`,
  ];

  await client.end();

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          generatedAt: now.toISOString(),
          database: describeDatabase(opts.databaseUrl),
          serverVersion: versionRows[0].v,
          gitSha: sha,
          lowConfidenceThreshold: LOW_CONFIDENCE,
          totals,
          tables: reports,
          lowConfidence: low,
        },
        null,
        2,
      ),
    );
  } else {
    const outPath = resolve(opts.out);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, renderMarkdown({ context, reports, low, totals, missing }), 'utf8');
    for (const r of reports) {
      const status = r.found
        ? `${r.rows} rows: verified ${r.counts.verified}, possible ${r.counts.possible}, unknown ${r.counts.unknown}, low confidence ${r.lowConfidence}`
        : 'table not found';
      console.log(`${r.table.padEnd(26)} ${status}${r.note && r.found ? ` (${r.note})` : ''}`);
    }
    console.log(
      `total: ${totals.rows} rows, verified ${totals.counts.verified}, possible ${totals.counts.possible}, unknown ${totals.counts.unknown}, low confidence ${totals.lowConfidence}`,
    );
    if (missing.length) {
      console.log(`tables not found: ${missing.map((r) => r.table).join(', ')}`);
    }
    console.log(`wrote ${opts.out}`);
  }

  for (const l of low) {
    console.warn(
      `LOW CONFIDENCE ${l.table} ${l.recordId}: ${l.confidence} (${l.level}) - needs a second source`,
    );
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(2);
});

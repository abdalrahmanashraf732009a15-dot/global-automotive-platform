/**
 * Runs scripts/search/test-queries.sql and prints what each of the 20 queries
 * returned, with its time. Reads the SQL file rather than holding a second copy
 * of the queries, so the file that psql runs is the file this measures.
 *
 *   npx tsx scripts/search/run-queries.ts --database-url "$DATABASE_URL"
 *   npx tsx scripts/search/run-queries.ts --database-url "$DATABASE_URL" --runs 5 --limit 3
 *
 * Options:
 *   --database-url URL   required; the database the queries run against
 *   --runs N             timed runs per query after one warm-up (default 5)
 *   --limit N            how many result rows to print per query (default 3)
 *   --file PATH          the SQL file (default scripts/search/test-queries.sql)
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The driver is borrowed from @gap/db, which is the workspace package that
 * declares it. This script sits outside every package, and adding a second copy
 * of `pg` to the root manifest to please one script would change the lockfile
 * for nothing.
 */
interface PgClient {
  connect(): Promise<void>;
  query<T>(sql: string): Promise<{ rows: T[] }>;
  end(): Promise<void>;
}
const require = createRequire(new URL('../../packages/db/package.json', import.meta.url));
const { Client } = require('pg') as {
  Client: new (config: { connectionString: string }) => PgClient;
};

interface Query {
  label: string;
  sql: string;
}

interface Row {
  kind: string;
  title: string;
  subtitle: string | null;
  slug: string | null;
  score: number;
  total_count: string;
}

function arg(name: string, fallback?: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at !== -1 && process.argv[at + 1]) return process.argv[at + 1];
  if (fallback !== undefined) return fallback;
  throw new Error(`missing --${name}`);
}

/** Splits the SQL file into its `-- @query: <label>` blocks. */
function readQueries(path: string): Query[] {
  const text = readFileSync(path, 'utf8');
  const queries: Query[] = [];
  const blocks = text.split(/^-- @query: */m);
  for (const block of blocks.slice(1)) {
    const newline = block.indexOf('\n');
    const label = block.slice(0, newline).trim();
    const body = block
      .slice(newline)
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .trim();
    const end = body.indexOf(';');
    if (!label || end === -1) throw new Error(`unreadable block: ${label || block.slice(0, 40)}`);
    queries.push({ label, sql: body.slice(0, end + 1) });
  }
  return queries;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

async function main(): Promise<void> {
  const databaseUrl = arg('database-url');
  const runs = Number(arg('runs', '5'));
  const limit = Number(arg('limit', '3'));
  const file = resolve(dirname(fileURLToPath(import.meta.url)), arg('file', 'test-queries.sql'));
  const queries = readQueries(file);

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  const server = await client.query<{ version: string }>('SELECT version() AS version');
  console.log(`server: ${server.rows[0].version.split(' on ')[0]}`);
  console.log(`file:   ${file}`);
  console.log(`runs:   ${runs} timed runs per query after one warm-up\n`);

  let slowestMedian = 0;
  let slowestMax = 0;
  const summary: string[] = [];

  for (const [index, query] of queries.entries()) {
    const first = await client.query<Row>(query.sql);
    const times: number[] = [];
    let last = first;
    for (let run = 0; run < runs; run += 1) {
      const started = process.hrtime.bigint();
      last = await client.query<Row>(query.sql);
      times.push(Number(process.hrtime.bigint() - started) / 1e6);
    }
    const total = last.rows.length ? Number(last.rows[0].total_count) : 0;
    const med = median(times);
    const max = Math.max(...times);
    slowestMedian = Math.max(slowestMedian, med);
    slowestMax = Math.max(slowestMax, max);
    summary.push(
      `${String(index + 1).padStart(2, ' ')}. ${query.label.padEnd(12, ' ')} rows=${String(total).padStart(3, ' ')} median=${med.toFixed(2)}ms max=${max.toFixed(2)}ms`,
    );
    console.log(
      `${index + 1}. ${query.label} — ${total} row(s), median ${med.toFixed(2)} ms, max ${max.toFixed(2)} ms`,
    );
    for (const row of last.rows.slice(0, limit)) {
      const subtitle = row.subtitle ? ` (${row.subtitle})` : '';
      console.log(`     ${row.kind}: ${row.title}${subtitle} — score ${row.score}`);
    }
    if (last.rows.length === 0) console.log('     (no rows)');
  }

  console.log('\nsummary');
  for (const line of summary) console.log(line);
  console.log(
    `\nslowest median ${slowestMedian.toFixed(2)} ms, slowest single run ${slowestMax.toFixed(2)} ms (budget 200 ms)`,
  );
  await client.end();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

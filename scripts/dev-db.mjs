/* An isolated database for local verification, with no server and no docker.
 *
 * PGlite is PostgreSQL compiled to WASM; pglite-socket exposes it over a TCP
 * socket that speaks the ordinary Postgres protocol, so the API connects with a
 * normal DATABASE_URL and cannot tell the difference. That is what makes the
 * catalogue screenshots honest: the page reads the API, the API reads a real
 * Postgres engine, and nothing reads the data file at runtime.
 *
 * This is a local verification database. It is not shared, not production, and
 * nothing here is deployed.
 *
 *   node scripts/dev-db.mjs [data-dir] [port]
 *
 * Defaults: /tmp/vision-db and 55432. Point the API at it with
 *   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/postgres
 * and DATABASE_POOL_MAX=1: the socket server serves one connection at a
 * time, so the API's default pool of 10 gets the extra connections dropped
 * ("Connection terminated unexpectedly") under any concurrent page load.
 */
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? '/tmp/vision-db';
const port = Number(process.argv[3] ?? 55432);

/* Migration 0011 creates pg_trgm/unaccent; PGlite only loads a contrib
   extension when named here, otherwise the chain stops at 0011. */
const db = await PGlite.create({ dataDir: dir, extensions: { pg_trgm, unaccent } });

// The chain, applied in order, the same way migrate:up does it.
const MIGRATIONS = join(process.cwd(), 'packages/db/migrations');
/* Track what this dev database already applied, so restarting on the same
   data dir does not re-run the whole chain and die on the first CREATE. */
await db.exec(
  'CREATE TABLE IF NOT EXISTS _dev_applied_migrations (file text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
);
const done = new Set(
  (await db.query('SELECT file FROM _dev_applied_migrations')).rows.map((r) => r.file),
);
let applied = 0;
for (const f of readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  if (done.has(f)) continue;
  const sql = readFileSync(join(MIGRATIONS, f), 'utf8');
  const cut = sql.indexOf('-- Down Migration');
  await db.exec(cut === -1 ? sql : sql.slice(0, cut));
  await db.query('INSERT INTO _dev_applied_migrations (file) VALUES ($1)', [f]);
  applied += 1;
}
console.log(`applied ${applied} new migration(s), ${done.size} already present`);
console.log('migrations applied to', dir);

const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' });
await server.start();
console.log(`postgres protocol on 127.0.0.1:${port}`);

const stop = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

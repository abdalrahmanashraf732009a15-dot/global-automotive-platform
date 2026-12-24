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
 */
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? '/tmp/vision-db';
const port = Number(process.argv[3] ?? 55432);

const db = await PGlite.create({ dataDir: dir });

// The chain, applied in order, the same way migrate:up does it.
const MIGRATIONS = join(process.cwd(), 'packages/db/migrations');
for (const f of readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  const sql = readFileSync(join(MIGRATIONS, f), 'utf8');
  const cut = sql.indexOf('-- Down Migration');
  await db.exec(cut === -1 ? sql : sql.slice(0, cut));
}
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

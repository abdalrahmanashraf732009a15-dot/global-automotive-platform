import { migrate } from './migrate.js';
import { createScratchDb } from './scratch-db.js';
import { seed } from './seed.js';
import pg from 'pg';
import { databaseUrl } from './env.js';

/** Used by other packages' test setup. `create` prints one JSON line: { name, url }. `drop <name>` removes it. */
const [cmd, arg] = process.argv.slice(2);
if (cmd === 'create') {
  const db = await createScratchDb(arg ?? 'gap_test');
  await migrate(db.url, 'up');
  await seed(db.url);
  console.log(JSON.stringify({ name: db.name, url: db.url }));
} else if (cmd === 'drop' && arg) {
  const c = new pg.Client({ connectionString: databaseUrl });
  await c.connect();
  await c.query(`DROP DATABASE IF EXISTS "${arg.replace(/[^a-zA-Z0-9_]/g, '')}" WITH (FORCE)`);
  await c.end();
} else {
  console.error('usage: cli-scratch create [prefix] | drop <name>');
  process.exit(2);
}

/* Migration 0007 check on PGlite: PostgreSQL compiled to WASM, in Node, with no
 * server and no docker. It is a real Postgres engine, but it is not a server, so
 * the report says "verified on PGlite (Postgres WASM), not on a server".
 *
 * What it proves:
 *   1. the chain 0001..0007 applies in order;
 *   2. after 0007 both model_year and start_year accept NULL, the unique key
 *      refuses a second year-unknown row per (generation, market), and an
 *      implausible year is refused;
 *   3. a year-unknown row really is storable end to end;
 *   4. 0007's own Down Migration returns the two tables to the byte-for-byte
 *      shape they had before it, on a database with no year-unknown rows.
 *
 *   node scripts/verify-migration-0007.mjs | tee docs/evidence/migration-0007-verify.txt
 */
/* eslint-disable no-console */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const MIGRATIONS = join(process.cwd(), 'packages/db/migrations');
const NEW = '0007_model_year_nullable.sql';
const split = (sql) => {
  const i = sql.indexOf('-- Down Migration');
  return i === -1 ? { up: sql, down: '' } : { up: sql.slice(0, i), down: sql.slice(i) };
};
const files = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const before = files.filter((f) => f < NEW);
const target = readFileSync(join(MIGRATIONS, NEW), 'utf8');
const { up, down } = split(target);
if (!down) throw new Error('0007 has no Down Migration section');
const upOf = (f) => split(readFileSync(join(MIGRATIONS, f), 'utf8')).up;

const shape = async (db) => {
  const cols = await db.query(
    `SELECT table_name, column_name, data_type, is_nullable, column_default
     FROM information_schema.columns
     WHERE table_name IN ('production_years','generations','trims')
     ORDER BY table_name, ordinal_position`,
  );
  const idx = await db.query(
    `SELECT tablename, indexname, indexdef FROM pg_indexes
     WHERE tablename IN ('production_years','generations','trims') ORDER BY indexname`,
  );
  const con = await db.query(
    `SELECT conrelid::regclass::text AS tbl, conname, pg_get_constraintdef(oid) AS def
     FROM pg_constraint WHERE conrelid IN ('production_years'::regclass,'generations'::regclass,'trims'::regclass)
     ORDER BY conname`,
  );
  return JSON.stringify({ cols: cols.rows, idx: idx.rows, con: con.rows }, null, 1);
};

const db = await PGlite.create();
const log = (...a) => console.log(...a);

for (const f of before) await db.exec(upOf(f));
const pre = await shape(db);
log(`applied ${before.length} migrations (0001..${before[before.length - 1].slice(0, 4)})`);
log('schema snapshot before 0007: taken');

await db.exec(up);
log(`applied ${NEW}`);

const nullable = await db.query(
  `SELECT table_name, column_name, is_nullable FROM information_schema.columns
   WHERE (table_name='production_years' AND column_name='model_year')
      OR (table_name='generations' AND column_name='start_year')
      OR (table_name='trims' AND column_name='name')
   ORDER BY table_name`,
);
log('nullability after 0007:', JSON.stringify(nullable.rows));

const idx = await db.query(`SELECT indexdef FROM pg_indexes WHERE indexname='uq_production_year'`);
log('unique key:', idx.rows[0]?.indexdef);

const one = async (sql, p) => (await db.query(sql, p)).rows[0].id;
const mf = await one(`INSERT INTO manufacturers (name, slug) VALUES ('T','t') RETURNING id`);
const br = await one(
  `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1,'T','t') RETURNING id`,
  [mf],
);
const md = await one(
  `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1,'T','t') RETURNING id`,
  [br],
);
const gen = await one(`INSERT INTO generations (model_id, code) VALUES ($1,'g') RETURNING id`, [
  md,
]);
const mk = await one(`INSERT INTO markets (code, name) VALUES ('EG','Egypt') RETURNING id`);
await db.query(`INSERT INTO production_years (generation_id, market_id) VALUES ($1,$2)`, [gen, mk]);
log('a generation with no start_year and a production year with no model_year: inserted');

let dup = 'NOT REFUSED';
try {
  await db.query(`INSERT INTO production_years (generation_id, market_id) VALUES ($1,$2)`, [
    gen,
    mk,
  ]);
} catch (e) {
  dup = `refused (${e.message.split('\n')[0]})`;
}
log('second year-unknown row for the same generation and market:', dup);

let badYear = 'NOT REFUSED';
try {
  await db.query(
    `INSERT INTO production_years (generation_id, market_id, model_year) VALUES ($1,$2,3200)`,
    [gen, mk],
  );
} catch (e) {
  badYear = `refused (${e.message.split('\n')[0]})`;
}
log('an implausible model year 3200:', badYear);

await db.query(`DELETE FROM production_years`);
await db.query(`DELETE FROM generations`);
await db.exec(down);
const post = await shape(db);
log('down migration applied');
log(`schema identical to the pre-0007 shape: ${pre === post ? 'YES' : 'NO'}`);
if (pre !== post) {
  log('--- before ---');
  log(pre);
  log('--- after ---');
  log(post);
  process.exitCode = 1;
}
await db.close();

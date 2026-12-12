/* Migration 0008 check on PGlite: PostgreSQL compiled to WASM, in Node, with no
 * server and no docker. It is a real Postgres engine, but it is not a server, so
 * the report says "verified on PGlite (Postgres WASM), not on a server".
 *
 * What it proves:
 *   1. the chain 0001..0008 applies in order;
 *   2. two different trims in one production year may share a spec block (0003
 *      refused this), and both configurations store;
 *   3. the same car row twice is still refused (one configuration per trim);
 *   4. 0008's own Down Migration returns the schema to the byte-for-byte shape
 *      it had before 0008, on a database with no shared spec block.
 *
 *   node scripts/verify-migration-0008.mjs | tee docs/evidence/migration-0008-verify.txt
 */
/* eslint-disable no-console */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const MIGRATIONS = join(process.cwd(), 'packages/db/migrations');
const NEW = '0008_car_row_uniqueness.sql';
const split = (sql) => {
  const i = sql.indexOf('-- Down Migration');
  return i === -1 ? { up: sql, down: '' } : { up: sql.slice(0, i), down: sql.slice(i) };
};
const files = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const before = files.filter((f) => f < NEW);
const { up, down } = split(readFileSync(join(MIGRATIONS, NEW), 'utf8'));
if (!down) throw new Error('0008 has no Down Migration section');
const upOf = (f) => split(readFileSync(join(MIGRATIONS, f), 'utf8')).up;

const TABLES = "('vehicle_configurations','trims','dimensions')";
const shape = async (db) => {
  const cols = await db.query(
    `SELECT table_name, column_name, data_type, is_nullable, column_default
     FROM information_schema.columns WHERE table_name IN ${TABLES}
     ORDER BY table_name, ordinal_position`,
  );
  const idx = await db.query(
    `SELECT tablename, indexname, indexdef FROM pg_indexes WHERE tablename IN ${TABLES}
     ORDER BY indexname`,
  );
  const con = await db.query(
    `SELECT conrelid::regclass::text AS tbl, conname, pg_get_constraintdef(oid) AS def
     FROM pg_constraint
     WHERE conrelid IN ('vehicle_configurations'::regclass,'trims'::regclass,'dimensions'::regclass)
     ORDER BY conname`,
  );
  const trg = await db.query(
    `SELECT tgrelid::regclass::text AS tbl, tgname FROM pg_trigger
     WHERE NOT tgisinternal
       AND tgrelid IN ('vehicle_configurations'::regclass,'dimensions'::regclass)
     ORDER BY tgname`,
  );
  return JSON.stringify({ cols: cols.rows, idx: idx.rows, con: con.rows, trg: trg.rows }, null, 1);
};

const db = await PGlite.create();
const log = (...a) => console.log(...a);
for (const f of before) await db.exec(upOf(f));
const pre = await shape(db);
log(`applied ${before.length} migrations (0001..${before[before.length - 1].slice(0, 4)})`);
await db.exec(up);
log(`applied ${NEW}`);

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
const py = await one(
  `INSERT INTO production_years (generation_id, market_id, model_year) VALUES ($1,$2,2026) RETURNING id`,
  [gen, mk],
);
const eng = await one(`INSERT INTO engines (engine_code, name) VALUES ('e1','E') RETURNING id`);
const ec = await one(
  `INSERT INTO engine_configurations (engine_id, power_hp) VALUES ($1,160) RETURNING id`,
  [eng],
);
const tx = await one(
  `INSERT INTO transmissions (code, type) VALUES ('t1','automatic') RETURNING id`,
);
const dt = await one(`INSERT INTO drivetrains (code, name) VALUES ('fwd','Front') RETURNING id`);

const comfort = await one(
  `INSERT INTO trims (production_year_id, name) VALUES ($1,'Comfort') RETURNING id`,
  [py],
);
const luxury = await one(
  `INSERT INTO trims (production_year_id, name) VALUES ($1,'Luxury') RETURNING id`,
  [py],
);

const comfortCfg = await one(
  `INSERT INTO vehicle_configurations (trim_id, engine_configuration_id, transmission_id, drivetrain_id)
   VALUES ($1,$2,$3,$4) RETURNING id`,
  [comfort, ec, tx, dt],
);
await db.query(
  `INSERT INTO dimensions (vehicle_configuration_id, length_mm, width_mm) VALUES ($1, 4700, 1900)`,
  [comfortCfg],
);

let shared = 'REFUSED';
try {
  const luxuryCfg = await one(
    `INSERT INTO vehicle_configurations (trim_id, engine_configuration_id, transmission_id, drivetrain_id)
     VALUES ($1,$2,$3,$4) RETURNING id`,
    [luxury, ec, tx, dt],
  );
  await db.query(
    `INSERT INTO dimensions (vehicle_configuration_id, length_mm, width_mm) VALUES ($1, 4700, 1900)`,
    [luxuryCfg],
  );
  shared = 'allowed (two trims share one spec block)';
} catch (e) {
  shared = `refused (${e.message.split('\n')[0]})`;
}
log('two different trims sharing a spec block:', shared);

let dup = 'NOT REFUSED';
try {
  await db.query(
    `INSERT INTO vehicle_configurations (trim_id, engine_configuration_id, transmission_id, drivetrain_id)
     VALUES ($1,$2,$3,$4)`,
    [comfort, ec, tx, dt],
  );
} catch (e) {
  dup = `refused (${e.message.split('\n')[0]})`;
}
log('the same car row twice:', dup);

await db.query(`DELETE FROM dimensions`);
await db.query(`DELETE FROM vehicle_configurations`);
await db.exec(down);
const post = await shape(db);
log('down migration applied');
log(`schema identical to the pre-0008 shape: ${pre === post ? 'YES' : 'NO'}`);
if (pre !== post) {
  log('--- before ---');
  log(pre);
  log('--- after ---');
  log(post);
  process.exitCode = 1;
}
await db.close();

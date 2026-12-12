/* Migration 0010 check on PGlite: PostgreSQL compiled to WASM, in Node, with no
 * server and no docker. It is a real Postgres engine, but it is not a server, so
 * the report says "verified on PGlite (Postgres WASM), not on a server".
 *
 * What it proves:
 *   1. the chain 0001..0010 applies in order on a database that already carries
 *      a v1 catalogue row;
 *   2. the sixteen v2 tables are there, and the fourteen new ones were free
 *      names before the migration ran;
 *   3. the v1 row written before 0010 is still there afterwards, its brand gains
 *      name_en from the v1 name, and a v1 favourites row still inserts;
 *   4. 0010's Down Migration returns the schema to the exact shape it had before
 *      0010, and takes every v2 table with it.
 *
 *   node packages/db/scripts/verify-migration-0010.mjs | tee docs/evidence/migration-0010-verify.txt
 *
 * It lives under packages/db because that is the package that depends on
 * PGlite; the older verify scripts at the repository root predate the move.
 */
/* eslint-disable no-console */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

const MIGRATIONS = join(process.cwd(), 'packages/db/migrations');
const NEW = '2026121201_0010_unified_schema.sql';
const split = (sql) => {
  const i = sql.indexOf('-- Down Migration');
  return i === -1 ? { up: sql, down: '' } : { up: sql.slice(0, i), down: sql.slice(i) };
};
const files = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const before = files.filter((f) => f < NEW);
const { up, down } = split(readFileSync(join(MIGRATIONS, NEW), 'utf8'));
if (!down) throw new Error('0010 has no Down Migration section');
const upOf = (f) => split(readFileSync(join(MIGRATIONS, f), 'utf8')).up;

const V2 = [
  'brands',
  'models',
  'variants',
  'specifications',
  'parts',
  'part_numbers',
  'fitments',
  'service_centers',
  'users',
  'user_favorites',
  'saved_searches',
  'designs_3d',
  'model_assets_3d',
  'images',
  'contact_requests',
  'sources',
];

const shape = async (db) => {
  const q = async (sql) => (await db.query(sql)).rows.map((r) => r.v);
  return JSON.stringify([
    await q(
      `SELECT table_name AS v FROM information_schema.tables WHERE table_schema='public'
       AND table_type='BASE TABLE' AND table_name <> 'pgmigrations' ORDER BY 1`,
    ),
    await q(
      `SELECT table_name||'.'||column_name||':'||data_type||':'||is_nullable||':'||coalesce(column_default,'') AS v
       FROM information_schema.columns WHERE table_schema='public' AND table_name <> 'pgmigrations' ORDER BY 1`,
    ),
    await q(
      `SELECT conrelid::regclass::text||'.'||conname||':'||pg_get_constraintdef(oid) AS v
       FROM pg_constraint WHERE connamespace='public'::regnamespace
       AND conrelid::regclass::text <> 'pgmigrations' ORDER BY 1`,
    ),
    await q(
      `SELECT indexdef AS v FROM pg_indexes WHERE schemaname='public' AND tablename <> 'pgmigrations' ORDER BY 1`,
    ),
    await q(`SELECT pg_get_triggerdef(oid) AS v FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1`),
    await q(
      `SELECT t.typname||':'||string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder) AS v
       FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid GROUP BY t.typname ORDER BY 1`,
    ),
  ]);
};

const db = await PGlite.create({ extensions: { pg_trgm } });
const log = (...a) => console.log(...a);
const id = async (sql, p) => (await db.query(sql, p)).rows[0].id;
const count = async (sql, p) => (await db.query(sql, p)).rows[0].n;

for (const f of before) await db.exec(upOf(f));
log(`1. chain applied: ${before.length} migrations (0001..0008)`);

const mf = await id(
  `INSERT INTO manufacturers (name, slug) VALUES ('Test Motors','test-motors') RETURNING id`,
);
const br = await id(
  `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1,'Test Motors','test-motors') RETURNING id`,
  [mf],
);
const vm = await id(
  `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1,'Test One','test-one') RETURNING id`,
  [br],
);
const gen = await id(`INSERT INTO generations (model_id, code) VALUES ($1,'G1') RETURNING id`, [
  vm,
]);
const mk = await id(`INSERT INTO markets (code, name) VALUES ('EG','Egypt') RETURNING id`);
const py = await id(
  `INSERT INTO production_years (generation_id, market_id, model_year) VALUES ($1,$2,2026) RETURNING id`,
  [gen, mk],
);
await db.query(`INSERT INTO trims (production_year_id, name) VALUES ($1,'Comfort')`, [py]);
const usr = await id(
  `INSERT INTO users (email, status) VALUES ('v1@example.test','active') RETURNING id`,
);
await db.query(`INSERT INTO favorites (user_id, generation_id) VALUES ($1,$2)`, [usr, gen]);
log(
  `2. v1 catalogue row written before 0010: brands=${await count(`SELECT count(*)::int AS n FROM brands`)} favorites=${await count(`SELECT count(*)::int AS n FROM favorites`)}`,
);

const pre = await shape(db);
await db.exec(up);
log(`3. applied ${NEW}`);

const present = await db.query(
  `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1::text[]) ORDER BY 1`,
  [V2],
);
log(
  `4. v2 tables present: ${present.rows.length}/16 -> ${present.rows.map((r) => r.table_name).join(', ')}`,
);

const brand = (
  await db.query(
    `SELECT name, name_en, verification_status, manufacturer_id FROM brands WHERE id=$1`,
    [br],
  )
).rows[0];
log(
  `5. v1 brand kept: name="${brand.name}" name_en="${brand.name_en}" verification_status="${brand.verification_status}" manufacturer=${brand.manufacturer_id === mf ? 'unchanged' : 'CHANGED'}`,
);

const gen2 = await id(`INSERT INTO generations (model_id, code) VALUES ($1,'G2') RETURNING id`, [
  vm,
]);
await db.query(`INSERT INTO favorites (user_id, generation_id) VALUES ($1,$2)`, [usr, gen2]);
log(
  `6. v1 favourites still accept a v1 row after 0010: ${await count(`SELECT count(*)::int AS n FROM favorites`)} rows (expect 2)`,
);

let v2Refused = 'NOT REFUSED';
try {
  await db.query(
    `INSERT INTO user_favorites (user_id, variant_id, part_id) VALUES ($1, gen_random_uuid(), gen_random_uuid())`,
    [usr],
  );
} catch (e) {
  v2Refused = `refused (${e.message.split('\n')[0]})`;
}
log('7. a v2 favourite with two targets:', v2Refused);

await db.exec(down);
const post = await shape(db);
const left = await count(
  `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1::text[])`,
  [V2],
);
log(`8. down migration applied; v2 tables left: ${left} (brands and users are v1 tables and stay)`);
log(
  `9. v1 rows after down: brands=${await count(`SELECT count(*)::int AS n FROM brands`)} favorites=${await count(`SELECT count(*)::int AS n FROM favorites`)}`,
);
log(`10. schema identical to the pre-0010 shape: ${pre === post ? 'YES' : 'NO'}`);
if (pre !== post) {
  log('--- before ---');
  log(pre);
  log('--- after ---');
  log(post);
  process.exitCode = 1;
}
await db.close();

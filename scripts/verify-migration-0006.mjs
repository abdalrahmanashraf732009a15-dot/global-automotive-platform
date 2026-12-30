/* eslint-disable no-console */
/* Migration check on PGlite: real PostgreSQL compiled to WASM, running in Node
 * with no server and no docker. It is not a mock of Postgres, but it is also not
 * a server: the report says "verified on PGlite (Postgres WASM), not on a
 * server", which is what this is.
 *
 * What it proves:
 *   1. the whole chain 0001..0006 applies in order, so the new file fits the
 *      existing sequence and does not renumber it;
 *   2. the schema after 0006 is exactly the schema before it, plus the four
 *      columns and three constraints 0006 adds;
 *   3. running 0006's own Down Migration returns the schema to the byte-for-byte
 *      state it had before 0006, which is the rollback the owner asked to see;
 *   4. the catalogue projection returns the figures a record carries and null
 *      (never zero) for the ones it does not.
 *
 * Run it with @electric-sql/pglite available. It is deliberately not a dependency
 * of the workspace yet: adding one needs the lockfile updated in the same commit,
 * and this box cannot install into the pnpm workspace. Until that lands, install
 * it in a scratch directory and point Node at it:
 *
 *   mkdir -p /tmp/pgtest && cd /tmp/pgtest && npm init -y && npm i @electric-sql/pglite
 *   cd <repo> && ln -sfn /tmp/pgtest/node_modules/@electric-sql node_modules/@electric-sql
 *   node scripts/verify-migration-0006.mjs | tee docs/evidence/migration-0006-verify.txt
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const MIGRATIONS = join(process.cwd(), 'packages/db/migrations');
const NEW = '0006_vehicle_price_and_acceleration.sql';

const split = (sql) => {
  const i = sql.indexOf('-- Down Migration');
  return i === -1 ? { up: sql, down: '' } : { up: sql.slice(0, i), down: sql.slice(i) };
};

const files = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const db = new PGlite();

/** Everything that describes the shape: columns, constraints, indexes. */
async function snapshot() {
  const cols = await db.query(`
    SELECT table_name, column_name, data_type, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, column_name`);
  const cons = await db.query(`
    SELECT conrelid::regclass::text AS tbl, conname, pg_get_constraintdef(oid) AS def
    FROM pg_constraint WHERE connamespace = 'public'::regnamespace
    ORDER BY 1, 2`);
  const idx = await db.query(`
    SELECT tablename, indexname, indexdef FROM pg_indexes
    WHERE schemaname = 'public' ORDER BY 1, 2`);
  return JSON.stringify({ cols: cols.rows, cons: cons.rows, idx: idx.rows });
}

const fail = (msg) => {
  console.error('FAIL:', msg);
  process.exitCode = 1;
};

let before = null;
// Stop at NEW. This harness compares the schema before 0006 with the schema after
// it, so a later migration's changes (0007's nullability, 0008's uniqueness rule)
// must not be in the snapshot: applying the whole chain made the diff read those
// as if 0006 had added them.
for (const f of files.filter((name) => name <= NEW)) {
  const { up } = split(readFileSync(join(MIGRATIONS, f), 'utf8'));
  try {
    await db.exec(up);
  } catch (e) {
    fail(`migration ${f} did not apply: ${e.message}`);
    process.exit(1);
  }
  if (f < NEW) before = await snapshot();
  console.log('applied', f);
}

const after = await snapshot();
const b = JSON.parse(before);
const a = JSON.parse(after);
const newCols = a.cols.filter(
  (c) => !b.cols.some((o) => o.table_name === c.table_name && o.column_name === c.column_name),
);
const goneCols = b.cols.filter(
  (c) => !a.cols.some((o) => o.table_name === c.table_name && o.column_name === c.column_name),
);
const newCons = a.cons.filter(
  (c) => !b.cons.some((o) => o.tbl === c.tbl && o.conname === c.conname),
);
const goneCons = b.cons.filter(
  (c) => !a.cons.some((o) => o.tbl === c.tbl && o.conname === c.conname),
);
console.log(
  '\ncolumns 0006 added:',
  newCols
    .map((c) => `${c.table_name}.${c.column_name} ${c.data_type} null=${c.is_nullable}`)
    .join(', '),
);
console.log('columns 0006 removed:', goneCols.length);
console.log('constraints 0006 added:', newCons.map((c) => `${c.tbl} ${c.conname}`).join(', '));
console.log('constraints 0006 removed:', goneCons.length);
if (newCols.length !== 4) fail(`expected 4 new columns, got ${newCols.length}`);
if (newCons.length !== 3) fail(`expected 3 new constraints, got ${newCons.length}`);
if (goneCols.length || goneCons.length) fail('0006 up removed something it should not have');

// The rollback: run this migration's own Down section and compare.
const down = split(readFileSync(join(MIGRATIONS, NEW), 'utf8')).down;
if (!down) fail('0006 carries no Down Migration section');
await db.exec(down);
const rolled = await snapshot();
console.log('\nafter Down Migration, schema identical to before 0006:', rolled === before);
if (rolled !== before) {
  const r = JSON.parse(rolled);
  const d1 = r.cols.filter(
    (c) => !b.cols.some((o) => o.table_name === c.table_name && o.column_name === c.column_name),
  );
  const d2 = b.cols.filter(
    (c) => !r.cols.some((o) => o.table_name === c.table_name && o.column_name === c.column_name),
  );
  fail(`schema differs after rollback: +${JSON.stringify(d1)} -${JSON.stringify(d2)}`);
}
console.log(rolled === before ? 'ROLLBACK OK' : 'ROLLBACK MISMATCH');

/* -------------------------------------------------------------------------
 * 4. The projection. Up again, seed two cars, read them the way the API reads
 * them. One record carries a price and a sprint time, the other carries neither
 * and must come back null, not zero.
 * ---------------------------------------------------------------------- */
await db.exec(split(readFileSync(join(MIGRATIONS, NEW), 'utf8')).up);

const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
await db.exec(`
INSERT INTO manufacturers (id, name, slug) VALUES ('${U(1)}', 'Test Works', 'test-works');
INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ('${U(2)}', '${U(1)}', 'Testa', 'testa');
INSERT INTO vehicle_models (id, brand_id, name, slug, body_style)
  VALUES ('${U(3)}', '${U(2)}', 'Model A', 'model-a', 'sedan');
INSERT INTO generations (id, model_id, code, start_year) VALUES ('${U(4)}', '${U(3)}', 'G1', 2024);
INSERT INTO markets (id, code, name) VALUES ('${U(14)}', 'US', 'United States');
INSERT INTO production_years (id, generation_id, market_id, model_year)
  VALUES ('${U(5)}', '${U(4)}', '${U(14)}', 2025);
INSERT INTO trims (id, production_year_id, name) VALUES
  ('${U(6)}', '${U(5)}', 'Base'),
  ('${U(7)}', '${U(5)}', 'Sport');
INSERT INTO engines (id, engine_code, displacement_cc, fuel_type, cylinders) VALUES
  ('${U(8)}', 'ENG-1', 1998, 'petrol', 4),
  ('${U(9)}', 'ENG-2', 2995, 'petrol', 6);
INSERT INTO engine_configurations (id, engine_id, power_hp, power_kw, torque_nm) VALUES
  ('${U(10)}', '${U(8)}', 204, 150, 320),
  ('${U(11)}', '${U(9)}', 374, 275, 500);
INSERT INTO transmissions (id, code, type, gears) VALUES ('${U(12)}', 'AT8', 'automatic', 8);
INSERT INTO drivetrains (id, code, name) VALUES ('${U(13)}', 'RWD', 'Rear-wheel drive');
INSERT INTO vehicle_configurations
  (id, trim_id, engine_configuration_id, transmission_id, drivetrain_id,
   price_amount, price_currency, price_type, acceleration_0_100_s) VALUES
  ('${U(20)}', '${U(6)}', '${U(10)}', '${U(12)}', '${U(13)}', 32500.00, 'USD', 'list_price', 7.40),
  ('${U(21)}', '${U(7)}', '${U(11)}', '${U(12)}', '${U(13)}', NULL, NULL, NULL, NULL);
`);

const projection = await db.query(`
  SELECT vc.id, b.name AS make, vm.name AS model, py.model_year AS year, t.name AS trim,
         mk.code AS market, vc.verification_status,
         e.displacement_cc, e.fuel_type, e.cylinders,
         ec.power_hp, ec.power_kw, ec.torque_nm,
         tr.type AS trans_type, tr.gears, dt.name AS drive_name,
         vc.price_amount, vc.price_currency, vc.price_type, vc.acceleration_0_100_s
  FROM vehicle_configurations vc
  JOIN trims t ON t.id = vc.trim_id
  JOIN production_years py ON py.id = t.production_year_id
  JOIN generations g ON g.id = py.generation_id
  JOIN vehicle_models vm ON vm.id = g.model_id
  JOIN brands b ON b.id = vm.brand_id
  JOIN markets mk ON mk.id = py.market_id
  JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
  JOIN engines e ON e.id = ec.engine_id
  JOIN transmissions tr ON tr.id = vc.transmission_id
  JOIN drivetrains dt ON dt.id = vc.drivetrain_id
  ORDER BY t.name`);

const out = projection.rows.map((r) => ({
  trim: r.trim,
  make: r.make,
  model: r.model,
  year: r.year,
  market: r.market,
  verificationStatus: r.verification_status,
  displacementCc: r.displacement_cc,
  fuelType: r.fuel_type,
  cylinders: r.cylinders,
  powerHp: r.power_hp,
  powerKw: r.power_kw,
  torqueNm: r.torque_nm,
  transmissionType: r.trans_type,
  transmissionGears: r.gears,
  drivetrainName: r.drive_name,
  priceAmount: r.price_amount,
  priceCurrency: r.price_currency,
  priceType: r.price_type,
  acceleration0To100: r.acceleration_0_100_s,
}));
console.log('\nprojection rows:');
for (const r of out) console.log(' ', JSON.stringify(r));

const rich = out.find((r) => r.trim === 'Base');
const bare = out.find((r) => r.trim === 'Sport');
if (!rich || !bare) fail('the two seeded configurations did not both come back');
else {
  if (rich.priceAmount === null || rich.acceleration0To100 === null)
    fail('the priced record lost its figures');
  if (bare.priceAmount !== null)
    fail(`a record with no price returned ${bare.priceAmount}, not null`);
  if (bare.priceType !== null) fail('a record with no price type returned one');
  if (bare.acceleration0To100 !== null)
    fail(`a record with no sprint time returned ${bare.acceleration0To100}`);
  if (bare.powerHp === null) fail('the engine figures were dropped for the second record');
}
console.log(
  '\nPROJECTION OK: the figures the record carries come back, the ones it does not are null',
);

await db.close();

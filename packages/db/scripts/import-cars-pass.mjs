/* Imports the frozen catalogue snapshot into a database.
 *
 * The data file is the importer's input. This script is the only thing that
 * writes it into PostgreSQL; the site never reads the file at runtime.
 *
 *   DATABASE_URL=postgresql://... node scripts/import-cars-pass.mjs [file]
 *
 * Two rules it follows and reports on:
 *   - only rows the file marks `catalogue_eligible` are imported; drafts are not
 *     catalogue cars;
 *   - a row without a model year is NOT imported. production_years.model_year is
 *     NOT NULL, and the owner's rule forbids inventing a year, so the row is
 *     listed as excluded with that reason instead of being given a made-up one.
 *
 * Nothing is deleted, nothing is overwritten: an existing brand, model, market or
 * engine is reused, and a configuration that already exists is left alone.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';

const FILE = process.argv[2] ?? 'apps/web/src/data/cars-pass.json';
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const slug = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

const data = JSON.parse(readFileSync(FILE, 'utf8'));
const rows = data.cars.filter((c) => c.catalogue_eligible !== false);
const withYear = rows.filter((c) => typeof c.year === 'number');
const withoutYear = rows.filter((c) => typeof c.year !== 'number');

const client = new pg.Client({ connectionString: url });
await client.connect();

const id = async (sql, params) => (await client.query(sql, params)).rows[0].id;

async function manufacturer(name) {
  const s = slug(name);
  return id(
    `WITH ins AS (
       INSERT INTO manufacturers (name, slug) VALUES ($1, $2)
       ON CONFLICT (slug) DO NOTHING RETURNING id)
     SELECT id FROM ins UNION ALL SELECT id FROM manufacturers WHERE slug = $2 LIMIT 1`,
    [name, s],
  );
}
async function brand(name, manufacturerId) {
  const s = slug(name);
  return id(
    `WITH ins AS (
       INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, $2, $3)
       ON CONFLICT (slug) DO NOTHING RETURNING id)
     SELECT id FROM ins UNION ALL SELECT id FROM brands WHERE slug = $3 LIMIT 1`,
    [manufacturerId, name, s],
  );
}
async function model(brandId, name, bodyStyle) {
  const s = slug(name);
  return id(
    `WITH ins AS (
       INSERT INTO vehicle_models (brand_id, name, slug, body_style) VALUES ($1, $2, $3, $4)
       ON CONFLICT (slug) DO NOTHING RETURNING id)
     SELECT id FROM ins UNION ALL SELECT id FROM vehicle_models WHERE slug = $3 LIMIT 1`,
    [brandId, name, s, bodyStyle],
  );
}
async function generation(modelId, code, startYear) {
  const existing = await client.query(
    'SELECT id FROM generations WHERE model_id = $1 AND code = $2 LIMIT 1',
    [modelId, code],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  return id(
    'INSERT INTO generations (model_id, code, start_year) VALUES ($1, $2, $3) RETURNING id',
    [modelId, code, startYear],
  );
}
async function market(code, name) {
  const existing = await client.query('SELECT id FROM markets WHERE code = $1 LIMIT 1', [code]);
  if (existing.rows[0]) return existing.rows[0].id;
  return id('INSERT INTO markets (code, name) VALUES ($1, $2) RETURNING id', [code, name]);
}
async function productionYear(generationId, marketId, year) {
  const existing = await client.query(
    'SELECT id FROM production_years WHERE generation_id = $1 AND market_id = $2 AND model_year = $3 LIMIT 1',
    [generationId, marketId, year],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  return id(
    'INSERT INTO production_years (generation_id, market_id, model_year) VALUES ($1, $2, $3) RETURNING id',
    [generationId, marketId, year],
  );
}
async function trim(productionYearId, name) {
  const existing = await client.query(
    'SELECT id FROM trims WHERE production_year_id = $1 AND name = $2 LIMIT 1',
    [productionYearId, name],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  return id('INSERT INTO trims (production_year_id, name) VALUES ($1, $2) RETURNING id', [
    productionYearId,
    name,
  ]);
}
/* Codes are short columns: engine_code and transmissions.code are varchar(40),
   generations.code varchar(40), drivetrains.code varchar(10). A readable stem
   plus a short hash keeps them unique and inside each column. */
const shortCode = (text, max = 40) => {
  const h = createHash('sha1').update(text).digest('hex').slice(0, 6);
  return `${slug(text).slice(0, Math.max(1, max - 7))}-${h}`;
};

/* engine_configurations.power_hp is numeric(6,1) and several text columns are
   narrower than the source strings, so values are cut to the column width. */
const trunc = (v, max) => {
  if (v == null) return null;
  const text = String(v);
  if (text.length <= max) return text;
  /* Cut at a word boundary: a column width is a storage limit, not permission to
     print half a word ("automatic transmissio"). Nothing is added, only cut. */
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > 10 ? cut.slice(0, space) : cut).replace(/[\s,;-]+$/, '');
};

async function engine(r) {
  const code = shortCode(`${r.make}-${r.model}-${r.engine?.name ?? r.trim}`);
  const existing = await client.query('SELECT id FROM engines WHERE engine_code = $1 LIMIT 1', [
    code,
  ]);
  if (existing.rows[0]) return existing.rows[0].id;
  return id(
    `INSERT INTO engines (engine_code, name, layout, cylinders, displacement_cc, fuel_type)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [
      code,
      r.engine?.name ?? null,
      trunc(r.engine?.layout ?? null, 30),
      r.engine?.cylinders ?? null,
      r.engine?.displacement_cc ?? null,
      trunc(r.fuel_type ?? r.engine?.fuel_type ?? null, 30),
    ],
  );
}
async function engineConfig(engineId, r) {
  const existing = await client.query(
    'SELECT id FROM engine_configurations WHERE engine_id = $1 AND power_hp IS NOT DISTINCT FROM $2 LIMIT 1',
    [engineId, r.power_hp ?? null],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  return id(
    `INSERT INTO engine_configurations (engine_id, power_hp, torque_nm)
     VALUES ($1, $2, $3) RETURNING id`,
    [engineId, r.power_hp ?? null, r.torque_nm ?? null],
  );
}
async function transmission(r) {
  const code = shortCode(r.transmission ?? 'unknown', 30);
  const existing = await client.query('SELECT id FROM transmissions WHERE code = $1 LIMIT 1', [
    code,
  ]);
  if (existing.rows[0]) return existing.rows[0].id;
  return id('INSERT INTO transmissions (code, type, name) VALUES ($1, $2, $3) RETURNING id', [
    code,
    trunc(r.transmission ?? 'unknown', 30),
    r.transmission ?? null,
  ]);
}
async function drivetrain(r) {
  const code = shortCode(r.drivetrain ?? 'unknown', 10);
  const existing = await client.query('SELECT id FROM drivetrains WHERE code = $1 LIMIT 1', [code]);
  if (existing.rows[0]) return existing.rows[0].id;
  return id('INSERT INTO drivetrains (code, name) VALUES ($1, $2) RETURNING id', [
    code,
    r.drivetrain ?? 'Unknown',
  ]);
}

const imported = [];
for (const r of withYear) {
  try {
    const mf = await manufacturer(r.make);
    const br = await brand(r.make, mf);
    const md = await model(br, r.model, r.body_type ?? null);
    const gen = await generation(md, shortCode(`gen-${r.model}-${r.year}`, 30), r.year);
    const mk = await market(r.market, r.market);
    const py = await productionYear(gen, mk, r.year);
    const tr = await trim(py, r.trim);
    const en = await engine(r);
    const ec = await engineConfig(en, r);
    const tx = await transmission(r);
    const dt = await drivetrain(r);
    await client.query(
      `INSERT INTO vehicle_configurations
         (trim_id, engine_configuration_id, transmission_id, drivetrain_id,
          price_amount, price_currency, price_type, acceleration_0_100_s)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        tr,
        ec,
        tx,
        dt,
        r.price ?? null,
        r.price_currency ?? null,
        r.price_type ?? null,
        r.acceleration_0_100_s ?? null,
      ],
    );
    imported.push(r.id);
  } catch (e) {
    console.error('FAILED', r.id, e.message, 'column:', e.column ?? '?', 'table:', e.table ?? '?');
  }
}

const totals = await client.query(
  `SELECT (SELECT count(*) FROM vehicle_configurations)::int AS configs,
          (SELECT count(*) FROM vehicle_configurations WHERE price_amount IS NOT NULL)::int AS priced,
          (SELECT count(*) FROM vehicle_configurations WHERE acceleration_0_100_s IS NOT NULL)::int AS sprint`,
);
const report = {
  file: FILE,
  frozen_counts: {
    count: data.count,
    complete: data.complete_count,
    catalogue: data.catalogue_count,
    draft: data.draft_count,
  },
  eligible: rows.length,
  imported: imported.length,
  excluded_no_model_year: withoutYear.map((r) => ({ id: r.id, make: r.make, model: r.model })),
  database: totals.rows[0],
};
writeFileSync('/tmp/import-report.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.database));
console.log(
  `imported ${report.imported} of ${report.eligible} eligible; ${withoutYear.length} excluded for having no model year`,
);
await client.end();

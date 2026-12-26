/**
 * The 39 BMW rows the public baseline answers with, in an isolated database.
 *
 * The baseline was observed on the deployed app: "بي ام دبليو" (spaces) answers 39 vehicles
 * across four pages (12+12+12+3) on the web pages and in the API, and "بي-ام-دبليو" (hyphens)
 * answers nothing. The ids are that public set, frozen in apps/web/e2e/fixtures/bmw-39-ids.json
 * so the tests assert the exact set rather than a count.
 *
 * Only the minimum the search reads is written: a market, a manufacturer, the brand, one model,
 * a generation, a production year, a trim per row, one transmission, one drivetrain, and the
 * Arabic name of the brand as a translation row. Nothing is copied from a database - no dump, no
 * production connection, no personal data - and the rows exist only in the database DATABASE_URL
 * points at. Re-running is a no-op.
 *
 *   node tools/ci/seed-search-hyphen-fixture.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const fixture = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('../../apps/web/e2e/fixtures/bmw-39-ids.json', import.meta.url)),
    'utf8',
  ),
);

const ID = {
  manufacturer: 'b0000000-0000-4000-8000-000000000001',
  brand: 'b0000000-0000-4000-8000-000000000002',
  model: 'b0000000-0000-4000-8000-000000000003',
  generation: 'b0000000-0000-4000-8000-000000000004',
  year: 'b0000000-0000-4000-8000-000000000005',
  transmission: 'b0000000-0000-4000-8000-000000000006',
  drivetrain: 'b0000000-0000-4000-8000-000000000007',
  translation: 'b0000000-0000-4000-8000-000000000008',
  mercedesManufacturer: 'b0000000-0000-4000-8000-000000000011',
  mercedesBrand: 'b0000000-0000-4000-8000-000000000012',
  mercedesModel: 'b0000000-0000-4000-8000-000000000013',
  mercedesGeneration: 'b0000000-0000-4000-8000-000000000014',
  mercedesYear: 'b0000000-0000-4000-8000-000000000015',
  mercedesTrim: 'b0000000-0000-4000-8000-000000000016',
  mercedesConfiguration: 'b0000000-0000-4000-8000-000000000017',
};

/**
 * A Latin hyphen that must keep working: Mercedes-Benz is the control beside the Arabic case.
 * A query for it has to answer this one row before and after the fix, so "everything returns
 * nothing on the wrong fixture" cannot pass for a fix.
 */
const MERCEDES_ID = ID.mercedesConfiguration;

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
  await client.query('BEGIN');

  const market = await client.query(`SELECT id FROM markets WHERE code = 'AE'`);
  let marketId = market.rows[0]?.id;
  if (!marketId) {
    const created = await client.query(
      `INSERT INTO markets (code, name) VALUES ('AE','United Arab Emirates') RETURNING id`,
    );
    marketId = created.rows[0].id;
  }

  await client.query(
    `INSERT INTO manufacturers (id, name, slug) VALUES ($1,'BMW AG','hyphen-bmw-ag')
     ON CONFLICT (id) DO NOTHING`,
    [ID.manufacturer],
  );
  await client.query(
    `INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,'BMW','hyphen-bmw')
     ON CONFLICT (id) DO NOTHING`,
    [ID.brand, ID.manufacturer],
  );
  await client.query(
    `INSERT INTO vehicle_models (id, brand_id, name, slug, status)
     VALUES ($1,$2,'BMW 1 Series','hyphen-bmw-1-series','published') ON CONFLICT (id) DO NOTHING`,
    [ID.model, ID.brand],
  );
  await client.query(
    `INSERT INTO generations (id, model_id, code) VALUES ($1,$2,'HYPHEN') ON CONFLICT (id) DO NOTHING`,
    [ID.generation, ID.model],
  );
  await client.query(
    `INSERT INTO production_years (id, generation_id, market_id, model_id, model_year)
     VALUES ($1,$2,$3,$4,2026) ON CONFLICT (id) DO NOTHING`,
    [ID.year, ID.generation, marketId, ID.model],
  );
  await client.query(
    `INSERT INTO transmissions (id, code, type) VALUES ($1,'HYPHEN-CVT','automatic')
     ON CONFLICT (id) DO NOTHING`,
    [ID.transmission],
  );
  await client.query(
    `INSERT INTO drivetrains (id, code, name) VALUES ($1,'HYPHEN-AWD','All-wheel drive')
     ON CONFLICT (id) DO NOTHING`,
    [ID.drivetrain],
  );
  await client.query(
    `INSERT INTO translations (id, entity_type, entity_id, field, locale_code, value)
     VALUES ($1,'brand',$2,'name','ar',$3) ON CONFLICT (id) DO NOTHING`,
    [ID.translation, ID.brand, fixture.querySpaced],
  );

  for (const [index, configuration] of fixture.ids.entries()) {
    const trim = `b0000000-0000-4000-9000-${String(index + 1).padStart(12, '0')}`;
    await client.query(
      `INSERT INTO trims (id, production_year_id, name) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`,
      [trim, ID.year, `320i ${index + 1}`],
    );
    await client.query(
      `INSERT INTO vehicle_configurations (id, trim_id, transmission_id, drivetrain_id)
       VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
      [configuration, trim, ID.transmission, ID.drivetrain],
    );
  }

  await client.query(
    `INSERT INTO manufacturers (id, name, slug) VALUES ($1,'Mercedes-Benz AG','hyphen-mercedes-ag')
     ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesManufacturer],
  );
  await client.query(
    `INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,'Mercedes-Benz','hyphen-mercedes')
     ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesBrand, ID.mercedesManufacturer],
  );
  await client.query(
    `INSERT INTO vehicle_models (id, brand_id, name, slug, status)
     VALUES ($1,$2,'C-Class','hyphen-c-class','published') ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesModel, ID.mercedesBrand],
  );
  await client.query(
    `INSERT INTO generations (id, model_id, code) VALUES ($1,$2,'HYPHEN-MB') ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesGeneration, ID.mercedesModel],
  );
  await client.query(
    `INSERT INTO production_years (id, generation_id, market_id, model_id, model_year)
     VALUES ($1,$2,$3,$4,2026) ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesYear, ID.mercedesGeneration, marketId, ID.mercedesModel],
  );
  await client.query(
    `INSERT INTO trims (id, production_year_id, name) VALUES ($1,$2,'C 200') ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesTrim, ID.mercedesYear],
  );
  await client.query(
    `INSERT INTO vehicle_configurations (id, trim_id, transmission_id, drivetrain_id)
     VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
    [MERCEDES_ID, ID.mercedesTrim, ID.transmission, ID.drivetrain],
  );

  await client.query('COMMIT');
  console.log(
    `search hyphen fixture: ${fixture.ids.length} BMW rows and 1 Mercedes-Benz control in place`,
  );
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}

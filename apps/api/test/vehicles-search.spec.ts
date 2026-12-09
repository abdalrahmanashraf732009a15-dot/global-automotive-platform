import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, pool } from './helpers';

/**
 * Phase 5: the catalogue query. The seed holds five cars in two markets, which is enough
 * to pin every rule: what a query narrows, what a filter narrows, what the default order
 * is, how pages behave, and what the filter controls are allowed to offer.
 */
describe('catalogue search, filters and facets', () => {
  let app: INestApplication;
  let db: Pool;
  beforeAll(async () => {
    app = await createApp();
    db = pool();
  });
  afterAll(async () => {
    await db.end();
    await app.close();
  });
  const get = (path: string) => request(app.getHttpServer()).get(path);

  it('returns every car alphabetically by default', async () => {
    const res = await get('/vehicles').expect(200);
    expect(res.body.total).toBe(5);
    expect(res.body.sort).toBe('alphabetical');
    const makes = res.body.items.map((v: { make: string }) => v.make);
    expect(makes).toEqual(['Ford', 'Honda', 'Honda', 'Mazda', 'Toyota']);
  });

  it('matches a brand, a model, and several words that must all match', async () => {
    expect((await get('/vehicles?q=honda').expect(200)).body.total).toBe(2);
    expect((await get('/vehicles?q=civic').expect(200)).body.total).toBe(1);
    const both = (await get('/vehicles?q=honda%20civic').expect(200)).body;
    expect(both.total).toBe(1);
    expect(both.items[0].model).toBe('Civic Type R');
    // two words inside one model name still narrow to that model
    expect((await get('/vehicles?q=type%20r').expect(200)).body.total).toBe(1);
    // a word nothing matches is an empty result, not a fallback to everything
    const none = (await get('/vehicles?q=zzzznothing').expect(200)).body;
    expect(none.total).toBe(0);
    expect(none.items).toEqual([]);
  });

  it('orders by relevance only with a query, and keeps alphabetical without one', async () => {
    const relevant = (await get('/vehicles?q=honda&sort=relevance').expect(200)).body;
    expect(relevant.sort).toBe('relevance');
    expect(relevant.items[0].make).toBe('Honda');
    // relevance without a query is not a different order, it is no order at all
    const noQuery = (await get('/vehicles?sort=relevance').expect(200)).body;
    expect(noQuery.sort).toBe('alphabetical');
    expect(noQuery.items.map((v: { make: string }) => v.make)).toEqual([
      'Ford',
      'Honda',
      'Honda',
      'Mazda',
      'Toyota',
    ]);
  });

  it('filters by market, body style, fuel, transmission, drivetrain and year', async () => {
    expect((await get('/vehicles?market=EU').expect(200)).body.items[0].model).toBe('Mustang');
    expect((await get('/vehicles?market=US').expect(200)).body.total).toBe(4);
    expect((await get('/vehicles?bodyStyle=coupe').expect(200)).body.total).toBe(2);
    expect((await get('/vehicles?fuel=petrol').expect(200)).body.total).toBe(5);
    expect((await get('/vehicles?fuel=diesel').expect(200)).body.total).toBe(0);
    expect((await get('/vehicles?transmission=cvt').expect(200)).body.items[0].model).toBe('CR-V');
    expect((await get('/vehicles?drivetrain=All-wheel%20drive').expect(200)).body.total).toBe(1);
    expect((await get('/vehicles?year=2024').expect(200)).body.total).toBe(3);
    expect((await get('/vehicles?yearFrom=2024').expect(200)).body.total).toBe(3);
    expect((await get('/vehicles?yearTo=2022').expect(200)).body.total).toBe(1);
  });

  it('pages with a stable total', async () => {
    const first = (await get('/vehicles?take=2&skip=0').expect(200)).body;
    const second = (await get('/vehicles?take=2&skip=2').expect(200)).body;
    expect(first.items).toHaveLength(2);
    expect(second.items).toHaveLength(2);
    expect(first.total).toBe(5);
    expect(second.total).toBe(5);
    expect(first.items[0].id).not.toBe(second.items[0].id);
  });

  it('every row carries the database count of its specifications and its market', async () => {
    const res = await get('/vehicles?make=honda&model=honda-civic-type-r').expect(200);
    const row = res.body.items[0];
    const expected = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM vehicle_specifications sp
        WHERE sp.vehicle_configuration_id = $1`,
      [row.id],
    );
    expect(row.specCount).toBe(expected.rows[0].n);
    expect(row.market).toBe('US');
    expect(row.marketName).toBe('United States');
    expect(row.fuel).toBe('petrol');
  });

  it('offers only values the catalogue can answer with', async () => {
    const facets = (await get('/vehicles/facets').expect(200)).body;
    expect(facets.markets.map((m: { code: string }) => m.code).sort()).toEqual(['EU', 'US']);
    expect(facets.brands.map((b: { slug: string }) => b.slug).sort()).toEqual([
      'ford',
      'honda',
      'mazda',
      'toyota',
    ]);
    expect(facets.models.map((m: { slug: string }) => m.slug)).toContain('honda-civic-type-r');
    expect(facets.bodyStyles.sort()).toEqual(['coupe', 'hatchback', 'roadster', 'suv']);
    expect(facets.fuels).toEqual(['petrol']);
    expect(facets.transmissions.sort()).toEqual(['cvt', 'manual']);
    expect(facets.drivetrains.sort()).toEqual([
      'All-wheel drive',
      'Front-wheel drive',
      'Rear-wheel drive',
    ]);
    expect(facets.years.from).toBeLessThanOrEqual(2022);
    expect(facets.years.to).toBeGreaterThanOrEqual(2024);
  });

  it('rejects a sort it does not have, and a query longer than the limit', async () => {
    for (const q of ['sort=popular', `q=${'a'.repeat(81)}`]) {
      const res = await get(`/vehicles?${q}`).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
  });

  it('does not hide a car that has no value for a field, unless the filter asks for one', async () => {
    // A car whose record states no body style and no engine at all: the case the rule is
    // about. Inserted here so the assertion is about the query, not about the seed.
    const ids = {
      brand: (await db.query<{ id: string }>(`SELECT id FROM brands WHERE slug = 'honda'`)).rows[0]
        .id,
      market: (await db.query<{ id: string }>(`SELECT id FROM markets WHERE code = 'US'`)).rows[0]
        .id,
      engineConfig: (
        await db.query<{ id: string }>(
          `SELECT vc.engine_configuration_id AS id FROM vehicle_configurations vc
             JOIN trims t ON t.id = vc.trim_id
             JOIN production_years py ON py.id = t.production_year_id
            WHERE py.model_year = 2024 LIMIT 1`,
        )
      ).rows[0].id,
      transmission: (
        await db.query<{ id: string }>(`SELECT id FROM transmissions WHERE type = 'cvt' LIMIT 1`)
      ).rows[0].id,
      drivetrain: (
        await db.query<{ id: string }>(
          `SELECT id FROM drivetrains WHERE name = 'All-wheel drive' LIMIT 1`,
        )
      ).rows[0].id,
    };
    const model = randomUUID();
    const generation = randomUUID();
    const year = randomUUID();
    const trim = randomUUID();
    const config = randomUUID();
    await db.query(
      `INSERT INTO vehicle_models (id, brand_id, name, slug, body_style, status)
       VALUES ($1,$2,'Unstated Fields','unstated-fields',NULL,'published')`,
      [model, ids.brand],
    );
    await db.query(
      `INSERT INTO generations (id, model_id, code, start_year) VALUES ($1,$2,'X1',2024)`,
      [generation, model],
    );
    await db.query(
      `INSERT INTO production_years (id, generation_id, market_id, model_year) VALUES ($1,$2,$3,2024)`,
      [year, generation, ids.market],
    );
    await db.query(`INSERT INTO trims (id, production_year_id, name) VALUES ($1,$2,'Base')`, [
      trim,
      year,
    ]);
    await db.query(
      `INSERT INTO vehicle_configurations (id, trim_id, engine_configuration_id, transmission_id, drivetrain_id)
       VALUES ($1,$2,$3,$4,$5)`,
      [config, trim, ids.engineConfig, ids.transmission, ids.drivetrain],
    );

    // present by default: a missing body style is not a reason to hide a car
    const all = (await get('/vehicles').expect(200)).body;
    expect(all.total).toBe(6);
    expect(all.items.map((v: { model: string }) => v.model)).toContain('Unstated Fields');

    // and excluded only when the visitor asks for a body style it does not have
    const coupes = (await get('/vehicles?bodyStyle=coupe').expect(200)).body;
    expect(coupes.items.map((v: { model: string }) => v.model)).not.toContain('Unstated Fields');
  });
});

import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, pool } from './helpers';

/**
 * The catalogue list as the interface must use it: filters run in SQL over the whole
 * catalogue, not over a page the browser already holds, and a price says whether the figure
 * the page printed is a floor or the price of the grade.
 *
 * The seed is five rows in four brands, which is enough to prove the property: a car that
 * sorts past the first page of two is still found by a filter, and the filtered total is the
 * catalogue's count rather than the page's.
 */
describe('catalogue list: filters beyond the first page, brands, and prices', () => {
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

  it('lists the brands that hold rows, with counts, so the make filter is not built from one page', async () => {
    const res = await get('/vehicles/brands').expect(200);
    const names = res.body.brands.map((b: { name: string }) => b.name);
    expect(names).toEqual(['Ford', 'Honda', 'Mazda', 'Toyota']);
    const honda = res.body.brands.find((b: { name: string }) => b.name === 'Honda');
    expect(honda).toMatchObject({ slug: 'honda', models: 2, trims: 2 });
    const toyota = res.body.brands.find((b: { name: string }) => b.name === 'Toyota');
    expect(toyota.trims).toBe(1);
  });

  it('finds a car by the Arabic name the manufacturer prints, not only by its Latin name', async () => {
    // The two values are fixtures, not catalogue claims: they prove the search reads name_ar.
    await db.query(`UPDATE vehicle_models SET name_ar = 'كورولا' WHERE name = 'GR86'`);
    await db.query(`UPDATE brands SET name_ar = 'تويوتا' WHERE name = 'Toyota'`);

    const byModel = (await get(`/vehicles?q=${encodeURIComponent('كورولا')}`).expect(200)).body;
    expect(byModel.total).toBe(1);
    expect(byModel.items[0].model).toBe('GR86');

    const byBrand = (await get(`/vehicles?q=${encodeURIComponent('تويوتا')}`).expect(200)).body;
    expect(byBrand.items.map((v: { model: string }) => v.model)).toContain('GR86');

    // The Latin name keeps working: one catalogue, two names.
    const latin = (await get('/vehicles?q=GR86').expect(200)).body;
    expect(latin.total).toBe(1);
  });

  it('finds a car that sits beyond the first page when a filter asks for it', async () => {
    const page1 = (await get('/vehicles?take=2').expect(200)).body;
    expect(page1.total).toBe(5);
    expect(page1.items).toHaveLength(2);
    const onPage1: string[] = page1.items.map((v: { model: string }) => v.model);
    // Toyota sorts last by brand name, so its only car cannot be on a page of two.
    expect(onPage1).not.toContain('GR86');

    const filtered = (await get('/vehicles?make=toyota').expect(200)).body;
    expect(filtered.total).toBe(1);
    expect(filtered.items[0].model).toBe('GR86');
    expect(onPage1).not.toContain(filtered.items[0].model);
  });

  it('carries the starting price with the flag that says it is a floor, and null when the page printed none', async () => {
    const toyota = (await get('/vehicles?make=toyota').expect(200)).body.items[0];
    // No price on the page means no price on the row, not a zero and not a dash.
    expect(toyota.startingPrice).toBeUndefined();
    expect((await get(`/vehicles/${toyota.id}`).expect(200)).body.prices).toEqual([]);

    const inserted = await db.query<{ id: string }>(
      `INSERT INTO vehicle_prices
         (vehicle_configuration_id, market_id, currency, amount_min, amount_max, price_kind, is_starting)
       SELECT vc.id, py.market_id, 'EGP', 1000000, 1000000, 'official', true
         FROM vehicle_configurations vc
         JOIN trims t ON t.id = vc.trim_id
         JOIN production_years py ON py.id = t.production_year_id
        WHERE vc.id = $1
       RETURNING id`,
      [toyota.id],
    );
    try {
      const list = (await get('/vehicles?make=toyota').expect(200)).body.items[0];
      expect(list.startingPrice).toMatchObject({
        currency: 'EGP',
        amountMin: 1000000,
        amountMax: 1000000,
        priceKind: 'official',
        isStarting: true,
      });
      const detail = (await get(`/vehicles/${toyota.id}`).expect(200)).body;
      expect(detail.prices).toHaveLength(1);
      expect(detail.prices[0]).toMatchObject({ amountMin: 1000000, isStarting: true });
    } finally {
      await db.query('DELETE FROM vehicle_prices WHERE id = $1', [inserted.rows[0].id]);
    }
  });

  it('the price flag is part of the row, not of the list: a firm price reads false', async () => {
    const toyota = (await get('/vehicles?make=toyota').expect(200)).body.items[0];
    const inserted = await db.query<{ id: string }>(
      `INSERT INTO vehicle_prices
         (vehicle_configuration_id, market_id, currency, amount_min, amount_max, price_kind, is_starting)
       SELECT vc.id, py.market_id, 'EGP', 1280000, 1280000, 'official', false
         FROM vehicle_configurations vc
         JOIN trims t ON t.id = vc.trim_id
         JOIN production_years py ON py.id = t.production_year_id
        WHERE vc.id = $1
       RETURNING id`,
      [toyota.id],
    );
    try {
      const detail = (await get(`/vehicles/${toyota.id}`).expect(200)).body;
      expect(detail.prices[0].isStarting).toBe(false);
      const list = (await get('/vehicles?make=toyota').expect(200)).body.items[0];
      expect(list.startingPrice.isStarting).toBe(false);
    } finally {
      await db.query('DELETE FROM vehicle_prices WHERE id = $1', [inserted.rows[0].id]);
    }
  });
});

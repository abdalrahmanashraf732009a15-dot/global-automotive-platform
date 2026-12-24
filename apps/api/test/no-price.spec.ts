import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, pool, v1 } from './helpers';

/**
 * No price is published (order 060 WP56).
 *
 * The amount, its currency and its meaning stay in the database for the later
 * commercial phase, and the API neither answers with them nor narrows by them: a
 * client cannot render a figure it was never sent, and a page cannot leak one. The
 * parameters an old link may still carry are accepted and ignored, so the link
 * answers instead of failing.
 */
describe('No price anywhere in the catalogue response', () => {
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

  const get = (query = '') => request(app.getHttpServer()).get(v1(`/vehicles${query}`));
  const PRICE_KEYS = ['priceAmount', 'priceCurrency', 'priceType'];

  it('the list answers with no price field on any row', async () => {
    const body = (await get('?take=100').expect(200)).body;
    expect(body.items.length).toBeGreaterThan(0);
    for (const item of body.items) {
      for (const key of PRICE_KEYS) expect(item).not.toHaveProperty(key);
    }
  });

  it('the list no longer reports a price filter it could not apply', async () => {
    const body = (await get('?price=under-50').expect(200)).body;
    expect(body).not.toHaveProperty('priceFilterIgnored');
  });

  it('the detail answers with no price field either', async () => {
    const list = (await get('?take=1').expect(200)).body;
    const one = (
      await request(app.getHttpServer())
        .get(v1(`/vehicles/${list.items[0].id}`))
        .expect(200)
    ).body;
    for (const key of PRICE_KEYS) expect(one).not.toHaveProperty(key);
  });

  it('a price band narrows nothing, because there is nothing to compare', async () => {
    const all = (await get('?take=100').expect(200)).body;
    const banded = (await get('?priceMin=0&priceMax=1&currency=EGP&take=100').expect(200)).body;
    expect(banded.total).toBe(all.total);
    expect(banded.items.map((i: { id: string }) => i.id)).toEqual(
      all.items.map((i: { id: string }) => i.id),
    );
  });

  it('a retired price order answers in the catalogue order instead of being refused', async () => {
    const plain = (await get('?take=100').expect(200)).body.items.map((i: { id: string }) => i.id);
    for (const sort of ['price-asc', 'price-desc']) {
      const ordered = (await get(`?sort=${sort}&take=100`).expect(200)).body;
      expect(ordered.items.map((i: { id: string }) => i.id)).toEqual(plain);
    }
  });

  it('the shapes of the ignored parameters are still checked', async () => {
    expect((await get('?currency=egp').expect(400)).body.code).toBe('VALIDATION_FAILED');
    expect((await get('?price=cheap').expect(400)).body.code).toBe('VALIDATION_FAILED');
    expect((await get('?priceMin=-1').expect(400)).body.code).toBe('VALIDATION_FAILED');
    expect((await get('?sort=cheapest').expect(400)).body.code).toBe('VALIDATION_FAILED');
  });

  it('a row that carries an amount in the database still publishes none', async () => {
    const row = await db.query<{ id: string }>(
      `SELECT vc.id FROM vehicle_configurations vc
         JOIN trims t ON t.id = vc.trim_id
         JOIN production_years py ON py.id = t.production_year_id
         JOIN generations g ON g.id = py.generation_id
         JOIN vehicle_models vm ON vm.id = g.model_id
         JOIN brands b ON b.id = vm.brand_id
        WHERE b.slug = 'honda' AND vm.slug = 'honda-civic-type-r'`,
    );
    const id = row.rows[0].id;
    await db.query(
      `UPDATE vehicle_configurations
          SET price_amount = 500000, price_currency = 'EGP', price_type = 'list_price'
        WHERE id = $1`,
      [id],
    );
    try {
      const list = (await get('?take=100').expect(200)).body;
      const civic = list.items.find((i: { id: string }) => i.id === id);
      expect(civic).toBeDefined();
      for (const key of PRICE_KEYS) expect(civic).not.toHaveProperty(key);

      const one = await request(app.getHttpServer())
        .get(v1(`/vehicles/${id}`))
        .expect(200);
      for (const key of PRICE_KEYS) expect(one.body).not.toHaveProperty(key);

      // A price that exists is not a filter either: the band still narrows nothing.
      expect((await get('?priceMin=1&currency=EGP&take=100').expect(200)).body.total).toBe(
        list.total,
      );
    } finally {
      await db.query(
        `UPDATE vehicle_configurations
            SET price_amount = NULL, price_currency = NULL, price_type = NULL
          WHERE id = $1`,
        [id],
      );
    }
  });

  it('the search route has no price parameter: it is refused, not silently applied', async () => {
    const refused = await request(app.getHttpServer()).get(v1('/search?q=honda&minPrice=100'));
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe('VALIDATION_FAILED');
  });

  it('the published API document describes no price field on a vehicle', async () => {
    const doc = (await request(app.getHttpServer()).get('/api/docs-json').expect(200)).body as {
      components: { schemas: Record<string, { properties?: Record<string, unknown> }> };
    };
    const summary = doc.components.schemas.VehicleSummary;
    expect(summary).toBeDefined();
    for (const key of PRICE_KEYS) expect(summary.properties).not.toHaveProperty(key);
  });
});

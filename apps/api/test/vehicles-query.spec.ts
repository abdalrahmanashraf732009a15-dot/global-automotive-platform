import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, pool } from './helpers';

/**
 * The list contract itself: which query parameters narrow the catalogue, how paging
 * behaves at and past the end, and the picture columns the card reads.
 *
 * The pagination here is take/skip (the real DTO), not limit/offset.
 */
describe('GET /vehicles query contract', () => {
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

  const get = (query = '') => request(app.getHttpServer()).get(`/vehicles${query}`);

  it('q matches the make, the model and the trim name, not just one of them', async () => {
    const byMake = (await get('?q=honda').expect(200)).body;
    expect(byMake.total).toBe(2);

    const byModel = (await get('?q=civic').expect(200)).body;
    expect(byModel.total).toBe(1);
    expect(byModel.items[0].model).toBe('Civic Type R');

    // "Touring" appears in the trim name and nowhere else, so this can only pass
    // if the free-text clause really reads t.name.
    const byTrim = (await get('?q=touring').expect(200)).body;
    expect(byTrim.total).toBe(1);
    expect(byTrim.items[0].model).toBe('Civic Type R');
  });

  it('body narrows by body style and market takes the uppercase ISO code only', async () => {
    const coupe = (await get('?body=coupe').expect(200)).body;
    expect(coupe.total).toBe(2);
    expect(coupe.items.map((i: { model: string }) => i.model).sort()).toEqual(['GR86', 'Mustang']);

    const eu = (await get('?market=EU').expect(200)).body;
    expect(eu.total).toBe(1);
    expect(eu.items[0].make).toBe('Ford');

    const lowercase = await get('?market=eu').expect(400);
    expect(lowercase.body.code).toBe('VALIDATION_FAILED');
  });

  it('a price band is accepted and says it was not applied instead of returning nothing', async () => {
    const banded = (await get('?price=under-50').expect(200)).body;
    expect(banded.total).toBe(5);
    expect(banded.priceFilterIgnored).toBe(true);

    const plain = (await get().expect(200)).body;
    expect(plain.priceFilterIgnored).toBe(false);
  });

  it('take/skip page the one ordering with no gap and no repeat, and an empty page keeps the total', async () => {
    const all = (await get('?take=100').expect(200)).body.items.map((i: { id: string }) => i.id);
    expect(all).toHaveLength(5);

    const pages: string[][] = [];
    for (const skip of [0, 2, 4]) {
      const page = (await get(`?take=2&skip=${skip}`).expect(200)).body;
      expect(page.total).toBe(5);
      expect(page.take).toBe(2);
      expect(page.skip).toBe(skip);
      pages.push(page.items.map((i: { id: string }) => i.id));
    }
    expect(pages.flat()).toEqual(all);
    expect(new Set(pages.flat()).size).toBe(5);

    const past = (await get('?take=20&skip=99').expect(200)).body;
    expect(past.items).toEqual([]);
    expect(past.total).toBe(5);
  });

  it('a car with no published picture carries null picture columns, not a placeholder path', async () => {
    const empty = await db.query<{ id: string }>(
      `SELECT vc.id FROM vehicle_configurations vc
        WHERE NOT EXISTS (
          SELECT 1 FROM vehicle_images i
           WHERE i.production_year_id = (SELECT t.production_year_id FROM trims t WHERE t.id = vc.trim_id)
             AND i.status = 'published')
        ORDER BY vc.id LIMIT 1`,
    );
    expect(empty.rows).toHaveLength(1);
    const res = await request(app.getHttpServer()).get(`/vehicles/${empty.rows[0].id}`).expect(200);
    expect(res.body.imageKey).toBeNull();
    expect(res.body.imageAlt).toBeNull();
    expect(res.body.imageIllustrative).toBe(false);
    expect(res.body.media).toEqual([]);
  });
});

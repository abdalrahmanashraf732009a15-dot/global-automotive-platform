import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, pool, v1 } from './helpers';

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

  const get = (query = '') => request(app.getHttpServer()).get(v1(`/vehicles${query}`));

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

  it('body narrows by body style, and a market in the query is answered rather than applied', async () => {
    const coupe = (await get('?body=coupe').expect(200)).body;
    expect(coupe.total).toBe(2);
    expect(coupe.items.map((i: { model: string }) => i.model).sort()).toEqual(['GR86', 'Mustang']);

    /* Order 060 WP55: the catalogue has one market, so this route has no market
       dimension. A link that still names one is answered with the same catalogue
       whatever it says, and the parameter's shape is still checked so a malformed
       one is refused instead of silently ignored. */
    const all = (await get('?take=100').expect(200)).body;
    for (const market of ['EG', 'SA', 'AE', 'US', 'EU']) {
      const same = (await get(`?market=${market}&take=100`).expect(200)).body;
      expect(same.total).toBe(all.total);
      expect(same.items.map((i: { id: string }) => i.id)).toEqual(
        all.items.map((i: { id: string }) => i.id),
      );
    }

    const lowercase = await get('?market=eu').expect(400);
    expect(lowercase.body.code).toBe('VALIDATION_FAILED');
  });

  it('a price band is accepted and ignored, and no response carries an amount', async () => {
    const all = (await get('?take=100').expect(200)).body;
    const banded = (await get('?price=under-50&take=100').expect(200)).body;
    expect(banded.total).toBe(all.total);
    /* The field that used to report an unapplied band is gone with the band
       itself (order 060 WP56). */
    expect(banded).not.toHaveProperty('priceFilterIgnored');
    for (const item of banded.items) {
      expect(item).not.toHaveProperty('priceAmount');
      expect(item).not.toHaveProperty('priceCurrency');
      expect(item).not.toHaveProperty('priceType');
    }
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
    const res = await request(app.getHttpServer())
      .get(v1(`/vehicles/${empty.rows[0].id}`))
      .expect(200);
    expect(res.body.imageKey).toBeNull();
    expect(res.body.imageAlt).toBeNull();
    expect(res.body.imageIllustrative).toBe(false);
    expect(res.body.media).toEqual([]);
  });

  /* WP13 of order 012: the advanced search reads this route, so the filters it
     offers are the filters the route answers. Everything below is asserted
     against the seeded catalogue (five cars: Ford Mustang coupe 2024, Honda CR-V
     suv 2024 cvt, Honda Civic Type R hatchback 2023, Mazda MX-5 Miata roadster
     2024, Toyota GR86 coupe 2022; all petrol, all manual but the CR-V). */
  it('model narrows to one car and takes the model slug only', async () => {
    const one = (await get('?model=honda-civic-type-r').expect(200)).body;
    expect(one.total).toBe(1);
    expect(one.items[0].model).toBe('Civic Type R');

    // A name is not a slug: the route refuses it instead of guessing which car
    // "Civic" meant, the same way it refuses "Honda" for make.
    await get('?model=Civic').expect(400);
  });

  /* 0046: a model slug is unique inside its brand, so `?model=` alone can no longer
     mean one car. The fixture is this test's own — two brands, one model name — and it
     is deleted again, because the seeded catalogue is shared by every spec here. */
  it('model alone returns both brands, and make narrows it to one', async () => {
    const client = await db.connect();
    const created = {
      configs: [] as string[],
      trims: [] as string[],
      years: [] as string[],
      generations: [] as string[],
      models: [] as string[],
      brands: [] as string[],
      engines: [] as string[],
      engineConfigs: [] as string[],
    };
    let manufacturerId = '';
    try {
      const one = async (sql: string, params: unknown[] = []) =>
        (await client.query<{ id: string }>(sql, params)).rows[0].id;
      manufacturerId = await one(
        `INSERT INTO manufacturers (name, slug) VALUES ('Duster Fixture', 'duster-fixture') RETURNING id`,
      );
      const market = await one(`SELECT id FROM markets LIMIT 1`);
      for (const brandName of ['Renault', 'Dacia']) {
        const brandId = await one(
          `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, $2, $3) RETURNING id`,
          [manufacturerId, brandName, `${brandName.toLowerCase()}-duster`],
        );
        created.brands.push(brandId);
        const modelId = await one(
          `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1, 'Duster', 'duster') RETURNING id`,
          [brandId],
        );
        created.models.push(modelId);
        const genId = await one(
          `INSERT INTO generations (model_id, code, start_year) VALUES ($1, 'D1', 2024) RETURNING id`,
          [modelId],
        );
        created.generations.push(genId);
        const yearId = await one(
          /* 0053: a production year states its own model, so a row can stand without a
             generation. The fixture always has one; it states it too. */
          `INSERT INTO production_years (generation_id, model_id, market_id, model_year) VALUES ($1, $2, $3, 2024) RETURNING id`,
          [genId, modelId, market],
        );
        created.years.push(yearId);
        const trimId = await one(
          `INSERT INTO trims (production_year_id, name) VALUES ($1, '1.0 TCe') RETURNING id`,
          [yearId],
        );
        created.trims.push(trimId);
        const engineId = await one(`INSERT INTO engines (engine_code) VALUES ($1) RETURNING id`, [
          `DUSTER-${brandName.slice(0, 3).toUpperCase()}`,
        ]);
        created.engines.push(engineId);
        const engineConfigId = await one(
          `INSERT INTO engine_configurations (engine_id) VALUES ($1) RETURNING id`,
          [engineId],
        );
        created.engineConfigs.push(engineConfigId);
        /* The row borrows the transmission, drivetrain, content level and verification
           status of an existing car, so it is as visible as the seeded catalogue. */
        const configId = await one(
          `INSERT INTO vehicle_configurations
             (trim_id, engine_configuration_id, transmission_id, drivetrain_id, content_level, verification_status)
           SELECT $1, $2, vc.transmission_id, vc.drivetrain_id, vc.content_level, vc.verification_status
             FROM vehicle_configurations vc LIMIT 1
           RETURNING id`,
          [trimId, engineConfigId],
        );
        created.configs.push(configId);
      }

      const both = (await get('?model=duster&take=100').expect(200)).body;
      expect(both.total).toBe(2);
      expect(both.items.map((i: { make: string }) => i.make).sort()).toEqual(['Dacia', 'Renault']);

      const narrowed = (await get('?make=dacia-duster&model=duster&take=100').expect(200)).body;
      expect(narrowed.total).toBe(1);
      expect(narrowed.items[0].make).toBe('Dacia');
    } finally {
      const del = async (sql: string, params: unknown[]) => client.query(sql, params);
      for (const id of created.configs)
        await del('DELETE FROM vehicle_configurations WHERE id = $1', [id]);
      for (const id of created.trims) await del('DELETE FROM trims WHERE id = $1', [id]);
      for (const id of created.years) await del('DELETE FROM production_years WHERE id = $1', [id]);
      for (const id of created.generations)
        await del('DELETE FROM generations WHERE id = $1', [id]);
      for (const id of created.models) await del('DELETE FROM vehicle_models WHERE id = $1', [id]);
      for (const id of created.brands) await del('DELETE FROM brands WHERE id = $1', [id]);
      for (const id of created.engineConfigs)
        await del('DELETE FROM engine_configurations WHERE id = $1', [id]);
      for (const id of created.engines) await del('DELETE FROM engines WHERE id = $1', [id]);
      if (manufacturerId) await del('DELETE FROM manufacturers WHERE id = $1', [manufacturerId]);
      client.release();
    }
  });

  it('fuel and transmission narrow on the value the record carries, in any case', async () => {
    expect((await get('?fuel=petrol').expect(200)).body.total).toBe(5);
    expect((await get('?fuel=Petrol').expect(200)).body.total).toBe(5);
    expect((await get('?fuel=diesel').expect(200)).body.total).toBe(0);

    const cvt = (await get('?transmission=cvt').expect(200)).body;
    expect(cvt.total).toBe(1);
    expect(cvt.items[0].model).toBe('CR-V');
    expect((await get('?transmission=automatic').expect(200)).body.total).toBe(0);
  });

  it('the filters combine, and the total is the size of the combined answer', async () => {
    const coupes = (await get('?fuel=petrol&body=coupe').expect(200)).body;
    expect(coupes.total).toBe(2);

    const one = (await get('?fuel=petrol&body=coupe&year=2024').expect(200)).body;
    expect(one.total).toBe(1);
    expect(one.items[0].model).toBe('Mustang');

    const none = (await get('?fuel=petrol&body=coupe&year=2023').expect(200)).body;
    expect(none.total).toBe(0);
    expect(none.items).toEqual([]);
  });

  it('a price band and a currency are accepted and ignored, even on a record that states a price', async () => {
    const all = (await get('?take=100').expect(200)).body;
    /* Order 060 WP56: nothing is priced, so a band narrows nothing. The parameters
       stay accepted so an old link answers instead of failing, and their shapes are
       still checked. */
    expect((await get('?priceMin=1&currency=EGP&take=100').expect(200)).body.total).toBe(all.total);
    expect((await get('?priceMax=100000000&currency=EGP&take=100').expect(200)).body.total).toBe(
      all.total,
    );
    expect((await get('?priceMin=400000&take=100').expect(200)).body.total).toBe(all.total);
    expect((await get('?currency=egp').expect(400)).body.code).toBe('VALIDATION_FAILED');

    /* A row that does carry an amount in the database is still not published: the
       amount stays for the later commercial phase (order 060 WP56.4), and this route
       neither narrows by it nor answers with it. */
    const civic = await db.query<{ id: string }>(
      `SELECT vc.id FROM vehicle_configurations vc
         JOIN trims t ON t.id = vc.trim_id
         JOIN production_years py ON py.id = t.production_year_id
         JOIN generations g ON g.id = py.generation_id
         JOIN vehicle_models vm ON vm.id = g.model_id
         JOIN brands b ON b.id = vm.brand_id
        WHERE b.slug = 'honda' AND vm.slug = 'honda-civic-type-r'`,
    );
    const id = civic.rows[0].id;
    await db.query(
      `UPDATE vehicle_configurations
          SET price_amount = 500000, price_currency = 'EGP', price_type = 'list_price'
        WHERE id = $1`,
      [id],
    );
    try {
      const priced = (await get('?priceMin=400000&currency=EGP&take=100').expect(200)).body;
      expect(priced.total).toBe(all.total);
      const civicRow = priced.items.find((i: { id: string }) => i.id === id);
      expect(civicRow).toBeDefined();
      expect(civicRow).not.toHaveProperty('priceAmount');
      expect(civicRow).not.toHaveProperty('priceCurrency');
      expect(civicRow).not.toHaveProperty('priceType');

      const one = await request(app.getHttpServer())
        .get(v1(`/vehicles/${id}`))
        .expect(200);
      expect(one.body).not.toHaveProperty('priceAmount');
      expect(one.body).not.toHaveProperty('priceCurrency');
      expect(one.body).not.toHaveProperty('priceType');
    } finally {
      await db.query(
        `UPDATE vehicle_configurations
            SET price_amount = NULL, price_currency = NULL, price_type = NULL
          WHERE id = $1`,
        [id],
      );
    }
  });

  it('sort orders by the figure and leaves the rows that state none last', async () => {
    const newest = (await get('?sort=year-desc').expect(200)).body.items.map(
      (i: { year: number | null }) => i.year,
    );
    expect(newest).toEqual([2024, 2024, 2024, 2023, 2022]);

    const oldest = (await get('?sort=year-asc').expect(200)).body.items.map(
      (i: { year: number | null }) => i.year,
    );
    expect(oldest).toEqual([2022, 2023, 2024, 2024, 2024]);

    const power = (await get('?sort=power-desc').expect(200)).body.items.map(
      (i: { powerHp: number | null }) => i.powerHp,
    );
    const stated = power.filter((hp: number | null): hp is number => hp != null);
    expect(stated).toEqual([...stated].sort((a, b) => b - a));

    // The order the catalogue has always used is still the default.
    const plain = (await get().expect(200)).body.items.map((i: { make: string }) => i.make);
    expect(plain).toEqual([...plain].sort());

    await get('?sort=cheapest').expect(400);
  });

  it('the free-text query is the catalogue search: a misspelling still finds the car', async () => {
    const fuzzy = (await get('?q=toiota').expect(200)).body;
    expect(fuzzy.total).toBe(1);
    expect(fuzzy.items[0].make).toBe('Toyota');
  });

  it('an Arabic name finds the car it translates, folded the same way the query is', async () => {
    await db.query(
      `INSERT INTO locales (code, name, direction) VALUES ('ar','العربية','rtl')
       ON CONFLICT (code) DO NOTHING`,
    );
    const brand = await db.query<{ id: string }>(`SELECT id FROM brands WHERE slug = 'toyota'`);
    const brandId = brand.rows[0].id;
    await db.query(
      `INSERT INTO translations (entity_type, entity_id, field, locale_code, value)
       VALUES ('brand', $1, 'name', 'ar', 'تويوتا')`,
      [brandId],
    );
    try {
      const arabic = (await get(`?q=${encodeURIComponent('تويوتا')}`).expect(200)).body;
      expect(arabic.total).toBe(1);
      expect(arabic.items[0].make).toBe('Toyota');

      // The same word with tashkeel and an alef hamza folds to the stored spelling.
      const folded = (await get(`?q=${encodeURIComponent('تُويُوتا')}`).expect(200)).body;
      expect(folded.total).toBe(1);
      expect(folded.items[0].make).toBe('Toyota');
    } finally {
      await db.query(`DELETE FROM translations WHERE entity_id = $1`, [brandId]);
      /* The 'ar' locale row stays: other suites' users may reference it
       (users.locale_code FK), and a locale row is seed-shaped state. */
    }
  });

  it('a query that carries no searchable letter matches nothing instead of everything', async () => {
    const empty = (await get('?q=%25%25%25').expect(200)).body;
    expect(empty.total).toBe(0);
    expect(empty.items).toEqual([]);
  });
});

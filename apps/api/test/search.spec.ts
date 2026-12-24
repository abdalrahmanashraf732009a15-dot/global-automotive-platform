import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { ArabicNormalizer } from '../src/search/arabic-normalizer';
import { createApp, pool, v1 } from './helpers';

/**
 * WP4 integration tests: the route, the SQL function behind it and the folding
 * rules on both sides.
 *
 * The seeded catalogue holds five cars (Toyota, Honda, Mazda, Ford) and no
 * Arabic name at all, so the Arabic paths are tested against rows this spec
 * inserts and deletes itself: a BMW brand with a Latin name, a Chery brand whose
 * only Arabic name is a translation row, and one published product. No vehicle
 * configuration is inserted, so the counts other specs assert stay untouched.
 */
describe('search', () => {
  let app: INestApplication;
  let db: Pool;
  const ids = {
    bmwManufacturer: randomUUID(),
    bmwBrand: randomUUID(),
    bmwModel: randomUUID(),
    cheryManufacturer: randomUUID(),
    cheryBrand: randomUUID(),
    productBrand: randomUUID(),
    productCategory: randomUUID(),
    product: randomUUID(),
  };

  beforeAll(async () => {
    app = await createApp();
    db = pool();
    /* translations.locale_code is a foreign key to locales, and the seed inserts
       no locale row at all, so a translation can only exist once 'ar' does. The
       spec adds it and removes it again in afterAll. */
    await db.query(
      `INSERT INTO locales (code, name, direction) VALUES ('ar','العربية','rtl')
       ON CONFLICT (code) DO NOTHING`,
    );
    await db.query(`INSERT INTO manufacturers (id, name, slug) VALUES ($1,'BMW AG','wp4-bmw-ag')`, [
      ids.bmwManufacturer,
    ]);
    await db.query(
      `INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,'BMW','wp4-bmw')`,
      [ids.bmwBrand, ids.bmwManufacturer],
    );
    await db.query(
      `INSERT INTO vehicle_models (id, brand_id, name, slug, status) VALUES ($1,$2,'M3','wp4-m3','published')`,
      [ids.bmwModel, ids.bmwBrand],
    );
    await db.query(`INSERT INTO manufacturers (id, name, slug) VALUES ($1,'Chery','wp4-chery')`, [
      ids.cheryManufacturer,
    ]);
    await db.query(
      `INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,'Chery','wp4-chery-brand')`,
      [ids.cheryBrand, ids.cheryManufacturer],
    );
    /* The only Arabic name Chery has: a translation row. "شيري" is not in the
       synonym dictionary, so finding this brand proves the translations path. */
    await db.query(
      `INSERT INTO translations (entity_type, entity_id, field, locale_code, value)
       VALUES ('brand',$1,'name','ar','شيري')`,
      [ids.cheryBrand],
    );
    await db.query(
      `INSERT INTO data_sources (id, name, url)
       VALUES ('40000000-0000-0000-0000-0000000000aa','WP4 fixture source','https://example.test/wp4-fixture')`,
    );
    await db.query(
      `INSERT INTO product_brands (id, name, slug) VALUES ($1,'WP4 Parts','wp4-parts')`,
      [ids.productBrand],
    );
    await db.query(
      `INSERT INTO product_categories (id, code, name, source_id)
       VALUES ($1,'wp4-oil','Oil and filters','40000000-0000-0000-0000-0000000000aa')`,
      [ids.productCategory],
    );
    await db.query(
      `INSERT INTO products (id, product_brand_id, category_id, sku, name, slug, status, source_id)
       VALUES ($1,$2,$3,'WP4-SKU-1','Oil filter','wp4-oil-filter','published','40000000-0000-0000-0000-0000000000aa')`,
      [ids.product, ids.productBrand, ids.productCategory],
    );
    await db.query(
      `INSERT INTO translations (entity_type, entity_id, field, locale_code, value)
       VALUES ('product',$1,'name','ar','فلتر زيت')`,
      [ids.product],
    );
  });

  afterAll(async () => {
    await db.query(`DELETE FROM translations WHERE entity_id = ANY($1::uuid[])`, [
      [ids.bmwBrand, ids.cheryBrand, ids.product],
    ]);
    await db.query(`DELETE FROM products WHERE id = $1`, [ids.product]);
    await db.query(`DELETE FROM product_categories WHERE id = $1`, [ids.productCategory]);
    await db.query(`DELETE FROM product_brands WHERE id = $1`, [ids.productBrand]);
    await db.query(`DELETE FROM vehicle_models WHERE id = $1`, [ids.bmwModel]);
    await db.query(`DELETE FROM brands WHERE id = ANY($1::uuid[])`, [
      [ids.bmwBrand, ids.cheryBrand],
    ]);
    await db.query(`DELETE FROM manufacturers WHERE id = ANY($1::uuid[])`, [
      [ids.bmwManufacturer, ids.cheryManufacturer],
    ]);
    await db.query(`DELETE FROM locales WHERE code = 'ar'`);
    await db.end();
    await app.close();
  });

  const get = (path: string) => request(app.getHttpServer()).get(v1(path));
  const search = (q: string) => get(`/search?q=${encodeURIComponent(q)}`);

  it('answers a Latin brand name with the brand and the cars that carry it', async () => {
    const res = await search('toyota').expect(200);
    expect(res.body).toMatchObject({ query: 'toyota', normalized: 'toyota', scope: 'all' });
    const kinds = res.body.items.map((i: { kind: string }) => i.kind);
    expect(kinds).toContain('brand');
    expect(kinds).toContain('vehicle');
    const brand = res.body.items.find((i: { kind: string }) => i.kind === 'brand');
    expect(brand.title).toBe('Toyota');
    expect(res.body.total).toBe(res.body.items.length);
    for (const item of res.body.items) {
      expect(item.score).toBeGreaterThan(0);
      expect(item.score).toBeLessThanOrEqual(1);
      expect(typeof item.id).toBe('string');
    }
  });

  /* 0053 lets a production year stand without a generation, and 0054 makes the search
     reach it. Before that, `search_catalog` joined `generations` with an inner join, so
     a car the importer kept was invisible to the one surface people use to find a car.
     This row exists only inside this test: it is created and removed here, so the
     counts the other specs assert do not move. */
  it('finds a car whose production year has no generation', async () => {
    const id = (n: string) => ({ [`nogen${n}`]: randomUUID() });
    const ids2 = {
      manufacturer: randomUUID(),
      brand: randomUUID(),
      model: randomUUID(),
      year: randomUUID(),
      trim: randomUUID(),
      engine: randomUUID(),
      engineConfig: randomUUID(),
      configuration: randomUUID(),
    };
    void id;
    await db.query(
      `INSERT INTO manufacturers (id, name, slug) VALUES ($1,'NoGen Motors','wp4-nogen-motors')`,
      [ids2.manufacturer],
    );
    await db.query(
      `INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,'NoGen','wp4-nogen')`,
      [ids2.brand, ids2.manufacturer],
    );
    await db.query(
      `INSERT INTO vehicle_models (id, brand_id, name, slug, status) VALUES ($1,$2,'Ghostline','wp4-ghostline','published')`,
      [ids2.model, ids2.brand],
    );
    await db.query(
      /* 0053: a production year with no generation says so — `sourced` requires a
         generation, and `missing` requires none. */
      `INSERT INTO production_years (id, generation_id, generation_status, model_id, market_id, model_year)
       SELECT $1, NULL, 'missing', $2, id, 2025 FROM markets LIMIT 1`,
      [ids2.year, ids2.model],
    );
    await db.query(`INSERT INTO trims (id, production_year_id, name) VALUES ($1,$2,'Base')`, [
      ids2.trim,
      ids2.year,
    ]);
    await db.query(`INSERT INTO engines (id, engine_code) VALUES ($1,'WP4NG')`, [ids2.engine]);
    await db.query(`INSERT INTO engine_configurations (id, engine_id) VALUES ($1,$2)`, [
      ids2.engineConfig,
      ids2.engine,
    ]);
    await db.query(
      `INSERT INTO vehicle_configurations
         (id, trim_id, engine_configuration_id, transmission_id, drivetrain_id, content_level, verification_status)
       SELECT $1, $2, $3, vc.transmission_id, vc.drivetrain_id, vc.content_level, vc.verification_status
         FROM vehicle_configurations vc LIMIT 1`,
      [ids2.configuration, ids2.trim, ids2.engineConfig],
    );
    try {
      const res = await search('ghostline').expect(200);
      const vehicles = res.body.items.filter((i: { kind: string }) => i.kind === 'vehicle');
      expect(vehicles.length).toBeGreaterThan(0);
      expect(vehicles[0].title).toContain('Ghostline');
    } finally {
      const del = (sql: string, params: unknown[]) => db.query(sql, params);
      await del(`DELETE FROM vehicle_configurations WHERE id = $1`, [ids2.configuration]);
      await del(`DELETE FROM trims WHERE id = $1`, [ids2.trim]);
      await del(`DELETE FROM production_years WHERE id = $1`, [ids2.year]);
      await del(`DELETE FROM vehicle_models WHERE id = $1`, [ids2.model]);
      await del(`DELETE FROM brands WHERE id = $1`, [ids2.brand]);
      await del(`DELETE FROM manufacturers WHERE id = $1`, [ids2.manufacturer]);
      await del(`DELETE FROM engine_configurations WHERE id = $1`, [ids2.engineConfig]);
      await del(`DELETE FROM engines WHERE id = $1`, [ids2.engine]);
    }
  });

  it('answers the Arabic spelling with the same rows as the Latin one', async () => {
    const latin = await search('toyota').expect(200);
    const arabic = await search('تويوتا').expect(200);
    expect(arabic.body.terms).toEqual(expect.arrayContaining(['toyota', 'تويوتا']));
    const latinIds = latin.body.items.map((i: { id: string }) => i.id).sort();
    const arabicIds = arabic.body.items.map((i: { id: string }) => i.id).sort();
    expect(arabicIds).toEqual(latinIds);
  });

  it('finds a brand typed in Arabic with spaces, through the synonym dictionary', async () => {
    const res = await search('بي ام دبليو').expect(200);
    expect(res.body.terms).toContain('bmw');
    const brand = res.body.items.find((i: { kind: string; title: string }) => i.kind === 'brand');
    expect(brand.title).toBe('BMW');
    // A model row is searched by its own name, so the brand word does not list
    // every model of that brand; the model's own name does find it.
    expect(
      (await search('m3').expect(200)).body.items.map((i: { title: string }) => i.title),
    ).toContain('M3');
  });

  it('finds a brand whose only Arabic name is a translation row', async () => {
    const res = await search('شيري').expect(200);
    expect(res.body.items.map((i: { title: string }) => i.title)).toContain('Chery');
  });

  it('answers a bare vehicle word with the whole catalogue', async () => {
    const res = await search('سيارة').expect(200);
    expect(res.body.concepts).toContain('vehicle');
    const vehicles = res.body.items.filter((i: { kind: string }) => i.kind === 'vehicle');
    expect(vehicles.length).toBe(5);
  });

  it('answers a parts query with published parts only when the part concept is present', async () => {
    const withConcept = await search('قطع غيار فلتر').expect(200);
    expect(withConcept.body.concepts).toContain('part');
    expect(withConcept.body.items.map((i: { title: string }) => i.title)).toContain('Oil filter');
    // Without the part concept the same word does not surface a part.
    const without = await search('فلتر').expect(200);
    expect(without.body.items.every((i: { kind: string }) => i.kind !== 'part')).toBe(true);
  });

  it('narrows to one kind with scope', async () => {
    for (const scope of ['brands', 'models', 'vehicles'] as const) {
      const res = await get(`/search?q=toyota&scope=${scope}`).expect(200);
      expect(res.body.scope).toBe(scope);
      const kinds = new Set(res.body.items.map((i: { kind: string }) => i.kind));
      expect([...kinds].every((k) => `${k}s` === scope)).toBe(true);
    }
  });

  it('rejects a query it cannot read, and answers an empty one with nothing', async () => {
    for (const q of ['', '?q=', '&q=%20%20', '&q=toyota&scope=bogus', '&q=toyota&take=0']) {
      const res = await get(`/search${q.startsWith('?') ? q : `?${q}`}`).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
    // A query of only diacritics folds away to nothing: no rows, and no error.
    const empty = await search('\u064B\u0651').expect(200);
    expect(empty.body).toMatchObject({ normalized: '', terms: [], total: 0, items: [] });
  });

  it('treats LIKE metacharacters as text, not as a pattern', async () => {
    for (const q of ['%', '_', '%%']) {
      const res = await search(q).expect(200);
      expect(res.body.total).toBe(0);
    }
  });

  it('folds the query in the database exactly as the API folds it', async () => {
    const inputs = [
      'أحمد',
      'إبراهيم',
      'آدم',
      'سيارة',
      'مستشفى',
      'مَرْسِيدِس',
      'مـرسـيـدس',
      'Mercedes-Benz',
      'Café',
      'Citroën',
      '  بي   ام\t دبليو ',
      'TOYOTA',
      'قطع غيار',
      'شيفروليه',
    ];
    for (const input of inputs) {
      const row = await db.query<{ v: string }>('SELECT search_normalize($1) AS v', [input]);
      expect(`${input} -> ${row.rows[0].v}`).toBe(
        `${input} -> ${ArabicNormalizer.normalize(input)}`,
      );
    }
  });

  it('answers inside the 200 ms budget the order sets', async () => {
    // One call first, so the pool's first connection is not what is measured.
    await search('toyota').expect(200);
    for (const q of ['toyota', 'بي ام دبليو', 'mercedes', 'قطع غيار فلتر', 'سيارة']) {
      const res = await search(q).expect(200);
      expect(`${q}: ${res.body.tookMs}ms`).toMatch(/^\S.*: \d+ms$/);
      expect(res.body.tookMs).toBeLessThan(200);
    }
  });
});

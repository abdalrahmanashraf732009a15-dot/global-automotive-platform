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
 * only Arabic name is a translation row, and one published product. Since 0063
 * brand/model search only answers for a brand/model carrying an active trim and
 * configuration, each fixture brand gets one active configuration chain, removed
 * again in afterAll so the counts other specs assert stay untouched.
 */
describe('search', () => {
  let app: INestApplication;
  let db: Pool;
  const fixtureChains: { year: string; trim: string; engine: string; engineConfig: string }[] = [];
  const ids = {
    bmwManufacturer: randomUUID(),
    bmwBrand: randomUUID(),
    bmwModel: randomUUID(),
    /* The two asymmetric fixtures, one brand each: one Arabic name stored with a dash and
       one stored with spaces, so each direction is proved on its own row. */
    dashManufacturer: randomUUID(),
    dashBrand: randomUUID(),
    dashModel: randomUUID(),
    spaceManufacturer: randomUUID(),
    spaceBrand: randomUUID(),
    spaceModel: randomUUID(),
    cheryManufacturer: randomUUID(),
    cheryBrand: randomUUID(),
    cheryModel: randomUUID(),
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
    await db.query(
      `INSERT INTO vehicle_models (id, brand_id, name, slug, status) VALUES ($1,$2,'Tiggo','wp4-tiggo','published')`,
      [ids.cheryModel, ids.cheryBrand],
    );
    /* The only Arabic name Chery has: a translation row. "شيري" is not in the
       synonym dictionary, so finding this brand proves the translations path. */
    await db.query(
      `INSERT INTO translations (entity_type, entity_id, field, locale_code, value)
       VALUES ('brand',$1,'name','ar','شيري')`,
      [ids.cheryBrand],
    );
    /* BMW's Arabic name, and the alias this suite exists for: the catalogue stores it
       with spaces and a reader types it with hyphens. The locale row is inserted above
       every translation on purpose - translations.locale_code is a foreign key to
       locales, and the seed inserts no locale row at all. */
    await db.query(
      `INSERT INTO translations (entity_type, entity_id, field, locale_code, value)
       VALUES ('brand',$1,'name','ar','بي ام دبليو')`,
      [ids.bmwBrand],
    );
    /* The stored side, both ways round. A row keeps the name its source printed, so the
       comparison has to normalize both operands: (a) stored with a dash, typed with a
       space; (b) stored with spaces, typed with a dash. Neither direction stands in for
       the other, and neither is reachable by normalizing the query alone. */
    await db.query(
      `INSERT INTO manufacturers (id, name, slug)
       VALUES ($1,'WP4 Dash Motors','wp4-dash-motors')`,
      [ids.dashManufacturer],
    );
    await db.query(
      `INSERT INTO brands (id, manufacturer_id, name, slug)
       VALUES ($1,$2,'DashStore','wp4-dash-store')`,
      [ids.dashBrand, ids.dashManufacturer],
    );
    await db.query(
      `INSERT INTO vehicle_models (id, brand_id, name, slug, status) VALUES ($1,$2,'DashModel','wp4-dash-model','published')`,
      [ids.dashModel, ids.dashBrand],
    );
    await db.query(
      `INSERT INTO translations (entity_type, entity_id, field, locale_code, value)
       VALUES ('brand',$1,'name','ar','داش-ستور')`,
      [ids.dashBrand],
    );
    await db.query(
      `INSERT INTO manufacturers (id, name, slug)
       VALUES ($1,'WP4 Space Motors','wp4-space-motors')`,
      [ids.spaceManufacturer],
    );
    await db.query(
      `INSERT INTO brands (id, manufacturer_id, name, slug)
       VALUES ($1,$2,'SpaceStore','wp4-space-store')`,
      [ids.spaceBrand, ids.spaceManufacturer],
    );
    await db.query(
      `INSERT INTO vehicle_models (id, brand_id, name, slug, status) VALUES ($1,$2,'SpaceModel','wp4-space-model','published')`,
      [ids.spaceModel, ids.spaceBrand],
    );
    await db.query(
      `INSERT INTO translations (entity_type, entity_id, field, locale_code, value)
       VALUES ('brand',$1,'name','ar','سبيس ستور')`,
      [ids.spaceBrand],
    );
    /* One active configuration per fixture model (0063/0070 gate): production
       year without a generation, active trim, active unverified configuration. */
    for (const [modelId, code] of [
      [ids.bmwModel, 'WP4BMW'],
      [ids.cheryModel, 'WP4CHERY'],
      [ids.dashModel, 'WP4DASH'],
      [ids.spaceModel, 'WP4SPACE'],
    ] as const) {
      const year = randomUUID();
      const trim = randomUUID();
      const engine = randomUUID();
      const engineConfig = randomUUID();
      fixtureChains.push({ year, trim, engine, engineConfig });
      await db.query(
        `INSERT INTO production_years (id, generation_id, generation_status, model_id, market_id, model_year)
         SELECT $1, NULL, 'missing', $2, id, 2025 FROM markets LIMIT 1`,
        [year, modelId],
      );
      await db.query(
        `INSERT INTO trims (id, production_year_id, name, lifecycle) VALUES ($1,$2,'Base','active')`,
        [trim, year],
      );
      await db.query(`INSERT INTO engines (id, engine_code) VALUES ($1,$2)`, [engine, code]);
      await db.query(`INSERT INTO engine_configurations (id, engine_id) VALUES ($1,$2)`, [
        engineConfig,
        engine,
      ]);
      await db.query(
        `INSERT INTO vehicle_configurations
           (trim_id, engine_configuration_id, content_level, verification_status, lifecycle)
         VALUES ($1,$2,1,'unverified','active')`,
        [trim, engineConfig],
      );
    }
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
      [ids.bmwBrand, ids.cheryBrand, ids.dashBrand, ids.spaceBrand, ids.product],
    ]);
    await db.query(`DELETE FROM products WHERE id = $1`, [ids.product]);
    await db.query(`DELETE FROM product_categories WHERE id = $1`, [ids.productCategory]);
    await db.query(`DELETE FROM product_brands WHERE id = $1`, [ids.productBrand]);
    for (const chain of fixtureChains) {
      await db.query(`DELETE FROM vehicle_configurations WHERE trim_id = $1`, [chain.trim]);
      await db.query(`DELETE FROM trims WHERE id = $1`, [chain.trim]);
      await db.query(`DELETE FROM production_years WHERE id = $1`, [chain.year]);
      await db.query(`DELETE FROM engine_configurations WHERE id = $1`, [chain.engineConfig]);
      await db.query(`DELETE FROM engines WHERE id = $1`, [chain.engine]);
    }
    await db.query(`DELETE FROM vehicle_models WHERE id = ANY($1::uuid[])`, [
      [ids.bmwModel, ids.cheryModel, ids.dashModel, ids.spaceModel],
    ]);
    await db.query(`DELETE FROM brands WHERE id = ANY($1::uuid[])`, [
      [ids.bmwBrand, ids.cheryBrand, ids.dashBrand, ids.spaceBrand],
    ]);
    await db.query(`DELETE FROM manufacturers WHERE id = ANY($1::uuid[])`, [
      [ids.bmwManufacturer, ids.cheryManufacturer, ids.dashManufacturer, ids.spaceManufacturer],
    ]);
    /* The 'ar' locale row stays: other suites' users may reference it
       (users.locale_code FK), and a locale row is seed-shaped state. */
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

  /* 0047 made the three powertrain references nullable, because a record that states
     no transmission or no drivetrain is a lawful record. 0048 then made `search_catalog`
     read both with a LEFT JOIN so such a car is still found by its name, and 0054 lost
     that again when it rewrote the function: the two joins went back to inner joins, so
     the same catalogue gave two answers, the list showing a car the search could not
     find. 0056 restores the LEFT JOINs and coalesces the powertrain text.
     This row set exists only inside this test: it is created and removed here, so the
     counts the other specs assert do not move. */
  it('finds a car whose configuration states no transmission, no drivetrain, or neither', async () => {
    const ids3 = {
      manufacturer: randomUUID(),
      brand: randomUUID(),
      model: randomUUID(),
      generation: randomUUID(),
      year: randomUUID(),
      engine: randomUUID(),
      engineConfig: randomUUID(),
      transmission: randomUUID(),
      drivetrain: randomUUID(),
    };
    try {
      await db.query(
        `INSERT INTO manufacturers (id, name, slug) VALUES ($1,'Zynthex Works','wp4-zynthex-works')`,
        [ids3.manufacturer],
      );
      await db.query(
        `INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,'Zynthex','wp4-zynthex')`,
        [ids3.brand, ids3.manufacturer],
      );
      await db.query(
        `INSERT INTO vehicle_models (id, brand_id, name, slug, status)
       VALUES ($1,$2,'Ghostbox','wp4-ghostbox','published')`,
        [ids3.model, ids3.brand],
      );
      await db.query(
        `INSERT INTO generations (id, model_id, code, start_year) VALUES ($1,$2,'WP4GX1',2025)`,
        [ids3.generation, ids3.model],
      );
      await db.query(
        `INSERT INTO production_years (id, generation_id, model_id, market_id, model_year)
       SELECT $1, $2, $3, id, 2025 FROM markets LIMIT 1`,
        [ids3.year, ids3.generation, ids3.model],
      );
      await db.query(`INSERT INTO engines (id, engine_code) VALUES ($1,'WP4ZX')`, [ids3.engine]);
      await db.query(`INSERT INTO engine_configurations (id, engine_id) VALUES ($1,$2)`, [
        ids3.engineConfig,
        ids3.engine,
      ]);
      await db.query(
        `INSERT INTO transmissions (id, code, type) VALUES ($1,'WP4-AT6','automatic')`,
        [ids3.transmission],
      );
      await db.query(`INSERT INTO drivetrains (id, code, name) VALUES ($1,'WP4AWD','all wheels')`, [
        ids3.drivetrain,
      ]);
      /* One configuration per trim (uq_vehicle_config_per_trim), one of each shape: both
       rows present, no transmission, no drivetrain, neither. */
      const shapes: { transmission: boolean; drivetrain: boolean }[] = [
        { transmission: true, drivetrain: true },
        { transmission: false, drivetrain: true },
        { transmission: true, drivetrain: false },
        { transmission: false, drivetrain: false },
      ];
      for (const [index, shape] of shapes.entries()) {
        const trim = await db.query<{ id: string }>(
          `INSERT INTO trims (production_year_id, name) VALUES ($1,$2) RETURNING id`,
          [ids3.year, `Trim ${index + 1}`],
        );
        await db.query(
          `INSERT INTO vehicle_configurations
             (trim_id, engine_configuration_id, transmission_id, drivetrain_id, content_level,
              verification_status)
           VALUES ($1,$2,$3,$4,1,'unverified')`,
          [
            trim.rows[0].id,
            ids3.engineConfig,
            shape.transmission ? ids3.transmission : null,
            shape.drivetrain ? ids3.drivetrain : null,
          ],
        );
      }
      const res = await search('zynthex').expect(200);
      const vehicles = res.body.items.filter((i: { kind: string }) => i.kind === 'vehicle');
      expect(vehicles).toHaveLength(4);
      const found = new Set(vehicles.map((i: { id: string }) => i.id));
      const { rows } = await db.query<{ id: string }>(
        `SELECT vc.id FROM vehicle_configurations vc
           JOIN trims t ON t.id = vc.trim_id
          WHERE t.production_year_id = $1`,
        [ids3.year],
      );
      expect(rows).toHaveLength(4);
      for (const row of rows) expect(found.has(row.id)).toBe(true);
    } finally {
      const del = (sql: string, params: unknown[]) => db.query(sql, params);
      await del(`DELETE FROM vehicle_configurations WHERE engine_configuration_id = $1`, [
        ids3.engineConfig,
      ]);
      await del(`DELETE FROM trims WHERE production_year_id = $1`, [ids3.year]);
      await del(`DELETE FROM production_years WHERE id = $1`, [ids3.year]);
      await del(`DELETE FROM generations WHERE id = $1`, [ids3.generation]);
      await del(`DELETE FROM vehicle_models WHERE id = $1`, [ids3.model]);
      await del(`DELETE FROM brands WHERE id = $1`, [ids3.brand]);
      await del(`DELETE FROM manufacturers WHERE id = $1`, [ids3.manufacturer]);
      await del(`DELETE FROM engine_configurations WHERE id = $1`, [ids3.engineConfig]);
      await del(`DELETE FROM engines WHERE id = $1`, [ids3.engine]);
      await del(`DELETE FROM transmissions WHERE id = $1`, [ids3.transmission]);
      await del(`DELETE FROM drivetrains WHERE id = $1`, [ids3.drivetrain]);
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

  /* The defect this pins: the stored Arabic name and the same name typed with hyphens
     were two different strings to the comparison, so the hyphenated spelling answered
     nothing. The fixture is the stored alias, not an invented one, and the three
     spellings have to answer the same non-empty set of ids. */
  it('answers the Arabic name typed with hyphens like the spaced and Latin ones', async () => {
    const hyphenated = await search('بي-ام-دبليو').expect(200);
    const spaced = await search('بي ام دبليو').expect(200);
    const latin = await search('BMW').expect(200);

    // The rule itself: a hyphen is a space, so the hyphenated query is the spaced one.
    expect(hyphenated.body.normalized).toBe('بي ام دبليو');
    expect(hyphenated.body.terms).toEqual(spaced.body.terms);
    expect(hyphenated.body.terms).toEqual(expect.arrayContaining(['bmw', 'بي ام دبليو']));

    const answerIds = (body: { items: { id: string }[] }): string[] =>
      body.items.map((i) => i.id).sort();
    expect(answerIds(hyphenated.body).length).toBeGreaterThan(0);
    expect(answerIds(hyphenated.body)).toContain(ids.bmwBrand);
    expect(answerIds(hyphenated.body)).toEqual(answerIds(spaced.body));
    expect(answerIds(hyphenated.body)).toEqual(answerIds(latin.body));
  });

  /* Direction (a) of the stored side: the Arabic name is stored with a dash and the
     reader types a space. Normalizing the query alone cannot answer this, because the
     operand that carries the dash is the stored one. */
  it('finds a name stored with a dash when the query types a space', async () => {
    const spaced = await search('داش ستور').expect(200);
    const dashed = await search('داش-ستور').expect(200);
    const answerIds = (body: { items: { id: string }[] }): string[] =>
      body.items.map((i) => i.id).sort();
    expect(answerIds(spaced.body).length).toBeGreaterThan(0);
    expect(answerIds(spaced.body)).toContain(ids.dashBrand);
    expect(answerIds(spaced.body)).toEqual(answerIds(dashed.body));
  });

  /* Direction (b): the name is stored with spaces and the reader types a dash. */
  it('finds a name stored with a space when the query types a dash', async () => {
    const dashed = await search('سبيس-ستور').expect(200);
    const spaced = await search('سبيس ستور').expect(200);
    const answerIds = (body: { items: { id: string }[] }): string[] =>
      body.items.map((i) => i.id).sort();
    expect(answerIds(dashed.body).length).toBeGreaterThan(0);
    expect(answerIds(dashed.body)).toContain(ids.spaceBrand);
    expect(answerIds(dashed.body)).toEqual(answerIds(spaced.body));
  });

  it('finds a brand whose only Arabic name is a translation row', async () => {
    const res = await search('شيري').expect(200);
    expect(res.body.items.map((i: { title: string }) => i.title)).toContain('Chery');
  });

  it('answers a bare vehicle word with the whole catalogue', async () => {
    const res = await search('سيارة').expect(200);
    expect(res.body.concepts).toContain('vehicle');
    const vehicles = res.body.items.filter((i: { kind: string }) => i.kind === 'vehicle');
    /* Five seeded cars plus the four fixture configurations above. */
    expect(vehicles.length).toBe(9);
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

  /* A wildcard-only query must answer nothing on both entry points. The dash rule turns an
     underscore into a space, so "%_%" folds to "% %" and then loses its "%": without the
     collapse and trim that follow the removal, that leaves one space, and a term of one
     space matches almost the whole catalogue through LIKE '% %'. */
  it('treats LIKE metacharacters as text, not as a pattern', async () => {
    for (const q of ['%', '_', '%%', '%_%', '%_', '_%', '\\%_', '%%_%%', '_ _', '% - %']) {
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
      /* The dash rule, on both sides of the same table: the class the order names, the
         two marks it does not name, and the compatibility forms NFKC folds into the
         class. If the TS rule and the SQL rule ever read these differently, this loop
         is where it shows. */
      'بي-ام-دبليو',
      'C\u2010Class',
      'C\u2011Class',
      'C\u2012Class',
      'C\u2013Class',
      'C\u2014Class',
      'C_Class',
      'C\u2015Class',
      'C\u2212Class',
      'C\uFF0DClass',
      'C\uFE63Class',
      'C\uFE58Class',
      /* A dash at either end: the fold trims what the rule leaves behind, the way
         search_normalize()'s btrim does, so the two sides still agree there. */
      '-C',
      'C-',
      '--C--',
      ' C- ',
      'بي-ام-دبليو-',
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

  it('folds the class the order names to a space, by code point', async () => {
    /* The class is the order's, exactly: U+002D, U+2010..U+2012, U+2013, U+2014, U+005F.
       Asserted on code points rather than on text, so a collation or a client encoding
       cannot make a wrong answer look right. */
    const norm = async (value: string) => {
      const row = await db.query<{ v: string }>('SELECT search_normalize($1) AS v', [value]);
      return [...row.rows[0].v].map((c) => c.codePointAt(0));
    };
    const folded = [0x63, 0x20, 0x63, 0x6c, 0x61, 0x73, 0x73]; // c space c l a s s
    for (const dash of [0x002d, 0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x005f]) {
      expect({ dash, cps: await norm(`C${String.fromCodePoint(dash)}Class`) }).toEqual({
        dash,
        cps: folded,
      });
    }
  });

  it('leaves U+2015 and U+2212 exactly as they are', async () => {
    /* They are outside the class and stay themselves. unaccent() would fold both to
       U+002D, so 0055 carries them across that step as sentinels and puts them back; this
       is the assertion that fails if that protection is ever dropped. NFKC folds the
       superscript and subscript minus (U+207B, U+208B) onto U+2212 first, so they arrive
       at the same result without the class widening to them. */
    const norm = async (value: string) => {
      const row = await db.query<{ v: string }>('SELECT search_normalize($1) AS v', [value]);
      return [...row.rows[0].v].map((c) => c.codePointAt(0));
    };
    const kept = (mark: number) => [0x63, mark, 0x63, 0x6c, 0x61, 0x73, 0x73];
    for (const outside of [0x2015, 0x2212]) {
      expect(await norm(`C${String.fromCodePoint(outside)}Class`)).toEqual(kept(outside));
    }
    for (const compat of [0x207b, 0x208b]) {
      expect(await norm(`C${String.fromCodePoint(compat)}Class`)).toEqual(kept(0x2212));
    }
  });

  it('folds a dash inside words and at either end, and leaves U+2015 where it stood', async () => {
    /* The database ends with a trim, so the space a dash at either end leaves is gone on
       this side; the API keeps it in normalizeSearchText and trims in ArabicNormalizer,
       which is what the parity loop above compares. */
    const norm = async (value: string) => {
      const row = await db.query<{ v: string }>('SELECT search_normalize($1) AS v', [value]);
      return [...row.rows[0].v].map((c) => c.codePointAt(0));
    };
    expect(await norm('Mercedes\u2014Benz')).toEqual(
      [...'mercedes benz'].map((c) => c.codePointAt(0)),
    );
    expect(await norm('Mercedes\u2015Benz')).toEqual(
      [...'mercedes\u2015benz'].map((c) => c.codePointAt(0)),
    );
    expect(await norm('C-')).toEqual([0x63]);
    expect(await norm('-C')).toEqual([0x63]);
    expect(await norm('C\u2015')).toEqual([0x63, 0x2015]);
    expect(await norm('\u2015C')).toEqual([0x2015, 0x63]);
  });

  it('passes a private-use character through untouched, and still folds the hyphen beside it', async () => {
    /* Nothing stands in for U+2015/U+2212, so a private-use character in the input is
       just another character: the database returns U+E000 and U+E001 as they came. The
       ordinary hyphen next to them is not an exception to the dash rule; it folds to a
       space like any other member of the class. */
    const norm = async (value: string) => {
      const row = await db.query<{ v: string }>('SELECT search_normalize($1) AS v', [value]);
      return [...row.rows[0].v].map((c) => c.codePointAt(0));
    };
    expect(await norm('\uE000')).toEqual([0xe000]);
    expect(await norm('\uE001')).toEqual([0xe001]);
    expect(await norm('\uE000\uE001')).toEqual([0xe000, 0xe001]);
    expect(await norm('A\uE000\u2015\uE001\u2212-B')).toEqual([
      0x61, 0xe000, 0x2015, 0xe001, 0x2212, 0x20, 0x62,
    ]);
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

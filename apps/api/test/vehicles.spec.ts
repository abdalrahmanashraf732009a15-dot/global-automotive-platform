import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, pool } from './helpers';

describe('vehicles', () => {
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

  it('lists the 5 seeded vehicles with the effective content level', async () => {
    const res = await get('/vehicles').expect(200);
    expect(res.body.total).toBe(5);
    expect(res.body.items).toHaveLength(5);
    for (const v of res.body.items) {
      expect(v.contentLevel).toBe(1);
      expect(v.verificationStatus).toBe('verified');
    }
  });

  it('filters by make, year and minLevel, and pages', async () => {
    expect((await get('/vehicles?make=honda').expect(200)).body.total).toBe(2);
    expect((await get('/vehicles?year=2024').expect(200)).body.total).toBe(3);
    expect((await get('/vehicles?make=honda&year=2023').expect(200)).body.items[0].model).toBe(
      'Civic Type R',
    );
    expect((await get('/vehicles?minLevel=2').expect(200)).body.total).toBe(0);
    const page = (await get('/vehicles?take=2&skip=4').expect(200)).body;
    expect(page.items).toHaveLength(1);
    expect(page.total).toBe(5);
  });

  it('searches by make, by model and by part of a name, whatever the case', async () => {
    expect((await get('/vehicles?q=honda').expect(200)).body.total).toBe(2);
    const civic = (await get('/vehicles?q=CIVIC').expect(200)).body;
    expect(civic.total).toBe(1);
    expect(civic.items[0].model).toBe('Civic Type R');
    expect((await get('/vehicles?q=civic').expect(200)).body.total).toBe(1);
    expect((await get('/vehicles?q=musta').expect(200)).body.total).toBe(1);
  });

  it('a search never returns a row from a market other than the selected one', async () => {
    // Honda is a US-market make in the seed, so the same search under EU must find nothing
    // rather than fall back to the unfiltered catalogue.
    expect((await get('/vehicles?q=honda&market=US').expect(200)).body.total).toBe(2);
    expect((await get('/vehicles?q=honda&market=EU').expect(200)).body.total).toBe(0);
    expect((await get('/vehicles?q=honda&market=AE').expect(200)).body.total).toBe(0);
  });

  it('returns an empty page, not an error, when nothing matches', async () => {
    const res = await get('/vehicles?q=zzzznotacar').expect(200);
    expect(res.body).toMatchObject({ total: 0, items: [], take: 20, skip: 0 });
  });

  it('keeps the search inside the pagination: a filtered page reports the filtered total', async () => {
    const res = (await get('/vehicles?q=honda&take=1&skip=0').expect(200)).body;
    expect(res.total).toBe(2);
    expect(res.items).toHaveLength(1);
  });

  it('lists the markets it serves and says which of them hold real data', async () => {
    const res = (await get('/vehicles/markets').expect(200)).body;
    const byCode = Object.fromEntries(
      (res.markets as { code: string }[]).map((m) => [m.code, m as Record<string, unknown>]),
    );
    // First launch (owner, 2026-12-08, migration 0019): Egypt, the Emirates and Saudi Arabia are
    // served; Kuwait, Qatar, Bahrain and Oman stay in the table and out of the launch.
    for (const code of ['EG', 'SA', 'AE']) {
      expect(byCode[code]).toBeDefined();
      expect(byCode[code].inScope).toBe(true);
    }
    for (const code of ['KW', 'QA', 'BH', 'OM']) {
      expect(byCode[code]).toBeDefined();
      expect(byCode[code].inScope).toBe(false);
    }
    // The seed holds US and EU rows, so those two have data; the GCC markets with no rows are
    // listed and empty, and the API says so rather than implying coverage.
    expect(byCode.US.hasData).toBe(true);
    for (const code of ['AE', 'KW', 'QA', 'BH', 'OM']) {
      expect(byCode[code].hasData).toBe(false);
      expect(byCode[code].trims).toBe(0);
    }
  });

  it('the market decides visibility: a car in a market outside the scope stays in the database but is not listed', async () => {
    const before = (await get('/vehicles').expect(200)).body;
    const eu = (await get('/vehicles?market=EU').expect(200)).body;
    expect(eu.total).toBe(1);
    const hiddenId = eu.items[0].id as string;
    const makeSlug = eu.items[0].makeSlug as string;
    await db.query(`UPDATE markets SET in_scope = false WHERE code = 'EU'`);
    try {
      const after = (await get('/vehicles').expect(200)).body;
      expect(after.total).toBe(before.total - 1);
      expect((after.items as { id: string }[]).map((v) => v.id)).not.toContain(hiddenId);
      // asking for the market explicitly narrows inside the scope; it cannot widen it
      expect((await get('/vehicles?market=EU').expect(200)).body.total).toBe(0);
      // search, brand filter, facets and the brand list all honour the same scope
      expect((await get('/vehicles?q=mustang').expect(200)).body.total).toBe(0);
      expect((await get(`/vehicles?make=${makeSlug}`).expect(200)).body.total).toBe(0);
      const brands = (await get('/vehicles/brands').expect(200)).body.brands as { slug: string }[];
      expect(brands.map((b) => b.slug)).not.toContain(makeSlug);
      const facetYears = (after.facets.year as { value: number; count: number }[]).reduce(
        (n, y) => n + y.count,
        0,
      );
      expect(facetYears + after.facets.yearMissing).toBe(after.total);
      // the record is not deleted: the row is still there and its page still answers
      const rows = await db.query(
        `SELECT count(*)::int n FROM vehicle_configurations WHERE id = $1`,
        [hiddenId],
      );
      expect(rows.rows[0].n).toBe(1);
      await get(`/vehicles/${hiddenId}`).expect(200);
    } finally {
      await db.query(`UPDATE markets SET in_scope = true WHERE code = 'EU'`);
    }
    // Back in scope, it is listed again: the market is the only thing that changed.
    expect((await get('/vehicles').expect(200)).body.total).toBe(before.total);
  });

  it('a market outside the launch asked for by name answers unavailable, with no cars from another market', async () => {
    const all = (await get('/vehicles').expect(200)).body;
    expect(all.total).toBeGreaterThan(0);
    for (const code of ['DE', 'ME', 'KW', 'zz']) {
      const res = await get(`/vehicles?market=${code}`).expect(200);
      expect(res.body.marketStatus).toBe('unavailable');
      expect(res.body.total).toBe(0);
      expect(res.body.items).toEqual([]);
      expect(res.body.facets.year).toEqual([]);
    }
    // a launch market with no rows says no_data, and is not "unavailable"
    expect((await get('/vehicles?market=AE').expect(200)).body.marketStatus).toBe('no_data');
    // no market filter: no status field at all
    expect(all.marketStatus).toBeUndefined();
  });

  it('a market filter returns that market only, and an empty market returns nothing', async () => {
    const all = (await get('/vehicles').expect(200)).body;
    const us = (await get('/vehicles?market=US').expect(200)).body;
    const eu = (await get('/vehicles?market=EU').expect(200)).body;
    expect(us.total).toBeGreaterThan(0);
    expect(us.total + eu.total).toBe(all.total);
    for (const item of us.items) {
      const detail = (await get(`/vehicles/${item.id}`).expect(200)).body;
      expect(detail.market).toBe('US');
    }
    expect((await get('/vehicles?market=AE').expect(200)).body.total).toBe(0);
  });

  it('take=0 returns the counts and no rows', async () => {
    const page = (await get('/vehicles').expect(200)).body;
    const res = (await get('/vehicles?take=0').expect(200)).body;
    expect(res.take).toBe(0);
    expect(res.items).toEqual([]);
    expect(res.total).toBe(page.total);
    expect(res.facets).toEqual(page.facets);
  });

  it('rejects bad query values with VALIDATION_FAILED', async () => {
    for (const q of ['take=101', 'year=1800', 'minLevel=9', 'make=Honda%20Motor', 'bogus=1']) {
      const res = await get(`/vehicles?${q}`).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(Array.isArray(res.body.details)).toBe(true);
    }
  });

  it('GET /vehicles/:id returns detail, sources and empty media', async () => {
    const list = (await get('/vehicles?make=ford').expect(200)).body;
    const res = await get(`/vehicles/${list.items[0].id}`).expect(200);
    expect(res.body).toMatchObject({
      make: 'Ford',
      model: 'Mustang',
      year: 2024,
      market: 'EU',
      contentLevel: 1,
    });
    expect(res.body.engine).toMatchObject({ displacementCc: 5038, torqueNm: 540, cylinders: 8 });
    expect(res.body.dimensions).toMatchObject({
      wheelbaseMm: 2719,
      lengthMm: 4810,
      widthMm: 1916,
      heightMm: null,
    });
    expect(res.body.media).toEqual([]);
    expect(res.body.sources[0].url).toMatch(/^https:\/\/www\.fromtheroad\.ford\.com\//);
  });

  it('a vehicle with no dimensions in its source returns dimensions null (GR86)', async () => {
    const list = (await get('/vehicles?make=toyota').expect(200)).body;
    const res = await get(`/vehicles/${list.items[0].id}`).expect(200);
    expect(res.body.dimensions).toBeNull();
    expect(res.body.engine.powerHp).toBe(228);
  });

  it('404 VEHICLE_NOT_FOUND for an unknown id and 400 for a malformed id', async () => {
    const res = await get(`/vehicles/${randomUUID()}`).expect(404);
    expect(res.body).toMatchObject({ statusCode: 404, code: 'VEHICLE_NOT_FOUND' });
    await get('/vehicles/not-a-uuid').expect(400);
  });
});

describe('licence and content-level rules enforced by the API (C6)', () => {
  let app: INestApplication;
  let db: Pool;
  let vcId: string;
  let pyId: string;
  let trimId: string;
  let genId: string;
  const ids = {
    evidence: randomUUID(),
    image: randomUUID(),
    license: randomUUID(),
    model: randomUUID(),
    adminUser: randomUUID(),
  };

  beforeAll(async () => {
    app = await createApp();
    db = pool();
    const r = await db.query<{ vc: string; py: string; t: string; g: string }>(
      `SELECT vc.id vc, py.id py, t.id t, g.id g FROM vehicle_configurations vc JOIN trims t ON t.id=vc.trim_id
       JOIN production_years py ON py.id=t.production_year_id JOIN generations g ON g.id=py.generation_id
       JOIN vehicle_models m ON m.id=g.model_id WHERE m.slug='honda-civic-type-r'`,
    );
    ({ vc: vcId, py: pyId, t: trimId, g: genId } = r.rows[0]);
    await db.query(`INSERT INTO users (id, email) VALUES ($1,'verifier@example.test')`, [
      ids.adminUser,
    ]);
    await db.query(
      `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256) VALUES ($1,'k/evidence.pdf','application/pdf',1,repeat('a',64))`,
      [ids.evidence],
    );
    await db.query(
      `INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed, attribution_required, attribution_text, verification_status, verified_by, verified_at, evidence_media_asset_id)
       VALUES ($1,'CC-BY-4.0','https://example.test/license','Test author',true,true,'Photo by Test author, CC BY 4.0','verified',$2,now(),$3)`,
      [ids.license, ids.adminUser, ids.evidence],
    );
    await db.query(
      `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256, alt_text, license_id, status) VALUES ($1,'k/photo.jpg','image/jpeg',1,repeat('b',64),'Test photo',$2,'published')`,
      [ids.image, ids.license],
    );
    await db.query(
      `INSERT INTO vehicle_images (production_year_id, trim_id, media_asset_id, view_type, is_primary, license_id, status) VALUES ($1,$2,$3,'exterior',true,$4,'published')`,
      [pyId, trimId, ids.image, ids.license],
    );
  });

  afterAll(async () => {
    await db.query('ALTER TABLE vehicle_configurations DISABLE TRIGGER trg_vcfg_level_guard');
    await db.query('UPDATE vehicle_configurations SET content_level = 1 WHERE id = $1', [vcId]);
    await db.query('ALTER TABLE vehicle_configurations ENABLE TRIGGER trg_vcfg_level_guard');
    await db.query('ALTER TABLE asset_licenses DISABLE TRIGGER trg_license_revocation_guard');
    await db.query('DELETE FROM vehicle_3d_models WHERE id = $1', [ids.model]);
    await db.query('DELETE FROM vehicle_images WHERE media_asset_id = $1', [ids.image]);
    await db.query('DELETE FROM media_assets WHERE id = $1', [ids.image]);
    await db.query('DELETE FROM asset_licenses WHERE id = $1', [ids.license]);
    await db.query('ALTER TABLE asset_licenses ENABLE TRIGGER trg_license_revocation_guard');
    await db.query('DELETE FROM media_assets WHERE id = $1', [ids.evidence]);
    await db.query('DELETE FROM users WHERE id = $1', [ids.adminUser]);
    await db.end();
    await app.close();
  });

  const detail = async () =>
    (await request(app.getHttpServer()).get(`/vehicles/${vcId}`).expect(200)).body;

  it('with an approved licensed image the level can be 2 and the image is served with its licence', async () => {
    await db.query('UPDATE vehicle_configurations SET content_level = 2 WHERE id = $1', [vcId]);
    const d = await detail();
    expect(d.contentLevel).toBe(2);
    expect(d.media).toHaveLength(1);
    expect(d.media[0].license).toMatchObject({
      licenseType: 'CC-BY-4.0',
      attributionText: 'Photo by Test author, CC BY 4.0',
    });
    expect(
      (await request(app.getHttpServer()).get('/vehicles?minLevel=2').expect(200)).body.total,
    ).toBe(1);
  });

  it('a stored level above the evidence is capped: 4 stored with no licensed 3D model shows 2', async () => {
    await db.query('ALTER TABLE vehicle_configurations DISABLE TRIGGER trg_vcfg_level_guard');
    await db.query('UPDATE vehicle_configurations SET content_level = 4 WHERE id = $1', [vcId]);
    await db.query('ALTER TABLE vehicle_configurations ENABLE TRIGGER trg_vcfg_level_guard');
    const d = await detail();
    expect(d.storedContentLevel).toBe(4);
    expect(d.contentLevel).toBe(2);
  });

  it('with an approved licensed 3D model the stored level 4 is shown', async () => {
    await db.query(
      `INSERT INTO vehicle_3d_models (id, generation_id, name, status, license_id, poly_count) VALUES ($1,$2,'Test model','published',$3,250000)`,
      [ids.model, genId, ids.license],
    );
    expect((await detail()).contentLevel).toBe(4);
  });

  it('when the licence loses approval the API drops the media and the level, even if rows still say published', async () => {
    await db.query('ALTER TABLE asset_licenses DISABLE TRIGGER trg_license_revocation_guard');
    await db.query(`UPDATE asset_licenses SET verification_status = 'in_review' WHERE id = $1`, [
      ids.license,
    ]);
    const d = await detail();
    expect(d.media).toEqual([]);
    expect(d.contentLevel).toBe(1);
    await db.query(`UPDATE asset_licenses SET verification_status = 'verified' WHERE id = $1`, [
      ids.license,
    ]);
    await db.query('ALTER TABLE asset_licenses ENABLE TRIGGER trg_license_revocation_guard');
    expect((await detail()).media).toHaveLength(1);
  });
});

/**
 * Review item 2c: fitment must be scoped to the generation, not to the model.
 *
 * Two records of the SAME model in the SAME market, differing only by generation. A licensed
 * 3D model is fitted to the first generation alone. The first record may show level 5; the
 * second must stay at 2, because the model belongs to a different generation. If the query
 * ever dropped the generation_id condition, the second record would rise to 5 and this fails.
 */
describe('fitment is scoped to the generation, not the model (generation_id)', () => {
  let app: INestApplication;
  let db: Pool;
  const ids = {
    evidence: randomUUID(),
    license: randomUUID(),
    imageA: randomUUID(),
    imageB: randomUUID(),
    model: randomUUID(),
    user: randomUUID(),
    genB: randomUUID(),
    pyB: randomUUID(),
    trimB: randomUUID(),
    vcB: randomUUID(),
  };
  let vcA = '';
  let genA = '';

  beforeAll(async () => {
    app = await createApp();
    db = pool();
    const r = await db.query<{
      vc: string;
      gen: string;
      py: string;
      trim: string;
      market: string;
      model: string;
      engine: string;
      transmission: string;
      drivetrain: string;
    }>(
      `SELECT vc.id vc, g.id gen, py.id py, t.id trim, py.market_id market, g.model_id model,
              vc.engine_configuration_id engine, vc.transmission_id transmission, vc.drivetrain_id drivetrain
         FROM vehicle_configurations vc
         JOIN trims t ON t.id = vc.trim_id
         JOIN production_years py ON py.id = t.production_year_id
         JOIN generations g ON g.id = py.generation_id
         JOIN vehicle_models m ON m.id = g.model_id
        WHERE m.slug = 'mazda-mx-5-miata'`,
    );
    const row = r.rows[0];
    vcA = row.vc;
    genA = row.gen;

    // A second generation of the same model, same market: the generation is the only difference.
    await db.query(
      `INSERT INTO generations (id, model_id, code, name, start_year) VALUES ($1,$2,'ND-TEST','Test generation',2026)`,
      [ids.genB, row.model],
    );
    await db.query(
      `INSERT INTO production_years (id, generation_id, market_id, model_year) VALUES ($1,$2,$3,2026)`,
      [ids.pyB, ids.genB, row.market],
    );
    await db.query(
      `INSERT INTO trims (id, production_year_id, name, status) VALUES ($1,$2,'Test trim','published')`,
      [ids.trimB, ids.pyB],
    );

    await db.query(`INSERT INTO users (id, email) VALUES ($1,'fitment@example.test')`, [ids.user]);
    await db.query(
      `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256) VALUES ($1,'k/fitment.pdf','application/pdf',1,repeat('c',64))`,
      [ids.evidence],
    );
    await db.query(
      `INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed, attribution_required, attribution_text, verification_status, verified_by, verified_at, evidence_media_asset_id)
       VALUES ($1,'CC-BY-4.0','https://example.test/fitment-license','Test author',true,true,'Photo by Test author, CC BY 4.0','verified',$2,now(),$3)`,
      [ids.license, ids.user, ids.evidence],
    );
    for (const [asset, py, trim, letter] of [
      [ids.imageA, row.py, row.trim, 'a'],
      [ids.imageB, ids.pyB, ids.trimB, 'b'],
    ] as const) {
      await db.query(
        `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256, alt_text, license_id, status)
         VALUES ($1,$2,'image/jpeg',1,repeat('d',64),'Test photo',$3,'published')`,
        [asset, `k/fitment-${letter}.jpg`, ids.license],
      );
      await db.query(
        `INSERT INTO vehicle_images (production_year_id, trim_id, media_asset_id, view_type, is_primary, license_id, status)
         VALUES ($1,$2,$3,'exterior',false,$4,'published')`,
        [py, trim, asset, ids.license],
      );
    }

    // The second record stores 2, which is what its own evidence allows.
    await db.query(
      `INSERT INTO vehicle_configurations (id, trim_id, engine_configuration_id, transmission_id, drivetrain_id, is_default, content_level, verification_status, row_identity)
       VALUES ($1,$2,$3,$4,$5,true,2,'verified',format('%s|seed|%s|%s|%s',$2::uuid,$3::uuid,$4::uuid,$5::uuid))`,
      [ids.vcB, ids.trimB, row.engine, row.transmission, row.drivetrain],
    );

    // One licensed model, fitted to generation A with no trim restriction.
    await db.query(
      `INSERT INTO vehicle_3d_models (id, generation_id, name, status, license_id, poly_count) VALUES ($1,$2,'Generation A model','published',$3,250000)`,
      [ids.model, genA, ids.license],
    );

    // Both records store 5. That is the only way this test can catch the regression it exists
    // for: if the fitment query ever stopped filtering on generation_id, the second record would
    // be computed as 5 and stay 5, instead of being capped at the 2 its own evidence allows.
    await db.query('ALTER TABLE vehicle_configurations DISABLE TRIGGER trg_vcfg_level_guard');
    await db.query(`UPDATE vehicle_configurations SET content_level = 5 WHERE id = ANY($1)`, [
      [vcA, ids.vcB],
    ]);
    await db.query('ALTER TABLE vehicle_configurations ENABLE TRIGGER trg_vcfg_level_guard');
  });

  afterAll(async () => {
    await db.query('ALTER TABLE vehicle_configurations DISABLE TRIGGER trg_vcfg_level_guard');
    await db.query(`UPDATE vehicle_configurations SET content_level = 1 WHERE id = $1`, [vcA]);
    await db.query('ALTER TABLE vehicle_configurations ENABLE TRIGGER trg_vcfg_level_guard');
    await db.query('ALTER TABLE asset_licenses DISABLE TRIGGER trg_license_revocation_guard');
    await db.query('DELETE FROM vehicle_3d_models WHERE id = $1', [ids.model]);
    await db.query('DELETE FROM vehicle_images WHERE media_asset_id = ANY($1)', [
      [ids.imageA, ids.imageB],
    ]);
    await db.query('DELETE FROM vehicle_configurations WHERE id = $1', [ids.vcB]);
    await db.query('DELETE FROM media_assets WHERE id = ANY($1)', [[ids.imageA, ids.imageB]]);
    await db.query('DELETE FROM asset_licenses WHERE id = $1', [ids.license]);
    await db.query('ALTER TABLE asset_licenses ENABLE TRIGGER trg_license_revocation_guard');
    await db.query('DELETE FROM media_assets WHERE id = $1', [ids.evidence]);
    await db.query('DELETE FROM trims WHERE id = $1', [ids.trimB]);
    await db.query('DELETE FROM production_years WHERE id = $1', [ids.pyB]);
    await db.query('DELETE FROM generations WHERE id = $1', [ids.genB]);
    await db.query('DELETE FROM users WHERE id = $1', [ids.user]);
    await db.end();
    await app.close();
  });

  const levelOf = async (id: string) =>
    (await request(app.getHttpServer()).get(`/vehicles/${id}`).expect(200)).body;

  it('a model fitted to generation A raises generation A to its stored level', async () => {
    const a = await levelOf(vcA);
    expect(a.storedContentLevel).toBe(5);
    expect(a.contentLevel).toBe(5);
  });

  it('the same model does NOT raise the other generation of the same model', async () => {
    const b = await levelOf(ids.vcB);
    expect(b.storedContentLevel).toBe(5);
    expect(b.contentLevel).toBe(2);
  });
});

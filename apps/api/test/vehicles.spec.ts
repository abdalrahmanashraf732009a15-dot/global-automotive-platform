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

  it('rejects bad query values with VALIDATION_FAILED', async () => {
    for (const q of [
      'take=0',
      'take=101',
      'year=1800',
      'minLevel=9',
      'make=Honda%20Motor',
      'bogus=1',
    ]) {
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

import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, pool, v1 } from './helpers';

/**
 * Stage 04 criterion 3: interior camera views were SQL only. This exercises the API
 * surface over camera_presets for a model that has the three interior views the
 * criterion names (driver, dashboard, seats) plus one exterior view.
 *
 * The seeded database has generations but no vehicle_3d_models rows, so the model and
 * its presets are created here and removed again. Nothing is left behind.
 */
describe('studio camera presets', () => {
  let app: INestApplication;
  let db: Pool;
  const modelId = randomUUID();
  const licenceId = randomUUID();
  const evidenceId = randomUUID();
  const actorId = randomUUID();

  beforeAll(async () => {
    app = await createApp();
    db = pool();
    const gen = await db.query<{ id: string }>(
      'SELECT id FROM generations ORDER BY sort_order LIMIT 1',
    );
    /* The presets route serves only a published model under an approved
       licence (the GLB licence gate), so the fixture is one: a 3D-scoped
       CC-BY licence with evidence, approved by a real actor. */
    await db.query(
      `INSERT INTO users (id, email, status) VALUES ($1,'camera@example.test','active')`,
      [actorId],
    );
    await db.query(
      `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256)
       VALUES ($1,'k/camera-evidence.pdf','application/pdf',1,repeat('e',64))`,
      [evidenceId],
    );
    await db.query(
      `INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed, attribution_required, attribution_text, evidence_media_asset_id, license_scope)
       VALUES ($1,'CC-BY-4.0','https://example.test/camera-license','Test author',true,true,'Model by Test author, CC BY 4.0',$2,'3d')`,
      [licenceId, evidenceId],
    );
    await db.query(`SELECT fn_approve_verified('asset_licenses', $1, 90, $2, 'API test fixture')`, [
      licenceId,
      actorId,
    ]);
    await db.query(
      `INSERT INTO vehicle_3d_models (id, generation_id, name, status, license_id, poly_count)
       VALUES ($1, $2, 'criterion-3 test model', 'published', $3, 250000)`,
      [modelId, gen.rows[0].id, licenceId],
    );
    const presets: [string, string, number, number[], number[]][] = [
      ['exterior_front_quarter', 'exterior', 0, [5, 2.2, 6], [0, 1, 0]],
      ['interior_driver', 'interior', 1, [0.35, 1.15, -0.2], [0, 1.05, -1.6]],
      ['interior_dashboard', 'interior', 2, [0, 1.1, -0.4], [0, 1.0, -1.4]],
      ['interior_seats', 'interior', 3, [0, 1.5, -2.6], [0, 0.9, 0.2]],
    ];
    for (const [code, kind, sort, position, target] of presets) {
      await db.query(
        `INSERT INTO camera_presets (vehicle_3d_model_id, code, kind, position, target, sort_order)
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6)`,
        [modelId, code, kind, JSON.stringify(position), JSON.stringify(target), sort],
      );
    }
  });

  afterAll(async () => {
    await db.query('DELETE FROM vehicle_3d_models WHERE id = $1', [modelId]);
    await db.query('ALTER TABLE asset_licenses DISABLE TRIGGER trg_license_revocation_guard');
    await db.query('DELETE FROM asset_licenses WHERE id = $1', [licenceId]);
    await db.query('ALTER TABLE asset_licenses ENABLE TRIGGER trg_license_revocation_guard');
    await db.query('DELETE FROM media_assets WHERE id = $1', [evidenceId]);
    await db.query('DELETE FROM users WHERE id = $1', [actorId]);
    await db.end();
    await app.close();
  });

  const get = (path: string) => request(app.getHttpServer()).get(v1(path));

  it('lists exterior and the three named interior views', async () => {
    const r = await get(`/studio/models/${modelId}/camera-presets`).expect(200);
    expect(r.body.modelId).toBe(modelId);
    expect(r.body.items).toHaveLength(4);
    expect(r.body.interiorCount).toBe(3);
    expect(r.body.items.map((i: { code: string }) => i.code)).toEqual([
      'exterior_front_quarter',
      'interior_driver',
      'interior_dashboard',
      'interior_seats',
    ]);
    const driver = r.body.items[1];
    expect(driver.position).toHaveLength(3);
    expect(driver.fov).toBe(40);
  });

  it('narrows to interior views when asked', async () => {
    const r = await get(`/studio/models/${modelId}/camera-presets?kind=interior`).expect(200);
    expect(r.body.kind).toBe('interior');
    expect(r.body.items).toHaveLength(3);
    expect(r.body.items.every((i: { kind: string }) => i.kind === 'interior')).toBe(true);
  });

  it('400s on a kind that is not exterior or interior', async () => {
    const r = await get(`/studio/models/${modelId}/camera-presets?kind=cabin`).expect(400);
    expect(r.body.message).toMatch(/exterior or interior/);
  });

  it('404s for a model that does not exist, rather than an empty list', async () => {
    const r = await get(`/studio/models/${randomUUID()}/camera-presets`).expect(404);
    expect(r.body.message).toMatch(/does not exist/);
  });
});

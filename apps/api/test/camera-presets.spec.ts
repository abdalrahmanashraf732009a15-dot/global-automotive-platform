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

  beforeAll(async () => {
    app = await createApp();
    db = pool();
    const gen = await db.query<{ id: string }>(
      'SELECT id FROM generations ORDER BY sort_order LIMIT 1',
    );
    await db.query(
      `INSERT INTO vehicle_3d_models (id, generation_id, name, status)
       VALUES ($1, $2, 'criterion-3 test model', 'draft')`,
      [modelId, gen.rows[0].id],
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

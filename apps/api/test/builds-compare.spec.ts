import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, createUser, pool, v1 } from './helpers';

/**
 * The A-B comparison surface. The SQL function compare_builds already had tests at the
 * database level (constraint_tests.sql, 'standard 3: compare_builds runs on two stored
 * configurations'); these cover the API layer's own decisions: an id that does not exist
 * is a 404, a malformed id never reaches the database, and - Stage 04 IDOR fix - a caller
 * who is not allowed to read both builds is refused, in both directions.
 */

const PW = 'compare-s5sA8T6tr6YEoK7n';

describe('builds compare', () => {
  let app: INestApplication;
  let db: Pool;
  let ownerTok: string;
  let strangerTok: string;
  let ownBuildA: string;
  let ownBuildB: string;
  let strangerBuild: string;
  let privateBuild: string;
  let unlistedBuild: string;
  const modelIds: string[] = [];
  const buildIds: string[] = [];

  const savedGarageEnv = process.env.VISION_GARAGE;

  beforeAll(async () => {
    /* Saved builds sit behind the garage surface (closed by default); open it
       explicitly for this non-production suite, as the contract suite does.
       The closed 403 is proven in the contract/store-hidden suites. */
    process.env.VISION_GARAGE = 'open';
    app = await createApp();
    db = pool();
    const ownerId = await createUser(db, 's04-compare-owner@example.test', PW);
    const strangerId = await createUser(db, 's04-compare-stranger@example.test', PW);

    const login = async (email: string) =>
      (
        await request(app.getHttpServer())
          .post(v1('/auth/login'))
          .set('X-Forwarded-For', `10.11.${Math.floor(Math.random() * 200) + 1}.7`)
          .send({ email, password: PW })
          .expect(200)
      ).body.access as string;
    ownerTok = await login('s04-compare-owner@example.test');
    strangerTok = await login('s04-compare-stranger@example.test');

    // The 0004 trigger requires a build's 3D model to belong to the generation its
    // configuration belongs to, so the model is created against the configuration's own
    // generation.
    const cfg = await db.query<{ config_id: string; generation_id: string }>(
      `SELECT vc.id AS config_id, py.generation_id
         FROM vehicle_configurations vc
         JOIN trims t ON t.id = vc.trim_id
         JOIN production_years py ON py.id = t.production_year_id
        ORDER BY vc.created_at
        LIMIT 1`,
    );
    const modelId = randomUUID();
    modelIds.push(modelId);
    await db.query(
      `INSERT INTO vehicle_3d_models (id, generation_id, name, status)
       VALUES ($1, $2, 's04 compare test model', 'draft')`,
      [modelId, cfg.rows[0].generation_id],
    );
    const makeBuild = async (userId: string, name: string, visibility: string) => {
      const b = await db.query<{ id: string }>(
        `INSERT INTO saved_builds (user_id, vehicle_configuration_id, vehicle_3d_model_id, name, visibility)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [userId, cfg.rows[0].config_id, modelId, name, visibility],
      );
      // compare_builds takes configuration ids, so every build needs one stored version.
      await db.query(
        `INSERT INTO build_configurations (saved_build_id, version_no, config_json)
         VALUES ($1, 1, '{}'::jsonb)`,
        [b.rows[0].id],
      );
      buildIds.push(b.rows[0].id);
      return b.rows[0].id;
    };
    ownBuildA = await makeBuild(ownerId, 's04 owner A', 'private');
    ownBuildB = await makeBuild(ownerId, 's04 owner B', 'private');
    privateBuild = await makeBuild(ownerId, 's04 owner private', 'private');
    unlistedBuild = await makeBuild(ownerId, 's04 owner unlisted', 'unlisted');
    strangerBuild = await makeBuild(strangerId, 's04 stranger private', 'private');
  }, 120_000);

  afterAll(async () => {
    await db.query('DELETE FROM build_configurations WHERE saved_build_id = ANY($1::uuid[])', [
      buildIds,
    ]);
    await db.query('DELETE FROM saved_builds WHERE id = ANY($1::uuid[])', [buildIds]);
    await db.query('DELETE FROM vehicle_3d_models WHERE id = ANY($1::uuid[])', [modelIds]);
    await db.end();
    await app.close();
    if (savedGarageEnv === undefined) delete process.env.VISION_GARAGE;
    else process.env.VISION_GARAGE = savedGarageEnv;
  });

  const get = (path: string, token?: string) => {
    const req = request(app.getHttpServer()).get(v1(path));
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it('401s without an access token', async () => {
    const r = await get(`/builds/${ownBuildA}/compare/${ownBuildB}`);
    expect(r.status).toBe(401);
    expect(r.body.code).toBe('MISSING_TOKEN');
  });

  it('400s on an id that is not a UUID, without touching the database', async () => {
    const r = await get(`/builds/not-a-uuid/compare/${randomUUID()}`, ownerTok);
    expect(r.status).toBe(400);
  });

  it('404s when the first build does not exist', async () => {
    const r = await get(`/builds/${randomUUID()}/compare/${randomUUID()}`, ownerTok);
    expect(r.status).toBe(404);
    expect(r.body.message).toMatch(/does not exist/);
  });

  it('403s when the second build belongs to someone else (direction A -> B)', async () => {
    const r = await get(`/builds/${strangerBuild}/compare/${privateBuild}`, strangerTok);
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('BUILD_NOT_READABLE');
    expect(r.body.message).toContain(privateBuild);
  });

  it('403s when the first build belongs to someone else (direction B -> A)', async () => {
    const r = await get(`/builds/${privateBuild}/compare/${strangerBuild}`, strangerTok);
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('BUILD_NOT_READABLE');
    expect(r.body.message).toContain(privateBuild);
  });

  it('200s for the owner comparing two of their own builds', async () => {
    const r = await get(`/builds/${ownBuildA}/compare/${ownBuildB}`, ownerTok);
    expect(r.status).toBe(200);
    expect(r.body.buildA).toBe(ownBuildA);
    expect(r.body.buildB).toBe(ownBuildB);
    expect(Array.isArray(r.body.rows)).toBe(true);
    expect(typeof r.body.changedCount).toBe('number');
  });

  it('200s for a build its owner shared as unlisted', async () => {
    const r = await get(`/builds/${strangerBuild}/compare/${unlistedBuild}`, strangerTok);
    expect(r.status).toBe(200);
    expect(r.body.buildB).toBe(unlistedBuild);
  });
});

import { randomUUID } from 'node:crypto';
import { BadRequestException, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { createApp, pool, v1 } from '../../test/helpers';
import { Db } from '../db/db.module';
import { VdvService } from './vdv.service';

const vehicle = v1('/vdv/configurations');

describe('VDV API and PostgreSQL approval guard', () => {
  let app: INestApplication;
  const db = pool();
  let service: VdvService;
  let actor: string;
  let config: string;
  let token: string;
  const missing = randomUUID();

  beforeAll(async () => {
    app = await createApp();
    service = app.get(VdvService);
    actor = (
      await db.query(
        `INSERT INTO users (email, status) VALUES ('vdv-reviewer@example.test', 'active') RETURNING id`,
      )
    ).rows[0].id;
    await db.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE code = 'admin'
       ON CONFLICT DO NOTHING`,
      [actor],
    );
    config = (await db.query(`SELECT id FROM vehicle_configurations ORDER BY id LIMIT 1`)).rows[0]
      .id;
    token = app.get(JwtService).sign({ sub: actor, roles: [] });
  });

  afterAll(async () => {
    await db.query(
      `UPDATE vehicle_configurations SET verification_status = 'unverified', verified_by = NULL, verified_at = NULL WHERE id = $1 AND verification_status = 'verified'`,
      [config],
    );
    await db.query('DELETE FROM user_roles WHERE user_id = $1', [actor]);
    await db.query('DELETE FROM users WHERE id = $1', [actor]);
    await db.end();
    await app.close();
  });

  it.each(['', '/audit'])('requires genuine JWT for %s', async (suffix) => {
    const url = `${vehicle}/${config}${suffix}`;
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).get(url).auth('not-a-jwt', { type: 'bearer' }).expect(401);
  });

  it('returns unverified and empty history before any decision', async () => {
    const status = await request(app.getHttpServer())
      .get(`${vehicle}/${config}`)
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(status.body).toMatchObject({
      id: config,
      verification_status: 'unverified',
      verified_by: null,
      verified_at: null,
      latest_audit: null,
    });
    const audit = await request(app.getHttpServer())
      .get(`${vehicle}/${config}/audit`)
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(audit.body).toEqual([]);
  });

  it.each(['', '/audit'])(
    'validates ID and reports unknown configuration for %s',
    async (suffix) => {
      await request(app.getHttpServer())
        .get(`${vehicle}/not-a-uuid${suffix}`)
        .auth(token, { type: 'bearer' })
        .expect(400);
      await request(app.getHttpServer())
        .get(`${vehicle}/${missing}${suffix}`)
        .auth(token, { type: 'bearer' })
        .expect(404);
    },
  );

  it.each([89, null, 90.5, 101])('service refuses %s before querying', async (confidence) => {
    const dbSpy = jest.spyOn(app.get(Db), 'query');
    try {
      await expect(
        service.approveVerified('vehicle_configurations', config, confidence, actor),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(dbSpy).not.toHaveBeenCalled();
    } finally {
      dbSpy.mockRestore();
    }
  });

  it('service refuses a missing or blank reason before querying (0073)', async () => {
    const dbSpy = jest.spyOn(app.get(Db), 'query');
    try {
      await expect(
        service.approveVerified('vehicle_configurations', config, 90, actor),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.approveVerified('vehicle_configurations', config, 90, actor, '  '),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(dbSpy).not.toHaveBeenCalled();
    } finally {
      dbSpy.mockRestore();
    }
  });

  it.each([89, null])(
    'PostgreSQL refuses confidence %s with check_violation',
    async (confidence) => {
      await expect(
        db.query(`SELECT public.fn_approve_verified('vehicle_configurations', $1, $2, $3)`, [
          config,
          confidence,
          actor,
        ]),
      ).rejects.toMatchObject({
        code: '23514',
        message: expect.stringContaining(`(got ${confidence ?? '<NULL>'})`),
      });
    },
  );

  it.each(['vehicle_models', null])(
    'PostgreSQL rejects non-allowlisted table %s',
    async (table) => {
      await expect(
        db.query(`SELECT public.fn_approve_verified($1, $2, 90, $3)`, [table, config, actor]),
      ).rejects.toMatchObject({ code: '22023' });
    },
  );

  it('rejects missing records and requires a real actor', async () => {
    await expect(
      service.approveVerified('vehicle_configurations', missing, 90, actor, 'VDV test'),
    ).rejects.toMatchObject({ code: 'P0002' });
    await expect(
      service.approveVerified('vehicle_configurations', config, 90, missing, 'VDV test'),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('blocks direct promotion with unset or client-written audit settings, and blocks direct verified INSERT', async () => {
    const client = await db.connect();
    const update = `UPDATE vehicle_configurations SET verification_status = 'verified', verified_by = $2, verified_at = now() WHERE id = $1`;
    try {
      await expect(client.query(update, [config, actor])).rejects.toMatchObject({ code: '42501' });
      for (const confidence of ['89', '', '90', '100']) {
        await client.query('BEGIN');
        await client.query(
          `SELECT set_config('app.actor', $1, true), set_config('app.confidence', $2, true)`,
          [actor, confidence],
        );
        await expect(client.query(update, [config, actor])).rejects.toMatchObject({
          code: '42501',
        });
        await client.query('ROLLBACK');
      }
      await expect(
        client.query(
          `INSERT INTO asset_licenses (license_type, source_url, source_name, commercial_use_allowed, verification_status, verified_by, verified_at)
         VALUES ('test', 'https://example.test/guard', 'test', false, 'verified', $1, now())`,
          [actor],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  it('approves at 90 using the service, exposes the audit, and refuses changing verification attribution directly', async () => {
    await service.approveVerified('vehicle_configurations', config, 90, actor, 'Isolated VDV test');
    const row = {
      old_status: 'unverified',
      new_status: 'verified',
      confidence_level: 90,
      reviewer: actor,
      reason: 'Isolated VDV test',
    };
    const status = await request(app.getHttpServer())
      .get(`${vehicle}/${config}`)
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(status.body).toMatchObject({
      verification_status: 'verified',
      verified_by: actor,
      verified_at: expect.any(String),
      latest_audit: row,
    });
    const audit = await request(app.getHttpServer())
      .get(`${vehicle}/${config}/audit`)
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(audit.body).toEqual([expect.objectContaining(row)]);
    await expect(
      db.query(
        `UPDATE vehicle_configurations SET verified_at = verified_at + interval '1 day' WHERE id = $1`,
        [config],
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      service.approveVerified('vehicle_configurations', config, 90, actor, 'VDV test'),
    ).rejects.toMatchObject({ code: 'P0002' });
  });

  it('keeps the audit append-only for UPDATE, DELETE and TRUNCATE', async () => {
    for (const sql of [
      `UPDATE verification_audit SET reason = 'modified' WHERE record_id = $1`,
      'DELETE FROM verification_audit WHERE record_id = $1',
    ]) {
      await expect(db.query(sql, [config])).rejects.toMatchObject({
        code: '42501',
        message: expect.stringContaining('append-only'),
      });
    }
    await expect(db.query('TRUNCATE verification_audit')).rejects.toMatchObject({
      code: '42501',
      message: expect.stringContaining('append-only'),
    });
  });

  it('clears audit settings after approval inside the same transaction', async () => {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE vehicle_configurations SET verification_status = 'in_review' WHERE id = $1`,
        [config],
      );
      await client.query(
        `SELECT public.fn_approve_verified('vehicle_configurations', $1, 100, $2, 'VDV test')`,
        [config, actor],
      );
      const { rows } = await client.query(
        `SELECT current_setting('app.actor') AS actor, current_setting('app.reason') AS reason, current_setting('app.confidence') AS confidence`,
      );
      expect(rows).toEqual([{ actor: '', reason: '', confidence: '' }]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});

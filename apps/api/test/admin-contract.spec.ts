import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp, createUser, pool, v1 } from './helpers';

const PW = 'test-password-fake-000';
let ipCounter = 0;
const fwd = () => `10.12.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

/**
 * Admin contract corners the guard matrix and the happy paths do not reach:
 * an unknown moderation entity type, paging past the end, the page-size ceiling,
 * a role filter that matches nothing, and revoking the sessions of a user who has none.
 */
describe('admin API contract edges', () => {
  let app: INestApplication;
  const p = pool();
  let adminTok: string;
  let moderatorTok: string;
  let quietId: string;

  beforeAll(async () => {
    app = await createApp();
    await createUser(p, 'j8-admin@example.test', PW, { role: 'admin' });
    await createUser(p, 'j8-moderator@example.test', PW, { role: 'moderator' });
    // Created but never logged in: this user has no sessions to revoke.
    quietId = await createUser(p, 'j8-quiet@example.test', PW, { role: 'user' });
    const login = async (email: string) =>
      (
        await request(app.getHttpServer())
          .post(v1('/auth/login'))
          .set('X-Forwarded-For', fwd())
          .send({ email, password: PW })
          .expect(200)
      ).body.access as string;
    adminTok = await login('j8-admin@example.test');
    moderatorTok = await login('j8-moderator@example.test');
  }, 120_000);

  afterAll(async () => {
    await p.end();
    await app.close();
  });

  const as = (tok: string) => ({ Authorization: `Bearer ${tok}` });

  it('moderation refuses an entity type it does not moderate', async () => {
    const res = await request(app.getHttpServer())
      .patch(v1(`/admin/moderation/items/widget/${randomUUID()}`))
      .set(as(moderatorTok))
      .set('X-Forwarded-For', fwd())
      .send({ status: 'hidden', reason: 'not a moderated entity' })
      .expect(400);
    expect(res.body.code).toBe('INVALID_TYPE');
  });

  it('a page past the end is an empty page, not an error, and keeps the real total', async () => {
    const res = await request(app.getHttpServer())
      .get(v1('/admin/users?page=99&pageSize=25'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.total).toBeGreaterThanOrEqual(3);
  });

  it('pageSize above the documented ceiling is refused', async () => {
    const res = await request(app.getHttpServer())
      .get(v1('/admin/users?pageSize=101'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('a role filter that names no role matches nobody', async () => {
    const res = await request(app.getHttpServer())
      .get(v1('/admin/users?role=not-a-role'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(res.body.total).toBe(0);
    expect(res.body.items).toEqual([]);
  });

  it('revoking the sessions of a user who has none reports zero and still audits', async () => {
    const res = await request(app.getHttpServer())
      .post(v1(`/admin/users/${quietId}/sessions/revoke`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(res.body.sessionsRevoked).toBe(0);
    const audit = await p.query(
      `SELECT changes FROM audit_logs WHERE action = 'admin.users.sessions_revoke' AND entity_id = $1`,
      [quietId],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0].changes.sessions_revoked).toBe(0);
  });

  it('an unknown user id is a 404 on detail, roles and revoke alike', async () => {
    const missing = randomUUID();
    for (const call of [
      request(app.getHttpServer()).get(v1(`/admin/users/${missing}`)),
      request(app.getHttpServer())
        .patch(v1(`/admin/users/${missing}/roles`))
        .send({ roles: ['user'] }),
      request(app.getHttpServer()).post(v1(`/admin/users/${missing}/sessions/revoke`)),
    ]) {
      const res = await call.set(as(adminTok)).set('X-Forwarded-For', fwd()).expect(404);
      expect(res.body.code).toBe('USER_NOT_FOUND');
    }
  });
});

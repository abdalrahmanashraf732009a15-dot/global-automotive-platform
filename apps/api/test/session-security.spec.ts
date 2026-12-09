import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ACCESS_TTL_CEILING_SECONDS } from '../src/auth/session-security';
import { loadConfig } from '../src/config/env';
import { cookieValue, createApp, createUser, pool } from './helpers';

/**
 * Owner decision, 2026-12-08: an ordinary sign-out may leave its access token usable for up to
 * 15 minutes; a password change and any security-driven revocation end the affected sessions
 * immediately. Each case below is one of those two halves.
 */
const PW = 'session-test-password-0001';
let ip = 0;
const fwd = () => `10.31.${Math.floor(++ip / 250)}.${ip % 250}`;

describe('session lifetime: ordinary revocation versus security events', () => {
  let app: INestApplication;
  const p = pool();
  const http = () => request(app.getHttpServer());

  const login = (email: string, password = PW) =>
    http().post('/auth/login').set('X-Forwarded-For', fwd()).send({ email, password });
  const me = (access: string) =>
    http().get('/users/me').set('X-Forwarded-For', fwd()).set('Authorization', `Bearer ${access}`);
  const refreshCookie = (res: request.Response) =>
    cookieValue(res.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;

  beforeAll(async () => {
    app = await createApp();
  }, 120_000);
  afterAll(async () => {
    await app.close();
    await p.end();
  });

  it('the access token lives 15 minutes at most, and the ceiling is the configured value', () => {
    expect(ACCESS_TTL_CEILING_SECONDS).toBe(900);
    const cfg = loadConfig({
      DATABASE_URL: 'postgresql://x@localhost/x',
      JWT_ACCESS_SECRET: 'x'.repeat(40),
    });
    expect(cfg.accessTtlSeconds).toBeLessThanOrEqual(900);
  });

  it('ordinary logout revokes the refresh session; the access token runs out its own life', async () => {
    await createUser(p, 'sess-logout@example.test', PW);
    const l = await login('sess-logout@example.test').expect(200);
    const rt = refreshCookie(l);
    await http().post('/auth/logout').set('Cookie', `gap_rt=${rt}`).expect(204);
    // the refresh token is dead now
    await http().post('/auth/refresh').set('Cookie', `gap_rt=${rt}`).expect(401);
    // the access token is still inside its 15 minutes, which is the accepted window
    await me(l.body.access).expect(200);
  });

  it('ordinary refresh rotation does not end the access token already issued', async () => {
    await createUser(p, 'sess-rotate@example.test', PW);
    const l = await login('sess-rotate@example.test').expect(200);
    await http()
      .post('/auth/refresh')
      .set('Cookie', `gap_rt=${refreshCookie(l)}`)
      .expect(200);
    await me(l.body.access).expect(200);
  });

  it('a password change ends every session at once, access tokens included', async () => {
    const id = await createUser(p, 'sess-pw@example.test', PW);
    const a = await login('sess-pw@example.test').expect(200); // device A
    const b = await login('sess-pw@example.test').expect(200); // device B
    await me(a.body.access).expect(200);
    await me(b.body.access).expect(200);

    const NEW = 'a-completely-new-password-77';
    const changed = await http()
      .post('/auth/password')
      .set('X-Forwarded-For', fwd())
      .set('Authorization', `Bearer ${a.body.access}`)
      .send({ currentPassword: PW, newPassword: NEW })
      .expect(200);

    // Immediately, with no waiting: both old access tokens are refused...
    const deadA = await me(a.body.access).expect(401);
    expect(deadA.body.code).toBe('SESSION_REVOKED');
    await me(b.body.access).expect(401);
    // ...and both old refresh tokens are dead.
    await http()
      .post('/auth/refresh')
      .set('Cookie', `gap_rt=${refreshCookie(a)}`)
      .expect(401);
    await http()
      .post('/auth/refresh')
      .set('Cookie', `gap_rt=${refreshCookie(b)}`)
      .expect(401);

    // The device that changed it is signed in again with a new session.
    await me(changed.body.access).expect(200);
    await http()
      .post('/auth/refresh')
      .set('Cookie', `gap_rt=${refreshCookie(changed)}`)
      .expect(200);

    // The old password is gone and the new one works.
    await login('sess-pw@example.test', PW).expect(401);
    await login('sess-pw@example.test', NEW).expect(200);
    const epoch = await p.query<{ session_epoch: number }>(
      'SELECT session_epoch FROM users WHERE id = $1',
      [id],
    );
    expect(epoch.rows[0].session_epoch).toBe(1);
  });

  it('a wrong current password, a reused password and a short one change nothing', async () => {
    await createUser(p, 'sess-pw2@example.test', PW);
    const l = await login('sess-pw2@example.test').expect(200);
    const change = (body: object) =>
      http()
        .post('/auth/password')
        .set('X-Forwarded-For', fwd())
        .set('Authorization', `Bearer ${l.body.access}`)
        .send(body);
    const wrong = await change({
      currentPassword: 'not-the-password-1',
      newPassword: 'another-new-password-1',
    }).expect(401);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
    const same = await change({ currentPassword: PW, newPassword: PW }).expect(400);
    expect(same.body.code).toBe('PASSWORD_UNCHANGED');
    await change({ currentPassword: PW, newPassword: 'short' }).expect(400);
    await http()
      .post('/auth/password')
      .send({ currentPassword: PW, newPassword: 'another-new-password-1' })
      .expect(401);
    // none of those ended the session
    await me(l.body.access).expect(200);
  });

  it("an admin revoking a user's sessions ends their access tokens at once", async () => {
    await createUser(p, 'sess-admin@example.test', PW, { role: 'admin' });
    const targetId = await createUser(p, 'sess-target@example.test', PW);
    const admin = await login('sess-admin@example.test').expect(200);
    const target = await login('sess-target@example.test').expect(200);
    await me(target.body.access).expect(200);
    await http()
      .post(`/admin/users/${targetId}/sessions/revoke`)
      .set('X-Forwarded-For', fwd())
      .set('Authorization', `Bearer ${admin.body.access}`)
      .expect(200);
    const dead = await me(target.body.access).expect(401);
    expect(dead.body.code).toBe('SESSION_REVOKED');
    // the admin's own session is untouched
    await me(admin.body.access).expect(200);
  });

  it('a role change ends the tokens that still carry the old roles', async () => {
    await createUser(p, 'sess-admin2@example.test', PW, { role: 'admin' });
    const targetId = await createUser(p, 'sess-demote@example.test', PW, { role: 'moderator' });
    const admin = await login('sess-admin2@example.test').expect(200);
    const target = await login('sess-demote@example.test').expect(200);
    await http()
      .patch(`/admin/users/${targetId}/roles`)
      .set('X-Forwarded-For', fwd())
      .set('Authorization', `Bearer ${admin.body.access}`)
      .send({ roles: ['user'] })
      .expect(200);
    await me(target.body.access).expect(401);
  });

  it('presenting an already-rotated refresh token ends every session of that user at once', async () => {
    await createUser(p, 'sess-reuse@example.test', PW);
    const l = await login('sess-reuse@example.test').expect(200);
    const second = await login('sess-reuse@example.test').expect(200); // another device
    const rt1 = refreshCookie(l);
    await http().post('/auth/refresh').set('Cookie', `gap_rt=${rt1}`).expect(200);
    await me(second.body.access).expect(200);
    const reuse = await http().post('/auth/refresh').set('Cookie', `gap_rt=${rt1}`).expect(401);
    expect(reuse.body.code).toBe('REFRESH_TOKEN_REUSED');
    // the other device's access token is refused too, not only the stolen family
    await me(second.body.access).expect(401);
    await me(l.body.access).expect(401);
  });

  it('a suspended account stops working at once, without waiting for the token to expire', async () => {
    const id = await createUser(p, 'sess-susp@example.test', PW);
    const l = await login('sess-susp@example.test').expect(200);
    await me(l.body.access).expect(200);
    await p.query(`UPDATE users SET status = 'suspended' WHERE id = $1`, [id]);
    await me(l.body.access).expect(401);
  });
});

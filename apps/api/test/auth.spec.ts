import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { Pool } from 'pg';
import { LogCapture, TEST_SECRET, cookieValue, createApp, createUser, pool, v1 } from './helpers';

const PW = 'correct horse battery staple 42';
const agent = () => 'jest-agent';

describe('auth', () => {
  let app: INestApplication;
  let db: Pool;
  const logs = new LogCapture();
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp({}, logs);
    db = pool();
    await createUser(db, 'owner@example.test', PW, { role: 'admin' });
    await createUser(db, 'plain@example.test', PW);
    await createUser(db, 'blocked@example.test', PW, { status: 'suspended' });
  });
  afterAll(async () => {
    await db.end();
    await app.close();
  });

  let ipCounter = 0;
  /** Each call comes from a fresh client IP so the 10-per-minute login limit does not trip unrelated tests. */
  const login = (email = 'owner@example.test', password = PW) =>
    http()
      .post(v1('/auth/login'))
      .set('User-Agent', agent())
      .set('X-Forwarded-For', `10.9.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`)
      .send({ email, password });

  it('stores the password as an argon2id hash with the documented parameters', async () => {
    const r = await db.query<{ password_hash: string }>(
      `SELECT password_hash FROM users WHERE email='owner@example.test'`,
    );
    expect(r.rows[0].password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(r.rows[0].password_hash).not.toContain(PW);
  });

  it('login returns an access token in the body and the refresh token only in an HttpOnly cookie', async () => {
    const res = await login().expect(200);
    expect(Object.keys(res.body).sort()).toEqual(['access', 'expiresIn']);
    expect(res.body.expiresIn).toBe(900);
    const raw = ([] as string[]).concat(res.headers['set-cookie'] as unknown as string[]);
    const c = raw.find((x) => x.startsWith('gap_rt='));
    expect(c).toBeDefined();
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/Secure/i);
    expect(c).toMatch(/SameSite=Lax/i);
    expect(c).toMatch(/Path=\/api\/v1\/auth/);
    expect(c).toMatch(/Max-Age=2592000/);
    expect(JSON.stringify(res.body)).not.toContain(cookieValue(raw, 'gap_rt') as string);
    const claims = new JwtService({ secret: TEST_SECRET }).verify(res.body.access);
    expect(claims.roles).toEqual(['admin']);
  });

  it('wrong password, unknown email and suspended user all get the same 401', async () => {
    const a = await login('owner@example.test', 'wrong-password-123').expect(401);
    const b = await login('nobody@example.test', PW).expect(401);
    const c = await login('blocked@example.test', PW).expect(401);
    for (const r of [a, b, c])
      expect(r.body).toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
    expect(a.body.message).toBe(b.body.message);
    expect(a.headers['set-cookie']).toBeUndefined();
  });

  it('rejects malformed login bodies', async () => {
    await http().post(v1('/auth/login')).send({ email: 'not-an-email', password: 'x' }).expect(400);
    await http().post(v1('/auth/login')).send({}).expect(400);
    await http()
      .post(v1('/auth/login'))
      .send({ email: 'a@b.co', password: PW, admin: true })
      .expect(400);
  });

  it('GET /users/me needs a valid bearer token', async () => {
    await http().get(v1('/users/me')).expect(401);
    await http().get(v1('/users/me')).set('Authorization', 'Bearer garbage').expect(401);
    const forged = new JwtService({ secret: 'another-secret-another-secret-0000' }).sign({
      sub: 'x',
    });
    await http().get(v1('/users/me')).set('Authorization', `Bearer ${forged}`).expect(401);
    const l = await login('plain@example.test').expect(200);
    const me = await http()
      .get(v1('/users/me'))
      .set('Authorization', `Bearer ${l.body.access}`)
      .expect(200);
    expect(me.body).toMatchObject({ email: 'plain@example.test', roles: [] });
    expect(JSON.stringify(me.body)).not.toMatch(/argon2|password/i);
  });

  it('an expired access token is rejected', async () => {
    const expired = new JwtService({ secret: TEST_SECRET }).sign(
      { sub: 'x', roles: [] },
      { expiresIn: -10 },
    );
    await http().get(v1('/users/me')).set('Authorization', `Bearer ${expired}`).expect(401);
  });

  it('refresh rotates the token and the old one no longer works', async () => {
    const l = await login().expect(200);
    const rt1 = cookieValue(l.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    const r = await http().post(v1('/auth/refresh')).set('Cookie', `gap_rt=${rt1}`).expect(200);
    const rt2 = cookieValue(r.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    expect(rt2).toBeTruthy();
    expect(rt2).not.toBe(rt1);
    expect(r.body.access).toBeTruthy();
    const again = await http().post(v1('/auth/refresh')).set('Cookie', `gap_rt=${rt1}`).expect(401);
    expect(again.body.code).toBe('REFRESH_TOKEN_REUSED');
    // reuse revoked the whole family, so the newest token is dead too
    const dead = await http().post(v1('/auth/refresh')).set('Cookie', `gap_rt=${rt2}`).expect(401);
    expect(dead.body.code).toBe('REFRESH_TOKEN_REUSED');
  });

  it('refresh errors: missing, unknown, expired, user suspended', async () => {
    expect((await http().post(v1('/auth/refresh')).expect(401)).body.code).toBe(
      'MISSING_REFRESH_TOKEN',
    );
    expect(
      (await http().post(v1('/auth/refresh')).set('Cookie', 'gap_rt=unknown-token').expect(401))
        .body.code,
    ).toBe('INVALID_REFRESH_TOKEN');

    const l = await login('plain@example.test').expect(200);
    const rt = cookieValue(l.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    await db.query(
      `UPDATE auth_sessions SET created_at = now() - interval '2 minutes', expires_at = now() - interval '1 minute' WHERE user_id = (SELECT id FROM users WHERE email='plain@example.test')`,
    );
    expect(
      (await http().post(v1('/auth/refresh')).set('Cookie', `gap_rt=${rt}`).expect(401)).body.code,
    ).toBe('REFRESH_TOKEN_EXPIRED');

    const l2 = await login('plain@example.test').expect(200);
    const rt2 = cookieValue(l2.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    await db.query(`UPDATE users SET status='suspended' WHERE email='plain@example.test'`);
    expect(
      (await http().post(v1('/auth/refresh')).set('Cookie', `gap_rt=${rt2}`).expect(401)).body.code,
    ).toBe('INVALID_REFRESH_TOKEN');
    await db.query(`UPDATE users SET status='active' WHERE email='plain@example.test'`);
  });

  it('logout revokes the session and clears the cookie; logout without a cookie is still 204', async () => {
    const l = await login().expect(200);
    const rt = cookieValue(l.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    const out = await http().post(v1('/auth/logout')).set('Cookie', `gap_rt=${rt}`).expect(204);
    expect(
      ([] as string[]).concat(out.headers['set-cookie'] as unknown as string[]).join(';'),
    ).toMatch(/gap_rt=;/);
    expect(
      (await http().post(v1('/auth/refresh')).set('Cookie', `gap_rt=${rt}`).expect(401)).body.code,
    ).toBe('REFRESH_TOKEN_REUSED');
    await http().post(v1('/auth/logout')).expect(204);
  });

  it('only a hash of the refresh token is stored', async () => {
    const l = await login().expect(200);
    const rt = cookieValue(l.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    const r = await db.query(`SELECT count(*)::int n FROM auth_sessions WHERE token_hash = $1`, [
      rt,
    ]);
    expect(r.rows[0].n).toBe(0);
  });

  it('logs never contain passwords, tokens or cookie values', async () => {
    await login('owner@example.test', 'super-secret-wrong-password').expect(401);
    const l = await login().expect(200);
    const rt = cookieValue(l.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    await http().get(v1('/users/me')).set('Authorization', `Bearer ${l.body.access}`).expect(200);
    await http().post(v1('/auth/refresh')).set('Cookie', `gap_rt=${rt}`).expect(200);
    const text = logs.text();
    expect(text.length).toBeGreaterThan(100);
    for (const secret of ['super-secret-wrong-password', PW, l.body.access, rt])
      expect(text).not.toContain(secret);
  });

  it('login has its own stricter limit of 10 per minute per client', async () => {
    const strict = await createApp({ rateLimitPerMinute: 10_000 });
    try {
      let last: request.Response | undefined;
      for (let i = 0; i < 11; i++) {
        last = await request(strict.getHttpServer())
          .post(v1('/auth/login'))
          .set('X-Forwarded-For', '10.200.0.1')
          .send({ email: 'nobody@example.test', password: 'whatever-123' });
      }
      // The address that spent its ten is told so, with the headers every refusal carries.
      expect(last?.status).toBe(429);
      expect(last?.headers['x-rate-limit-policy']).toMatch(/^quota/);
      expect(last?.headers['retry-after']).toBeDefined();

      // The account is held back as well, but a new address is not told which account it is:
      // the answer is the same 401 a wrong password gets, with no policy header.
      const other = await request(strict.getHttpServer())
        .post(v1('/auth/login'))
        .set('X-Forwarded-For', '10.200.0.2')
        .send({ email: 'nobody@example.test', password: 'whatever-123' });
      expect(other.status).toBe(401);
      expect(other.body.code).toBe('INVALID_CREDENTIALS');
      expect(other.headers['x-rate-limit-policy']).toBeUndefined();
      expect(other.headers['retry-after']).toBeUndefined();
    } finally {
      await strict.close();
    }
  });

  it('a held-back account never reaches the auth service, even with the right password', async () => {
    const strict = await createApp({ rateLimitPerMinute: 10_000 });
    try {
      // Ten attempts on one account, each from its own address, so the address counter is
      // never the one that runs out.
      for (let i = 1; i <= 10; i++) {
        const r = await request(strict.getHttpServer())
          .post(v1('/auth/login'))
          .set('X-Forwarded-For', `10.201.0.${i}`)
          .send({ email: 'owner@example.test', password: 'not-the-password-1' });
        expect(r.status).toBe(401);
      }
      const blocked = await request(strict.getHttpServer())
        .post(v1('/auth/login'))
        .set('X-Forwarded-For', '10.201.0.11')
        .send({ email: 'owner@example.test', password: PW });
      // The right password still gets a wrong-password answer and no session: the guard
      // refused before the service was called.
      expect(blocked.status).toBe(401);
      expect(blocked.body.code).toBe('INVALID_CREDENTIALS');
      expect(blocked.body.access).toBeUndefined();
      expect(blocked.headers['set-cookie']).toBeUndefined();
    } finally {
      await strict.close();
    }
  });
});

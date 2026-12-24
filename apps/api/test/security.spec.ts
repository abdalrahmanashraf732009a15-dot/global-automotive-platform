import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { cookieValue, createApp, createUser, pool, v1 } from './helpers';

/**
 * Stage 03 (J7): security pass. Helmet headers, CORS allowlist, refresh
 * cookie flags, refresh-token reuse detection (family revocation), input
 * validation fuzz and SQL-injection probes against the vehicle list.
 * Login rate limiting is covered in auth.spec.ts ("login has its own
 * stricter limit of 10 per minute per client").
 */

const PW = 'security-s5sA8T6tr6YEoK7n';

describe('security', () => {
  let app: INestApplication;
  let db: Pool;
  beforeAll(async () => {
    app = await createApp();
    db = pool();
    await createUser(db, 'j7-sec@example.test', PW, { role: 'user' });
  }, 120_000);
  afterAll(async () => {
    await db.end();
    await app.close();
  });
  const http = () => app.getHttpServer();

  it('helmet sets the standard security headers', async () => {
    const res = await request(http()).get('/health').expect(200);
    const h = res.headers;
    expect(h['content-security-policy']).toBeDefined();
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('SAMEORIGIN');
    expect(h['referrer-policy']).toBeDefined();
    expect(h['strict-transport-security']).toContain('max-age=');
    expect(h['x-powered-by']).toBeUndefined();
  });

  it('CORS allows only the configured web origin', async () => {
    const ok = await request(http())
      .get('/health')
      .set('Origin', 'http://localhost:3000')
      .expect(200);
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    // WP24: a disallowed origin is refused outright, not answered without headers
    const evil = await request(http())
      .get('/health')
      .set('Origin', 'https://evil.example')
      .expect(403);
    expect(evil.body.code).toBe('CORS_ORIGIN_DENIED');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
    // preflight from a disallowed origin must not be answered with allow headers
    const pre = await request(http())
      .options(v1('/auth/login'))
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST')
      .expect(403);
    expect(pre.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('refresh cookie is HttpOnly, Secure, SameSite=Lax, path /auth', async () => {
    const res = await request(http())
      .post(v1('/auth/login'))
      .set('X-Forwarded-For', '10.20.0.1')
      .send({ email: 'j7-sec@example.test', password: PW })
      .expect(200);
    const setCookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    const rt = setCookie.find((c) => c.startsWith('gap_rt=')) as string;
    expect(rt).toContain('HttpOnly');
    expect(rt).toContain('Secure');
    expect(rt).toContain('SameSite=Lax');
    expect(rt).toContain('Path=/api/v1/auth');
    // access token in the body, refresh token never in the body
    expect(res.body.access).toBeDefined();
    expect(JSON.stringify(res.body)).not.toContain(rt.split(';')[0].slice(7));
  });

  it('reusing a rotated refresh token revokes the whole family', async () => {
    await createUser(db, 'j7-sec-reuse@example.test', PW, { role: 'user' });
    const login = await request(http())
      .post(v1('/auth/login'))
      .set('X-Forwarded-For', '10.20.0.2')
      .send({ email: 'j7-sec-reuse@example.test', password: PW })
      .expect(200);
    const rt1 = cookieValue(login.headers['set-cookie'], 'gap_rt') as string;
    // legitimate rotation: rt1 -> rt2
    const rotated = await request(http())
      .post(v1('/auth/refresh'))
      .set('Cookie', `gap_rt=${rt1}`)
      .expect(200);
    const rt2 = cookieValue(rotated.headers['set-cookie'], 'gap_rt') as string;
    // attacker replays the stolen rt1 -> rejected AND the family is killed
    const replay = await request(http())
      .post(v1('/auth/refresh'))
      .set('Cookie', `gap_rt=${rt1}`)
      .expect(401);
    expect(replay.body.code).toBe('REFRESH_TOKEN_REUSED');
    // the legitimate rt2 is now dead too
    const after = await request(http())
      .post(v1('/auth/refresh'))
      .set('Cookie', `gap_rt=${rt2}`)
      .expect(401);
    expect(after.body.code).toBe('REFRESH_TOKEN_REUSED');
    // every session in the family is revoked in the database
    const rows = await db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE u.email = 'j7-sec-reuse@example.test' AND s.revoked_at IS NULL`,
    );
    expect(rows.rows[0]!.n).toBe('0');
  }, 60_000);

  it('fuzz: vehicle list query params never 500 and never leak a stack', async () => {
    const junk = [
      'make=' + 'a'.repeat(5000),
      'make=%F0%28%8C%28',
      'make=\u0000',
      'year=abc',
      'year=999999999999999999999',
      'year=-1',
      'take=-5',
      'take=1e9',
      'take=NaN',
      'skip=Infinity',
      'minLevel=1.5',
      'minLevel=',
      'make[]=x',
      'make[0]=x&make[1]=y',
      'year=2024&year=2023',
      '%zz=1',
      'make=$where',
      'take=2&skip=0&make=honda&year=2024&minLevel=1',
    ];
    for (const q of junk) {
      const res = await request(http()).get(v1(`/vehicles?${q}`));
      expect([200, 400]).toContain(res.status);
      expect(JSON.stringify(res.body)).not.toMatch(
        /at [A-Z][A-Za-z]+\.|node_modules|SELECT .* FROM/i,
      );
    }
  });

  it('SQL injection probes against search and filter params are inert', async () => {
    // Other spec files run in parallel against the same scratch database and
    // legitimately suspend users, so compare counts before and after instead of
    // asserting absolute numbers.
    const before = await db.query<{ suspended: string; vehicles: string }>(
      `SELECT (SELECT count(*) FROM users WHERE status = 'suspended')::text AS suspended,
              (SELECT count(*) FROM vehicle_configurations)::text AS vehicles`,
    );
    const probes = [
      `make=' OR '1'='1`,
      `make='; DROP TABLE users;--`,
      `make=%27%20OR%201%3D1--`,
      `make=honda' UNION SELECT email,password_hash FROM users--`,
      `year=2024; DROP TABLE vehicles`,
      `year=2024 OR 1=1`,
      `take=1;DELETE FROM vehicles`,
      `skip=0;UPDATE users SET status='suspended'`,
      `minLevel=1 OR 1=1`,
      `make=' AND SLEEP(5)--`,
    ];
    for (const q of probes) {
      const res = await request(http()).get(v1(`/vehicles?${q}`));
      expect([200, 400]).toContain(res.status);
      if (res.status === 200) {
        // 'OR 1=1' style probes must not widen the result beyond the seeded 5
        expect(res.body.total).toBeLessThanOrEqual(5);
      }
    }
    // tables still intact afterwards: nothing the probes sent changed a row
    const after = await db.query<{ suspended: string; vehicles: string }>(
      `SELECT (SELECT count(*) FROM users WHERE status = 'suspended')::text AS suspended,
              (SELECT count(*) FROM vehicle_configurations)::text AS vehicles`,
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});

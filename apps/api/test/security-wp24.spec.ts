import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { cookieValue, createApp, createUser, pool } from './helpers';

/**
 * WP24 (order 042 Part D): the edge security layer in src/security, exercised through the
 * real app pipeline (request id, logger, helmet, cookie-parser, then SecurityModule).
 *
 * The rate limit is configured low here on purpose: the point of the test is that the
 * limiter refuses the request after the configured number of requests for one client and
 * not before, and that a second client is unaffected. Its production default (100 per
 * minute per client IP) is asserted in src/config/env.ts's own spec.
 */
const PW = 'wp24-sec-A4r7Qm2Tz9Lp';

describe('security layer (WP24)', () => {
  let app: INestApplication;
  let db: Pool;
  const http = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp({ securityRateLimitPerMinute: 3 });
    db = pool();
    await createUser(db, 'wp24@example.test', PW, { role: 'user' });
  }, 120_000);

  afterAll(async () => {
    await db.end();
    await app.close();
  });

  it('publishes the rate limit on every response', async () => {
    const res = await request(http())
      .get('/health')
      .set('X-Forwarded-For', '10.40.0.1')
      .expect(200);
    expect(res.headers['ratelimit-limit']).toBe('3');
    expect(res.headers['ratelimit-remaining']).toBe('2');
    expect(res.headers['ratelimit-policy']).toBe('3;w=60');
    expect(res.headers['x-ratelimit-limit']).toBe('3');
    expect(Number(res.headers['ratelimit-reset'])).toBeGreaterThan(0);
  });

  it('refuses the request over the limit with 429, Retry-After and clear headers', async () => {
    const ip = '10.40.0.2';
    for (let i = 0; i < 3; i++) {
      await request(http()).get('/health').set('X-Forwarded-For', ip).expect(200);
    }
    const refused = await request(http()).get('/health').set('X-Forwarded-For', ip).expect(429);
    expect(refused.body.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(refused.body.statusCode).toBe(429);
    expect(refused.body.message).toContain('3 per minute per client IP');
    expect(refused.body.requestId).toBeTruthy();
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect(refused.headers['ratelimit-remaining']).toBe('0');
    expect(refused.headers['ratelimit-limit']).toBe('3');
  });

  it('limits per client, never globally: a second IP still gets through', async () => {
    const drained = '10.40.0.3';
    for (let i = 0; i < 3; i++) {
      await request(http()).get('/health').set('X-Forwarded-For', drained).expect(200);
    }
    await request(http()).get('/health').set('X-Forwarded-For', drained).expect(429);
    await request(http()).get('/health').set('X-Forwarded-For', '10.40.0.4').expect(200);
  });

  it('answers an allowed origin and refuses one that is not on the allowlist', async () => {
    const ok = await request(http())
      .get('/health')
      .set('Origin', 'http://localhost:3000')
      .expect(200);
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(ok.headers['access-control-allow-credentials']).toBe('true');

    const denied = await request(http())
      .get('/health')
      .set('Origin', 'https://evil.example')
      .expect(403);
    expect(denied.body.code).toBe('CORS_ORIGIN_DENIED');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers preflight from an allowed origin and refuses preflight from another', async () => {
    const ok = await request(http())
      .options('/auth/login')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(ok.headers['access-control-allow-methods']).toContain('POST');

    const denied = await request(http())
      .options('/auth/login')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST')
      .expect(403);
    expect(denied.body.code).toBe('CORS_ORIGIN_DENIED');
    expect(denied.headers['access-control-allow-methods']).toBeUndefined();
  });

  it('sets a signed CSRF cookie the page can read, and keeps the refresh cookie HttpOnly', async () => {
    const login = await request(http())
      .post('/auth/login')
      .set('X-Forwarded-For', '10.40.0.5')
      .send({ email: 'wp24@example.test', password: PW })
      .expect(200);
    const cookies = ([] as string[]).concat(login.headers['set-cookie'] ?? []);
    const csrf = cookies.find((c) => c.startsWith('gap_csrf=')) as string;
    expect(csrf).toBeDefined();
    expect(csrf).not.toContain('HttpOnly');
    expect(csrf).toContain('SameSite=Lax');
    const refresh = cookies.find((c) => c.startsWith('gap_rt=')) as string;
    expect(refresh).toContain('HttpOnly');
  });

  it('refuses a cookie-authenticated write from an allowed origin without the token', async () => {
    const login = await request(http())
      .post('/auth/login')
      .set('X-Forwarded-For', '10.40.0.6')
      .send({ email: 'wp24@example.test', password: PW })
      .expect(200);
    const rt = cookieValue(login.headers['set-cookie'], 'gap_rt') as string;
    const refused = await request(http())
      .post('/auth/refresh')
      .set('Cookie', `gap_rt=${rt}`)
      .set('Origin', 'http://localhost:3000')
      .expect(403);
    expect(refused.body.code).toBe('CSRF_TOKEN_MISSING');
  });

  it('refuses a cookie-authenticated write from a cross-site origin', async () => {
    const login = await request(http())
      .post('/auth/login')
      .set('X-Forwarded-For', '10.40.0.7')
      .send({ email: 'wp24@example.test', password: PW })
      .expect(200);
    const rt = cookieValue(login.headers['set-cookie'], 'gap_rt') as string;
    const csrf = cookieValue(login.headers['set-cookie'], 'gap_csrf') as string;
    const refused = await request(http())
      .post('/auth/refresh')
      .set('Cookie', `gap_rt=${rt}; gap_csrf=${csrf}`)
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', csrf)
      .expect(403);
    expect(refused.body.code).toBe('CSRF_ORIGIN_REJECTED');
  });

  it('accepts the same write when origin and token both check out', async () => {
    const login = await request(http())
      .post('/auth/login')
      .set('X-Forwarded-For', '10.40.0.8')
      .send({ email: 'wp24@example.test', password: PW })
      .expect(200);
    const rt = cookieValue(login.headers['set-cookie'], 'gap_rt') as string;
    const csrf = cookieValue(login.headers['set-cookie'], 'gap_csrf') as string;
    const rotated = await request(http())
      .post('/auth/refresh')
      .set('Cookie', `gap_rt=${rt}; gap_csrf=${csrf}`)
      .set('Origin', 'http://localhost:3000')
      .set('X-CSRF-Token', csrf)
      .expect(200);
    expect(rotated.body.access).toBeTruthy();
  });

  it('leaves the server-to-server refresh the web tier makes working (no Origin, no token)', async () => {
    const login = await request(http())
      .post('/auth/login')
      .set('X-Forwarded-For', '10.40.0.9')
      .send({ email: 'wp24@example.test', password: PW })
      .expect(200);
    const rt = cookieValue(login.headers['set-cookie'], 'gap_rt') as string;
    const rotated = await request(http())
      .post('/auth/refresh')
      .set('Cookie', `gap_rt=${rt}`)
      .expect(200);
    expect(rotated.body.access).toBeTruthy();
  });
});

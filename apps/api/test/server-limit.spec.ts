import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from './helpers';

/**
 * WP51 (order 058/060): the two edge buckets, through the real app pipeline.
 *
 * The API keys the visitor's limit on the client IP. The web server calls the API from one
 * address for the whole site, so those calls must not share a visitor's bucket - otherwise
 * every visitor of the site spends the web server's 100/minute together.
 *
 * - a request carrying Origin or Sec-Fetch-* is a browser: client bucket, 100/minute
 * - a request carrying neither is server-to-server: server bucket, 1000/minute
 * - over the server ceiling the answer is 429 SERVER_LIMIT with Retry-After
 *
 * The limits are the documented defaults (SECURITY_RATE_LIMIT_PER_MINUTE=100,
 * SECURITY_SERVER_RATE_LIMIT_PER_MINUTE=1000), passed explicitly so the test does not
 * depend on whatever the developer's .env happens to say.
 */
describe('the client and server rate-limit buckets (WP51)', () => {
  let app: INestApplication;
  const http = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp({
      securityRateLimitPerMinute: 100,
      securityServerRateLimitPerMinute: 1000,
    });
  }, 120_000);

  afterAll(async () => {
    await app.close();
  });

  it('puts a request with Origin in the client bucket at 100/minute', async () => {
    const res = await request(http())
      .get('/health')
      .set('Origin', 'http://localhost:3000')
      .set('X-Forwarded-For', '10.51.0.1')
      .expect(200);
    expect(res.headers['ratelimit-bucket']).toBe('client');
    expect(res.headers['ratelimit-limit']).toBe('100');
    expect(res.headers['ratelimit-remaining']).toBe('99');
  });

  it('puts a request without Origin and without Sec-Fetch-Site in the server bucket at 1000/minute', async () => {
    const res = await request(http())
      .get('/health')
      .set('X-Forwarded-For', '10.51.0.2')
      .expect(200);
    expect(res.headers['ratelimit-bucket']).toBe('server');
    expect(res.headers['ratelimit-limit']).toBe('1000');
    expect(res.headers['ratelimit-remaining']).toBe('999');
  });

  it('does not spend the visitor bucket on the web tier, nor the server bucket on a visitor', async () => {
    // one visitor exhausts its own 100/minute on one address
    const ip = '10.51.0.3';
    for (let i = 0; i < 100; i++) {
      await request(http())
        .get('/health')
        .set('Sec-Fetch-Site', 'same-origin')
        .set('X-Forwarded-For', ip)
        .expect(200);
    }
    await request(http())
      .get('/health')
      .set('Sec-Fetch-Site', 'same-origin')
      .set('X-Forwarded-For', ip)
      .expect(429);

    // the web tier, on the same address, is still served: its bucket was never touched
    const server = await request(http()).get('/health').set('X-Forwarded-For', ip).expect(200);
    expect(server.headers['ratelimit-bucket']).toBe('server');
    expect(server.headers['ratelimit-remaining']).toBe('999');
  }, 60_000);

  it('refuses a server caller over its own ceiling with 429 SERVER_LIMIT and Retry-After', async () => {
    const tight = await createApp({ securityServerRateLimitPerMinute: 2 });
    const tightHttp = tight.getHttpServer();
    try {
      for (let i = 0; i < 2; i++) {
        await request(tightHttp).get('/health').set('X-Forwarded-For', '10.51.1.1').expect(200);
      }
      const refused = await request(tightHttp)
        .get('/health')
        .set('X-Forwarded-For', '10.51.1.1')
        .expect(429);
      expect(refused.body).toMatchObject({ statusCode: 429, code: 'SERVER_LIMIT' });
      expect(refused.body.message).toContain('2 per minute');
      expect(refused.body.requestId).toBeTruthy();
      expect(refused.headers['ratelimit-bucket']).toBe('server');
      expect(refused.headers['ratelimit-limit']).toBe('2');
      expect(refused.headers['ratelimit-remaining']).toBe('0');
      expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);

      // a browser on the same address is unaffected, and keeps the client bucket's code
      const visitor = await request(tightHttp)
        .get('/health')
        .set('Origin', 'http://localhost:3000')
        .set('X-Forwarded-For', '10.51.1.1')
        .expect(200);
      expect(visitor.headers['ratelimit-bucket']).toBe('client');
    } finally {
      await tight.close();
    }
  }, 60_000);
});

import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { OPENAPI_VERSION } from '../src/openapi/spec';
import { SWAGGER_JSON_PATH } from '../src/openapi/swagger';
import { createApp, v1 } from './helpers';

describe('health and platform wiring', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('GET /health reports liveness, database and build sha', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up', build: 'test-sha' });
    expect(res.headers['x-request-id']).toMatch(/^[0-9A-Z]{26}$/);
  });

  it('echoes a well-formed incoming request id and replaces a malformed one', async () => {
    const ok = await request(app.getHttpServer())
      .get('/health')
      .set('X-Request-Id', 'abc12345-test')
      .expect(200);
    expect(ok.headers['x-request-id']).toBe('abc12345-test');
    const bad = await request(app.getHttpServer())
      .get('/health')
      .set('X-Request-Id', 'x y;<script>')
      .expect(200);
    expect(bad.headers['x-request-id']).toMatch(/^[0-9A-Z]{26}$/);
  });

  it('sets security headers with helmet', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('CORS allows only the configured web origin', async () => {
    const allowed = await request(app.getHttpServer())
      .options(v1('/vehicles'))
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'GET');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    const denied = await request(app.getHttpServer())
      .options(v1('/vehicles'))
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('unknown route uses the one error shape', async () => {
    const res = await request(app.getHttpServer()).get(v1('/nope')).expect(404);
    expect(Object.keys(res.body).sort()).toEqual([
      'code',
      'message',
      'requestId',
      'statusCode',
      'timestamp',
    ]);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('serves the generated OpenAPI document', async () => {
    // WP39 moved the document under the API's own path, next to Swagger UI at /api/docs.
    const res = await request(app.getHttpServer()).get(`/${SWAGGER_JSON_PATH}`).expect(200);
    expect(res.body.openapi).toBe(OPENAPI_VERSION);
    const paths = Object.keys(res.body.paths);
    // The document keys are the served paths: the versioned ones carry /api/v1 (WP63).
    for (const p of [
      v1('/health'),
      v1('/vehicles'),
      v1('/vehicles/{id}'),
      v1('/auth/login'),
      v1('/auth/refresh'),
      v1('/auth/logout'),
      v1('/users/me'),
    ]) {
      expect(paths).toContain(p);
    }
  });
});

describe('rate limiting', () => {
  it('returns 429 in the standard error shape after the limit', async () => {
    const app = await createApp({ rateLimitPerMinute: 3 });
    try {
      for (let i = 0; i < 3; i++) await request(app.getHttpServer()).get('/health').expect(200);
      const res = await request(app.getHttpServer()).get('/health').expect(429);
      expect(res.body).toMatchObject({ statusCode: 429, code: 'RATE_LIMIT_EXCEEDED' });
    } finally {
      await app.close();
    }
  });
});

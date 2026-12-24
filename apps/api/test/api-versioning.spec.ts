import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  API_PREFIX,
  API_URL_VERSION,
  isUnsupportedApiVersion,
  legacyRedirectTarget,
  servedPath,
} from '../src/config/api-version';
import { API_VERSION, buildOpenApi } from '../src/openapi/spec';
import { createApp } from './helpers';

/** WP63: supported versions, explicit rejections and legacy compatibility. */
describe('API versioning', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  describe('the redirect rule', () => {
    it.each([
      ['/api/vehicles', '/api/v1/vehicles'],
      ['/api/vehicles?take=5', '/api/v1/vehicles?take=5'],
      ['/api/auth/login', '/api/v1/auth/login'],
      ['/api', '/api/v1'],
      ['/api/', '/api/v1'],
      ['/api/v1/vehicles', null],
      ['/api/v1', null],
      ['/api/v2/vehicles', null],
      ['/api/v27', null],
      ['/api/v1.1/vehicles', null],
      ['/api/%76%32/vehicles', null],
      ['/api/docs', null],
      ['/api/docs-json', null],
      ['/api/docs/swagger-ui.css', null],
      ['/health', null],
      ['/metrics', null],
      ['/vehicles', '/api/v1/vehicles'],
      ['/vehicles?take=1', '/api/v1/vehicles?take=1'],
      ['/auth/login', '/api/v1/auth/login'],
      ['/unknown-root', null],
      ['/', null],
    ])('%s -> %s', (url, expected) => {
      expect(legacyRedirectTarget(url)).toBe(expected);
    });

    it.each([
      ['/api/v1/vehicles?version=v2', false],
      ['/api/v1', false],
      ['/api/v2', true],
      ['/api/V3/vehicles', true],
      ['/api/v42.1/vehicles', true],
      ['/api/v2beta/vehicles', true],
      ['/api/%76%32/vehicles', true],
      ['/api/vehicles?version=v2', false],
      ['/api/docs', false],
    ])('%s has unsupported API version: %s', (url, expected) => {
      expect(isUnsupportedApiVersion(url)).toBe(expected);
    });

    it('keeps the URL major and the contract version in step', () => {
      // The URL says which compatibility boundary a client pinned itself to; info.version is
      // the contract's own semver. If they disagree, a client reading one cannot trust the
      // other, so the major of the document must be the number in the URL.
      expect(API_VERSION.split('.')[0]).toBe(API_URL_VERSION.slice(1));
    });

    it('resolves a documented route to where it is served', () => {
      expect(servedPath('/vehicles')).toBe(`/${API_PREFIX}/vehicles`);
      expect(servedPath('/health')).toBe('/health');
      expect(servedPath('/health/live')).toBe('/health/live');
    });
  });

  describe('the running app', () => {
    it('serves the real routes under the version', async () => {
      const res = await request(app.getHttpServer()).get(`/${API_PREFIX}/vehicles`).expect(200);
      expect(Array.isArray(res.body.items)).toBe(true);
    });

    it.each(['/vehicles', '/api/vehicles'])(
      'redirects legacy GET %s and delivers the same response after following it',
      async (legacy) => {
        const url = `${legacy}?take=1`;
        const location = `/${API_PREFIX}/vehicles?take=1`;
        const res = await request(app.getHttpServer()).get(url).expect(308);
        expect(res.headers.location).toBe(location);
        expect(res.headers.link).toContain(`</${API_PREFIX}>`);
        const followed = await request(app.getHttpServer()).get(url).redirects(1).expect(200);
        const canonical = await request(app.getHttpServer()).get(location).expect(200);
        expect(followed.body).toEqual(canonical.body);
      },
    );

    it.each(['/auth/login', '/api/auth/login'])(
      'keeps the method and body when following legacy POST %s',
      async (legacy) => {
        const body = { email: 'nobody@example.test', password: 'not-a-real-password' };
        const res = await request(app.getHttpServer()).post(legacy).send(body).expect(308);
        expect(res.headers.location).toBe(`/${API_PREFIX}/auth/login`);
        const followed = await request(app.getHttpServer())
          .post(legacy)
          .send(body)
          .redirects(1)
          .expect(401);
        // A lost method would route to 404; a lost body would fail validation at 400.
        expect(followed.body.code).toBe('INVALID_CREDENTIALS');
      },
    );

    it('lets allowed browser callers preflight legacy POST and read the redirect', async () => {
      const origin = 'http://localhost:3000';
      await request(app.getHttpServer())
        .options('/auth/login')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST')
        .expect('Access-Control-Allow-Origin', origin)
        .expect(204);
      await request(app.getHttpServer())
        .post('/auth/login')
        .set('Origin', origin)
        .expect('Access-Control-Allow-Origin', origin)
        .expect('Location', `/${API_PREFIX}/auth/login`)
        .expect(308);
    });

    it.each(['/api/v2/vehicles', '/api/v27', '/api/v1.1/vehicles', '/api/%76%32/vehicles'])(
      'returns a structured error instead of redirecting %s',
      async (url) => {
        const res = await request(app.getHttpServer()).get(url).expect(400);
        expect(res.headers.location).toBeUndefined();
        expect(res.body).toMatchObject({
          statusCode: 400,
          code: 'UNSUPPORTED_API_VERSION',
          message: expect.stringContaining(`/${API_PREFIX}`),
          requestId: res.headers['x-request-id'],
          timestamp: expect.any(String),
        });
        expect(res.body.requestId).toEqual(expect.any(String));
      },
    );

    it('rejects an unsupported version for a POST too', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v2/auth/login')
        .send({})
        .expect(400);
      expect(res.headers.location).toBeUndefined();
      expect(res.body.code).toBe('UNSUPPORTED_API_VERSION');
    });

    it('redirects the bare legacy prefix', async () => {
      const res = await request(app.getHttpServer()).get('/api').expect(308);
      expect(res.headers.location).toBe(`/${API_PREFIX}`);
    });

    it('answers 404 for a versioned path the app does not serve', async () => {
      const res = await request(app.getHttpServer()).get(`/${API_PREFIX}/not-a-route`).expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });

    it('keeps the operational routes unversioned', async () => {
      await request(app.getHttpServer()).get('/health').expect(200);
      await request(app.getHttpServer()).get('/health/live').expect(200);
      await request(app.getHttpServer()).get('/metrics').expect(200);
      await request(app.getHttpServer()).get(`/${API_PREFIX}/health`).expect(404);
      await request(app.getHttpServer()).get(`/${API_PREFIX}/metrics`).expect(404);
    });

    it('serves the documentation at its own path, not under a version', async () => {
      const ui = await request(app.getHttpServer()).get('/api/docs').expect(200);
      expect(ui.text).toContain('swagger-ui');
      const json = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
      expect(json.body.openapi.startsWith('3.1.')).toBe(true);
    });

    it('documents every client route under the version, and nothing else', () => {
      const document = buildOpenApi(app) as unknown as { paths: Record<string, unknown> };
      const outside = Object.keys(document.paths).filter(
        (path) =>
          !path.startsWith(`/${API_PREFIX}`) && path !== '/health' && !path.startsWith('/health/'),
      );
      expect(outside).toEqual([]);
      expect(Object.keys(document.paths)).toContain(`/${API_PREFIX}/vehicles`);
      expect(Object.keys(document.paths)).toContain('/health');
    });
  });
});

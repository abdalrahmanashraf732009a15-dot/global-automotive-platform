import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  API_PREFIX,
  API_URL_VERSION,
  legacyRedirectTarget,
  servedPath,
} from '../src/config/api-version';
import { API_VERSION, buildOpenApi } from '../src/openapi/spec';
import { createApp } from './helpers';

/**
 * WP63 (order 066): the versioned surface.
 *
 * Three things have to be true at once, and this file is the proof of each:
 *
 * 1. the real routes are served under `/api/v1`, and the document says so;
 * 2. the pre-versioning `/api/*` paths answer a permanent redirect to the same route under
 *    the version, query string and method included, rather than 404 or a silent 200;
 * 3. the operational routes (`/health`, `/metrics`) and the documentation (`/api/docs`) did
 *    not move, because the deployment and Prometheus poll them where they are.
 */
describe('API versioning', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  }, 120_000);

  afterAll(async () => {
    await app.close();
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
      ['/api/docs', null],
      ['/api/docs-json', null],
      ['/api/docs/swagger-ui.css', null],
      ['/health', null],
      ['/metrics', null],
      ['/vehicles', null],
      ['/', null],
    ])('%s -> %s', (url, expected) => {
      expect(legacyRedirectTarget(url)).toBe(expected);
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

    it('redirects a legacy GET to the versioned route, query string included', async () => {
      const res = await request(app.getHttpServer()).get('/api/vehicles?take=1').expect(308);
      expect(res.headers.location).toBe(`/${API_PREFIX}/vehicles?take=1`);
      expect(res.headers.link).toContain(`</${API_PREFIX}>`);
      expect(res.text).toBe('');
    });

    it('redirects a legacy POST without turning it into a GET', async () => {
      // 308 rather than 301/302 on purpose: a client that follows it must re-send the body
      // with the same method, or a login becomes a GET of a route that only accepts POST.
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'nobody@example.test', password: 'not-a-real-password' })
        .expect(308);
      expect(res.headers.location).toBe(`/${API_PREFIX}/auth/login`);
    });

    it('redirects the bare legacy prefix', async () => {
      const res = await request(app.getHttpServer()).get('/api').expect(308);
      expect(res.headers.location).toBe(`/${API_PREFIX}`);
    });

    it('answers 404 for a versioned path the app does not serve', async () => {
      await request(app.getHttpServer()).get(`/${API_PREFIX}/not-a-route`).expect(404);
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

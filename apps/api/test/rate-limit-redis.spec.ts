import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp, v1 } from './helpers';
import { loadConfig, proxyStartupWarnings } from '../src/config/env';
import {
  getStoreErrorCounts,
  resetStoreErrorCounts,
  resolveStoreErrorMode,
} from '../src/common/throttle/store-error';

const VALID_ENV = {
  JWT_ACCESS_SECRET: 'test-secret-test-secret-test-secret-0123456789',
} as NodeJS.ProcessEnv;

describe('rate limit config validation', () => {
  it('validates TRUST_PROXY_HOPS as an integer 0..5', () => {
    expect(() => loadConfig({ ...VALID_ENV, TRUST_PROXY_HOPS: '6' })).toThrow(/TRUST_PROXY_HOPS/);
    expect(() => loadConfig({ ...VALID_ENV, TRUST_PROXY_HOPS: 'abc' })).toThrow(/TRUST_PROXY_HOPS/);
    expect(() => loadConfig({ ...VALID_ENV, TRUST_PROXY_HOPS: '-1' })).toThrow(/TRUST_PROXY_HOPS/);
    expect(loadConfig({ ...VALID_ENV, TRUST_PROXY_HOPS: '0' }).trustProxyHops).toBe(0);
    expect(loadConfig({ ...VALID_ENV, TRUST_PROXY_HOPS: '5' }).trustProxyHops).toBe(5);
    expect(loadConfig({ ...VALID_ENV }).trustProxyHops).toBe(0);
  });

  it('validates RATE_LIMIT_ON_STORE_ERROR', () => {
    expect(() => loadConfig({ ...VALID_ENV, RATE_LIMIT_ON_STORE_ERROR: 'bogus' })).toThrow(
      /RATE_LIMIT_ON_STORE_ERROR/,
    );
    expect(
      loadConfig({ ...VALID_ENV, RATE_LIMIT_ON_STORE_ERROR: 'open' }).rateLimitOnStoreError,
    ).toBe('open');
    expect(
      loadConfig({ ...VALID_ENV, RATE_LIMIT_ON_STORE_ERROR: 'closed' }).rateLimitOnStoreError,
    ).toBe('closed');
    expect(loadConfig({ ...VALID_ENV }).rateLimitOnStoreError).toBeNull();
  });

  it('validates AUTH_RATE_LIMIT_PER_MINUTE and keeps the default 10', () => {
    expect(() => loadConfig({ ...VALID_ENV, AUTH_RATE_LIMIT_PER_MINUTE: '0' })).toThrow(
      /AUTH_RATE_LIMIT_PER_MINUTE/,
    );
    expect(
      loadConfig({ ...VALID_ENV, AUTH_RATE_LIMIT_PER_MINUTE: '15' }).authRateLimitPerMinute,
    ).toBe(15);
    expect(loadConfig({ ...VALID_ENV }).authRateLimitPerMinute).toBe(10);
  });

  it('warns when production runs with TRUST_PROXY_HOPS=0', () => {
    const cfg = loadConfig(VALID_ENV);
    expect(proxyStartupWarnings(cfg, 'production')).toHaveLength(1);
    expect(proxyStartupWarnings({ ...cfg, trustProxyHops: 1 }, 'production')).toHaveLength(0);
    expect(proxyStartupWarnings(cfg, 'development')).toHaveLength(0);
  });

  it('resolves the route-aware default: closed for /auth/*, open elsewhere', () => {
    expect(resolveStoreErrorMode(null, '/auth/login')).toBe('closed');
    expect(resolveStoreErrorMode(null, '/health')).toBe('open');
    expect(resolveStoreErrorMode('open', '/auth/login')).toBe('open');
    expect(resolveStoreErrorMode('closed', '/health')).toBe('closed');
  });
});

describe('trust proxy wiring', () => {
  let app: INestApplication;
  afterEach(async () => {
    if (app) await app.close();
  });

  it('with hops=1 the client IP comes from X-Forwarded-For (separate buckets per IP)', async () => {
    app = await createApp({ rateLimitPerMinute: 3, trustProxyHops: 1 });
    const server = app.getHttpServer();
    const ipA = { 'X-Forwarded-For': '203.0.113.10' };
    const ipB = { 'X-Forwarded-For': '203.0.113.11' };
    await request(server).get('/health').set(ipA).expect(200);
    await request(server).get('/health').set(ipA).expect(200);
    await request(server).get('/health').set(ipA).expect(200);
    await request(server).get('/health').set(ipA).expect(429);
    // a different forwarded IP has its own bucket
    await request(server).get('/health').set(ipB).expect(200);
  });

  it('with hops=0 a spoofed X-Forwarded-For is ignored (shared bucket on the socket IP)', async () => {
    app = await createApp({ rateLimitPerMinute: 3, trustProxyHops: 0 });
    const server = app.getHttpServer();
    await request(server).get('/health').set('X-Forwarded-For', '203.0.113.20').expect(200);
    await request(server).get('/health').set('X-Forwarded-For', '203.0.113.21').expect(200);
    await request(server).get('/health').set('X-Forwarded-For', '203.0.113.22').expect(200);
    // brand-new spoofed IPs do not reset the count: the socket IP is the tracker
    await request(server).get('/health').set('X-Forwarded-For', '203.0.113.99').expect(429);
  });
});

describe('store failure policy (Redis unreachable)', () => {
  let app: INestApplication;
  beforeEach(() => resetStoreErrorCounts());
  afterEach(async () => {
    if (app) await app.close();
  });

  it('default: public routes fail open, /auth/* fails closed, with a loud log + counter', async () => {
    app = await createApp({ redisUrl: 'redis://127.0.0.1:6399' });
    const server = app.getHttpServer();
    await request(server).get('/health').expect(200);
    const res = await request(server)
      .post(v1('/auth/login'))
      .send({ email: 'x@example.com', password: 'fake-password-not-real-1' });
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ statusCode: 503, code: 'RATE_LIMIT_STORE_UNAVAILABLE' });
    const counts = getStoreErrorCounts();
    expect(counts.total).toBeGreaterThanOrEqual(2);
    expect(counts.open).toBeGreaterThanOrEqual(1);
    expect(counts.closed).toBeGreaterThanOrEqual(1);
  });

  it('RATE_LIMIT_ON_STORE_ERROR=closed rejects public routes too', async () => {
    app = await createApp({ redisUrl: 'redis://127.0.0.1:6399', rateLimitOnStoreError: 'closed' });
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('RATE_LIMIT_STORE_UNAVAILABLE');
  });

  it('RATE_LIMIT_ON_STORE_ERROR=open does not let login through: login never asks that policy', async () => {
    app = await createApp({ redisUrl: 'redis://127.0.0.1:6399', rateLimitOnStoreError: 'open' });
    const res = await request(app.getHttpServer())
      .post(v1('/auth/login'))
      .send({ email: 'x@example.com', password: 'fake-password-not-real-1' });
    // The route-aware policy is open for the public routes and closed for /auth/*, and an
    // explicit 'open' overrides both. Login does not consult it at all: a store that does not
    // answer means no attempt is authenticated, so the refusal is the same either way.
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ statusCode: 503, code: 'RATE_LIMIT_STORE_UNAVAILABLE' });
  });
});

const TEST_REDIS_URL = process.env.TEST_REDIS_URL;
const describeWithRedis = TEST_REDIS_URL ? describe : describe.skip;

describeWithRedis('shared Redis store across two app instances', () => {
  let a: INestApplication;
  let b: INestApplication;
  afterEach(async () => {
    if (a) await a.close();
    if (b) await b.close();
  });

  it('two instances count together against one Redis', async () => {
    const ip = `198.51.100.${Math.floor(Math.random() * 250) + 1}`;
    a = await createApp({ redisUrl: TEST_REDIS_URL, rateLimitPerMinute: 5 });
    b = await createApp({ redisUrl: TEST_REDIS_URL, rateLimitPerMinute: 5 });
    const fwd = { 'X-Forwarded-For': ip };
    for (let i = 0; i < 3; i += 1)
      await request(a.getHttpServer()).get('/health').set(fwd).expect(200);
    for (let i = 0; i < 2; i += 1)
      await request(b.getHttpServer()).get('/health').set(fwd).expect(200);
    // the 6th request would be allowed by either in-memory store; the shared store blocks it
    const sixth = await request(a.getHttpServer()).get('/health').set(fwd);
    expect(sixth.status).toBe(429);
    expect(sixth.body).toMatchObject({ statusCode: 429, code: 'RATE_LIMIT_EXCEEDED' });
  });
});

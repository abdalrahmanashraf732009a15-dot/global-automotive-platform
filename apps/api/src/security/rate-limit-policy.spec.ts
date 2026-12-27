import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { ThrottlerModuleOptions, ThrottlerStorage } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  QUOTA_DEFAULTS,
  applyQuotaProfile,
  loadConfig,
  readQuotaProfile,
  type AppConfig,
} from '../config/env';
import {
  ClientThrottlerGuard,
  QUOTA_ROUTE_COUNT,
  QUOTA_TOKEN_HEADER,
  accountFingerprint,
  quotaRouteFor,
  quotaTokenFor,
  readQuotaServiceId,
} from '../common/throttle.guard';
import { ServerToServerRateLimitMiddleware } from '../common/throttle/server-limit.middleware';
import {
  FLOOD_POLICY,
  QUOTA_OWNED_PATHS,
  SecurityRateLimitMiddleware,
  isQuotaOwnedPath,
} from './rate-limit.middleware';

/**
 * The quota profile, and the two build facts that keep it out of the production package.
 *
 * Nothing here opens a connection or boots an app: the profile is read by a pure function,
 * and the separation is asserted against the files that decide what gets compiled.
 */
describe('the quota profile', () => {
  const valid = {
    perIpPerMinute: 300,
    perServicePerMinute: 1000,
    loginPerMinute: 10,
    writesPerMinute: 60,
  };

  it('reads the three fields', () => {
    expect(readQuotaProfile(valid)).toEqual(valid);
  });

  it('refuses a profile that is not an object', () => {
    for (const raw of [null, 42, 'x', []]) {
      expect(() => readQuotaProfile(raw)).toThrow('not an object');
    }
  });

  it('refuses an unknown key rather than ignoring it', () => {
    expect(() => readQuotaProfile({ ...valid, perRoute: 5 })).toThrow('unknown keys');
  });

  it('refuses a missing field, a non-integer and a zero', () => {
    expect(() => readQuotaProfile({ perIpPerMinute: 300, loginPerMinute: 10 })).toThrow(
      'perServicePerMinute',
    );
    expect(() =>
      readQuotaProfile({ perIpPerMinute: 300, perServicePerMinute: 1000, loginPerMinute: 10 }),
    ).toThrow('writesPerMinute');
    expect(() => readQuotaProfile({ ...valid, perIpPerMinute: '300' })).toThrow('positive integer');
    expect(() => readQuotaProfile({ ...valid, loginPerMinute: 0 })).toThrow('positive integer');
  });

  it('writes the profile into a copy and leaves the input alone', () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'test' };
    const out = applyQuotaProfile(env, {
      perIpPerMinute: 7,
      perServicePerMinute: 8,
      loginPerMinute: 9,
      writesPerMinute: 10,
    });
    expect(out).toEqual({
      NODE_ENV: 'test',
      QUOTA_PER_IP_PER_MINUTE: '7',
      QUOTA_PER_SERVICE_PER_MINUTE: '8',
      QUOTA_LOGIN_PER_MINUTE: '9',
      QUOTA_WRITES_PER_MINUTE: '10',
    });
    expect(env).toEqual({ NODE_ENV: 'test' });
  });

  it('reaches the config, and falls back to the defaults when nothing sets it', () => {
    const raised = loadConfig({
      NODE_ENV: 'test',
      JWT_ACCESS_SECRET: 'x'.repeat(48),
      QUOTA_PER_IP_PER_MINUTE: '11',
      QUOTA_PER_SERVICE_PER_MINUTE: '22',
      QUOTA_LOGIN_PER_MINUTE: '33',
      QUOTA_WRITES_PER_MINUTE: '44',
    });
    expect(raised.quota).toEqual({
      perIpPerMinute: 11,
      perServicePerMinute: 22,
      loginPerMinute: 33,
      writesPerMinute: 44,
    });

    const plain = loadConfig({ NODE_ENV: 'test', JWT_ACCESS_SECRET: 'x'.repeat(48) });
    expect(plain.quota).toEqual(QUOTA_DEFAULTS);
  });
});

describe('the production entrypoint cannot read a CI profile', () => {
  const apiRoot = resolve(__dirname, '../..');

  it('main.ts names no profile file and no profile reader', () => {
    const source = readFileSync(resolve(apiRoot, 'src/main.ts'), 'utf8');
    expect(source).not.toMatch(/CI_QUOTA_PROFILE/);
    expect(source).not.toMatch(/readQuotaProfile/);
    expect(source).not.toMatch(/applyQuotaProfile/);
    expect(source).not.toMatch(/rate-limits\.ci\.json/);
  });

  it('the production build compiles src only, so ci/ is not in it', () => {
    const build = JSON.parse(readFileSync(resolve(apiRoot, 'tsconfig.build.json'), 'utf8')) as {
      include?: string[];
      compilerOptions?: { outDir?: string };
    };
    expect(build.include).toEqual(['src']);
    expect(build.compilerOptions?.outDir).toBe('dist');
  });
});

describe('the eight covered routes', () => {
  it('classifies exactly eight handlers, and only those', () => {
    expect(QUOTA_ROUTE_COUNT).toBe(8);
    expect(quotaRouteFor('VehiclesController', 'list')).toBe('GET /api/v1/vehicles');
    expect(quotaRouteFor('VehiclesController', 'one')).toBe('GET /api/v1/vehicles/:id');
    expect(quotaRouteFor('CatalogueController', 'facets')).not.toBeNull();
    expect(quotaRouteFor('SearchController', 'run')).not.toBeNull();
    expect(quotaRouteFor('PartsController', 'list')).not.toBeNull();
    expect(quotaRouteFor('PartsController', 'one')).not.toBeNull();
    expect(quotaRouteFor('PartBrandsController', 'list')).not.toBeNull();
    expect(quotaRouteFor('PartCategoriesController', 'list')).not.toBeNull();
  });

  it('leaves login and the studio calls outside the quota', () => {
    expect(quotaRouteFor('AuthController', 'login')).toBeNull();
    expect(quotaRouteFor('StudioController', 'cameraPresets')).toBeNull();
    expect(quotaRouteFor('HealthController', 'check')).toBeNull();
  });

  it('the edge exclusion covers those eight paths and nothing else', () => {
    expect(QUOTA_OWNED_PATHS).toHaveLength(6);
    for (const path of [
      '/api/v1/vehicles',
      '/api/v1/vehicles/2f3a',
      '/api/v1/catalogue/facets',
      '/api/v1/search',
      '/api/v1/parts',
      '/api/v1/parts/brake-pad',
      '/api/v1/part-brands',
      '/api/v1/part-categories',
    ]) {
      expect(isQuotaOwnedPath(path)).toBe(true);
    }
    for (const path of [
      '/api/v1/studio/models/m1/camera-presets',
      '/api/v1/health',
      '/api/v1/vehiclesX',
      '/api/v1/partsx/a',
      '/api/v1/auth/login',
    ]) {
      expect(isQuotaOwnedPath(path)).toBe(false);
    }
  });
});

describe('the service identity is proved, never announced', () => {
  const secret = 'web-tier-secret-0123456789';
  const tokens = { web: secret, studio: 'studio-secret-9876543210' };

  it('maps a token back to the identity whose secret produced it', () => {
    expect(readQuotaServiceId(quotaTokenFor(secret), tokens)).toBe('web');
    expect(readQuotaServiceId(quotaTokenFor('studio-secret-9876543210'), tokens)).toBe('studio');
  });

  it('grants nothing to a wrong token, a missing header or an empty map', () => {
    expect(readQuotaServiceId(quotaTokenFor('some-other-secret-000000'), tokens)).toBeNull();
    expect(readQuotaServiceId('deadbeef', tokens)).toBeNull();
    expect(readQuotaServiceId(undefined, tokens)).toBeNull();
    expect(readQuotaServiceId(quotaTokenFor(secret), {})).toBeNull();
  });

  it('a token is a stable proof, not a request digest', () => {
    expect(quotaTokenFor(secret)).toBe(quotaTokenFor(secret));
    expect(quotaTokenFor(secret)).not.toBe(quotaTokenFor('web-tier-secret-0123456780'));
  });

  it('counts a login under a fingerprint of the account, never the address itself', () => {
    const a = accountFingerprint('Someone@Example.com ');
    expect(a).toBe(accountFingerprint('someone@example.com'));
    expect(a).not.toContain('someone');
    expect(a).toHaveLength(32);
  });
});

describe('one request on a covered route costs one quota, and never the flood breaker', () => {
  const cfg = (over: Record<string, string> = {}) =>
    loadConfig({
      NODE_ENV: 'test',
      JWT_ACCESS_SECRET: 'x'.repeat(48),
      QUOTA_PER_IP_PER_MINUTE: '2',
      QUOTA_PER_SERVICE_PER_MINUTE: '2',
      QUOTA_LOGIN_PER_MINUTE: '2',
      ...over,
    });

  function fakeRes() {
    const headers: Record<string, string> = {};
    const r = {
      headers,
      headersSent: false,
      setHeader: (k: string, v: string) => {
        headers[k.toLowerCase()] = v;
      },
      status: () => r,
      json: () => {
        r.headersSent = true;
      },
    };
    return r;
  }

  function ctx(controller: string, handler: string, req: unknown, res: unknown): ExecutionContext {
    return {
      getClass: () => ({ name: controller }),
      getHandler: () => ({ name: handler }),
      switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
    } as unknown as ExecutionContext;
  }

  function guardFor(
    config: AppConfig,
    redis: { ping: () => Promise<string> } | null = null,
    providerMissing = false,
    jwt: JwtService = {} as JwtService,
  ) {
    const storage = {
      increment: async () => ({
        totalHits: 1,
        timeToExpire: 60,
        isBlocked: false,
        timeToBlockExpire: 0,
      }),
    } as unknown as ThrottlerStorage;
    return new ClientThrottlerGuard(
      {} as ThrottlerModuleOptions,
      storage,
      new Reflector(),
      jwt,
      config,
      (providerMissing ? undefined : redis) as never,
    );
  }

  it('allows the first two requests and refuses the third with the quota policy', async () => {
    const g = guardFor(cfg());
    const res = fakeRes();
    const req = { headers: {}, ip: '203.0.113.9' };
    await expect(g.canActivate(ctx('VehiclesController', 'list', req, res))).resolves.toBe(true);
    await expect(g.canActivate(ctx('VehiclesController', 'list', req, res))).resolves.toBe(true);
    await expect(g.canActivate(ctx('VehiclesController', 'list', req, res))).rejects.toMatchObject({
      status: 429,
    });
    expect(res.headers['x-rate-limit-policy']).toMatch(/^quota/);
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('a proven service spends its own counter, not the visitor IP quota', async () => {
    const g = guardFor(
      cfg({ QUOTA_SERVICE_TOKENS: JSON.stringify({ web: 'web-tier-secret-0123456789' }) }),
    );
    const token = quotaTokenFor('web-tier-secret-0123456789');
    const proven = { headers: { [QUOTA_TOKEN_HEADER]: token }, ip: '203.0.113.9' };
    const anon = { headers: {}, ip: '203.0.113.9' };
    // Two proven reads use the service counter only.
    await expect(g.canActivate(ctx('VehiclesController', 'list', proven, fakeRes()))).resolves.toBe(
      true,
    );
    await expect(g.canActivate(ctx('VehiclesController', 'one', proven, fakeRes()))).resolves.toBe(
      true,
    );
    // The anonymous visitor still has its own two.
    await expect(g.canActivate(ctx('VehiclesController', 'list', anon, fakeRes()))).resolves.toBe(
      true,
    );
    await expect(g.canActivate(ctx('VehiclesController', 'list', anon, fakeRes()))).resolves.toBe(
      true,
    );
    await expect(
      g.canActivate(ctx('VehiclesController', 'list', anon, fakeRes())),
    ).rejects.toMatchObject({ status: 429 });
  });

  it('login: an exhausted address is refused 429, with the policy and Retry-After', async () => {
    const g = guardFor(cfg());
    const one = (email: string, ip: string) => ({ headers: {}, ip, body: { email } });
    // Two attempts from one address on two different accounts: the address counter is the
    // one that runs out, so the refusal is the one that is allowed to be visible.
    await expect(
      g.canActivate(ctx('AuthController', 'login', one('a@b.c', '198.51.100.1'), fakeRes())),
    ).resolves.toBe(true);
    await expect(
      g.canActivate(ctx('AuthController', 'login', one('d@e.f', '198.51.100.1'), fakeRes())),
    ).resolves.toBe(true);
    const res = fakeRes();
    await expect(
      g.canActivate(ctx('AuthController', 'login', one('g@h.i', '198.51.100.1'), res)),
    ).rejects.toMatchObject({ status: 429 });
    expect(res.headers['x-rate-limit-policy']).toMatch(/^quota/);
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('login: an exhausted account answers like a wrong password, with no policy header', async () => {
    const g = guardFor(cfg());
    const one = (email: string, ip: string) => ({ headers: {}, ip, body: { email } });
    await expect(
      g.canActivate(ctx('AuthController', 'login', one('a@b.c', '198.51.100.1'), fakeRes())),
    ).resolves.toBe(true);
    await expect(
      g.canActivate(ctx('AuthController', 'login', one('a@b.c', '198.51.100.2'), fakeRes())),
    ).resolves.toBe(true);
    const res = fakeRes();
    const error = await g
      .canActivate(ctx('AuthController', 'login', one('a@b.c', '198.51.100.3'), res))
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 401 });
    expect((error as UnauthorizedException).getResponse()).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'Email or password is wrong',
    });
    expect(res.headers['x-rate-limit-policy']).toBeUndefined();
    expect(res.headers['retry-after']).toBeUndefined();
  });

  it('login: with no store configured it counts both limits and passes under them', async () => {
    const g = guardFor(cfg());
    const one = (email: string, ip: string) => ({ headers: {}, ip, body: { email } });
    await expect(
      g.canActivate(ctx('AuthController', 'login', one('a@b.c', '198.51.100.1'), fakeRes())),
    ).resolves.toBe(true);
    await expect(
      g.canActivate(ctx('AuthController', 'login', one('d@e.f', '198.51.100.2'), fakeRes())),
    ).resolves.toBe(true);
  });

  it('login: a missing provider refuses with 503 instead of counting in memory', async () => {
    const g = guardFor(cfg(), null, true);
    await expect(
      g.canActivate(
        ctx(
          'AuthController',
          'login',
          {
            headers: {},
            ip: '198.51.100.9',
            url: '/api/v1/auth/login',
            body: { email: 'a@b.c' },
          },
          fakeRes(),
        ),
      ),
    ).rejects.toMatchObject({ status: 503 });
  });

  it('login: an unreachable store is 503 even when the store policy says open', async () => {
    const g = guardFor(cfg({ RATE_LIMIT_ON_STORE_ERROR: 'open' }), {
      ping: async () => {
        throw new Error('store down');
      },
    });
    const res = fakeRes();
    await expect(
      g.canActivate(
        ctx(
          'AuthController',
          'login',
          {
            headers: {},
            ip: '198.51.100.9',
            url: '/api/v1/auth/login',
            body: { email: 'a@b.c' },
          },
          res,
        ),
      ),
    ).rejects.toMatchObject({ status: 503 });
    // and nothing was counted: the refusal came before either counter
    expect(res.headers['x-rate-limit-policy']).toBeUndefined();
  });

  it('login: an unreachable store still fails closed with 503', async () => {
    const g = guardFor(cfg(), {
      ping: async () => {
        throw new Error('store down');
      },
    });
    await expect(
      g.canActivate(
        ctx(
          'AuthController',
          'login',
          {
            headers: {},
            ip: '198.51.100.9',
            url: '/api/v1/auth/login',
            body: { email: 'a@b.c' },
          },
          fakeRes(),
        ),
      ),
    ).rejects.toMatchObject({ status: 503 });
  });

  /* The token one account signs in with. A test names the account; the wire format lives
     here, so a test that means "a signed-in write" cannot accidentally send a token no
     account proves and end up proving the anonymous path instead. */
  const tokenFor = (subject: string) => `token-for-${subject}`;
  const accountJwt = (subject: string) =>
    ({
      verify: (token: string) => {
        if (token !== tokenFor(subject)) throw new Error('invalid token');
        return { sub: subject };
      },
    }) as unknown as JwtService;

  /* One request shape per test, built by a function so the test reads as the request it
     sends rather than as a literal. */
  const writeRequest = (subject: string) => ({
    headers: { authorization: `Bearer ${tokenFor(subject)}` },
    ip: '203.0.113.9',
    method: 'POST',
    path: '/api/v1/builds',
  });
  const readRequest = (subject: string) => ({
    headers: { authorization: `Bearer ${tokenFor(subject)}` },
    ip: '203.0.113.9',
    method: 'GET',
    path: '/api/v1/builds',
  });

  it('an authenticated write is counted per account, and refused at its own limit', async () => {
    const g = guardFor(cfg({ QUOTA_WRITES_PER_MINUTE: '2' }), null, false, accountJwt('user-a'));
    const hit = (req: unknown) => g.canActivate(ctx('BuildsController', 'create', req, fakeRes()));
    await expect(hit(writeRequest('user-a'))).resolves.toBe(true);
    await expect(hit(writeRequest('user-a'))).resolves.toBe(true);
    const res = fakeRes();
    await expect(
      g.canActivate(ctx('BuildsController', 'create', writeRequest('user-a'), res)),
    ).rejects.toMatchObject({ status: 429 });
    expect(res.headers['x-rate-limit-policy']).toMatch(/^write;limit=2/);
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('a read is never spent against the write ceiling', async () => {
    const g = guardFor(cfg({ QUOTA_WRITES_PER_MINUTE: '1' }), null, false, accountJwt('user-a'));
    for (let i = 0; i < 3; i += 1) {
      const res = fakeRes();
      const req = readRequest('user-a');
      await expect(g.canActivate(ctx('BuildsController', 'mine', req, res))).resolves.toBe(true);
    }
  });

  it('a write whose token no account proves is not counted against any account', async () => {
    const g = guardFor(cfg({ QUOTA_WRITES_PER_MINUTE: '1' }), null, false, accountJwt('user-a'));
    /* A token for an account this guard does not know: the auth guard answers it, and it
       must not spend anyone's allowance. */
    for (let i = 0; i < 3; i += 1) {
      const res = fakeRes();
      const req = writeRequest('stranger');
      await expect(g.canActivate(ctx('BuildsController', 'create', req, res))).resolves.toBe(true);
    }
    // user-a's own allowance is untouched: its first write passes, its second is refused.
    await expect(
      g.canActivate(ctx('BuildsController', 'create', writeRequest('user-a'), fakeRes())),
    ).resolves.toBe(true);
    await expect(
      g.canActivate(ctx('BuildsController', 'create', writeRequest('user-a'), fakeRes())),
    ).rejects.toMatchObject({ status: 429 });
  });

  it('the edge layer does not count a covered path, so the flood breaker stays at zero', () => {
    const mw = new SecurityRateLimitMiddleware(
      loadConfig({
        NODE_ENV: 'test',
        JWT_ACCESS_SECRET: 'x'.repeat(48),
        SECURITY_RATE_LIMIT_PER_MINUTE: '1',
      }),
    );
    for (let i = 0; i < 3; i += 1) {
      const res = fakeRes();
      const next = jest.fn();
      mw.use(
        { path: '/api/v1/vehicles', headers: {}, ip: '203.0.113.9' } as unknown as Request,
        res as unknown as Response,
        next,
      );
      expect(next).toHaveBeenCalledTimes(1);
      expect(res.headers['ratelimit-limit']).toBeUndefined();
      expect(res.headersSent).toBe(false);
    }
  });

  it('the edge layer still refuses an uncovered path, and names the flood policy', () => {
    const mw = new SecurityRateLimitMiddleware(
      loadConfig({
        NODE_ENV: 'test',
        JWT_ACCESS_SECRET: 'x'.repeat(48),
        SECURITY_RATE_LIMIT_PER_MINUTE: '1',
      }),
    );
    const req = {
      path: '/api/v1/health',
      headers: { origin: 'https://example.com' },
      ip: '203.0.113.9',
    };
    const first = fakeRes();
    const firstNext = jest.fn();
    mw.use(req as unknown as Request, first as unknown as Response, firstNext);
    expect(firstNext).toHaveBeenCalledTimes(1);

    const second = fakeRes();
    const secondNext = jest.fn();
    mw.use(req as unknown as Request, second as unknown as Response, secondNext);
    expect(secondNext).not.toHaveBeenCalled();
    expect(second.headers['x-rate-limit-policy']).toBe(FLOOD_POLICY);
    expect(second.headers['retry-after']).toBeDefined();
  });

  it('the server bucket skips a covered path too', () => {
    const mw = new ServerToServerRateLimitMiddleware(
      loadConfig({
        NODE_ENV: 'test',
        JWT_ACCESS_SECRET: 'x'.repeat(48),
        SECURITY_SERVER_RATE_LIMIT_PER_MINUTE: '1',
      }),
    );
    for (let i = 0; i < 3; i += 1) {
      const res = fakeRes();
      const next = jest.fn();
      mw.use(
        { path: '/api/v1/parts', headers: {}, ip: '10.0.0.4' } as unknown as Request,
        res as unknown as Response,
        next,
      );
      expect(next).toHaveBeenCalledTimes(1);
      expect(res.headersSent).toBe(false);
    }
  });
});

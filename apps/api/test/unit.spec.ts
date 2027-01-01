import {
  ArgumentsHost,
  BadRequestException,
  ForbiddenException,
  HttpException,
  Logger,
} from '@nestjs/common';
import { loadConfig } from '../src/config/env';
import { ErrorFilter } from '../src/common/error.filter';
import { stripQuery } from '../src/common/logger';
import { ClientThrottlerGuard } from '../src/common/throttle.guard';

const GOOD = 'a'.repeat(40);

describe('loadConfig', () => {
  it('refuses a missing, short or placeholder JWT secret', () => {
    expect(() => loadConfig({})).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => loadConfig({ JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => loadConfig({ JWT_ACCESS_SECRET: `change-me-${GOOD}` })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
  });
  it('refuses to start in production without an explicit DATABASE_URL', () => {
    expect(() => loadConfig({ JWT_ACCESS_SECRET: GOOD, NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL/,
    );
    expect(() =>
      loadConfig({ JWT_ACCESS_SECRET: GOOD, NODE_ENV: 'production', DATABASE_URL: '   ' }),
    ).toThrow(/DATABASE_URL/);
  });
  it('refuses an empty-string DATABASE_URL in production', () => {
    expect(() =>
      loadConfig({ JWT_ACCESS_SECRET: GOOD, NODE_ENV: 'production', DATABASE_URL: '' }),
    ).toThrow(/DATABASE_URL/);
  });
  it('trims a set DATABASE_URL and falls back to the exact local URL outside production', () => {
    const prod = loadConfig({
      JWT_ACCESS_SECRET: GOOD,
      NODE_ENV: 'production',
      DATABASE_URL: '  postgresql://u@h/db  ',
    });
    expect(prod.databaseUrl).toBe('postgresql://u@h/db');
    // absent, empty and whitespace-only all fall through to the same development URL
    for (const value of [undefined, '', '   ']) {
      expect(loadConfig({ JWT_ACCESS_SECRET: GOOD, DATABASE_URL: value }).databaseUrl).toBe(
        'postgresql://gap:localdev_throwaway_7b3e91@localhost:5432/gap_dev',
      );
    }
  });
  it('applies safe defaults', () => {
    const c = loadConfig({ JWT_ACCESS_SECRET: GOOD });
    expect(c).toMatchObject({
      port: 4000,
      cookieSecure: true,
      rateLimitPerMinute: 60,
      trustProxyHops: 0,
      accessTtlSeconds: 900,
      refreshTtlDays: 30,
      logLevel: 'info',
      buildSha: 'dev',
    });
    expect(c.webOrigins).toEqual(['http://localhost:3000']);
  });
  it('reads overrides and splits several origins', () => {
    const c = loadConfig({
      JWT_ACCESS_SECRET: GOOD,
      API_PORT: '5000',
      COOKIE_SECURE: 'false',
      WEB_ORIGIN: 'https://a.test, https://b.test',
      RATE_LIMIT_PER_MINUTE: '5',
      TRUST_PROXY_HOPS: '2',
      BUILD_SHA: 'abc',
      LOG_LEVEL: 'warn',
      DATABASE_URL: 'postgresql://x/y',
    });
    expect(c).toMatchObject({
      port: 5000,
      cookieSecure: false,
      rateLimitPerMinute: 5,
      trustProxyHops: 2,
      buildSha: 'abc',
      logLevel: 'warn',
      databaseUrl: 'postgresql://x/y',
    });
    expect(c.webOrigins).toEqual(['https://a.test', 'https://b.test']);
  });
});

describe('cookieSecure production lock', () => {
  it('COOKIE_SECURE=false cannot strip Secure on a public phase off Vercel', () => {
    const c = loadConfig({
      JWT_ACCESS_SECRET: GOOD,
      GAP_PHASE: 'public',
      COOKIE_SECURE: 'false',
      DATABASE_URL: 'postgresql://x/y',
    });
    expect(c.cookieSecure).toBe(true);
  });
  it('declared private review on http keeps the local override', () => {
    const c = loadConfig({
      JWT_ACCESS_SECRET: GOOD,
      GAP_PHASE: 'private',
      COOKIE_SECURE: 'false',
    });
    expect(c.cookieSecure).toBe(false);
  });
});
describe('stripQuery', () => {
  it('removes the query string and tolerates undefined', () => {
    expect(stripQuery('/files?sig=SECRET&x=1')).toBe('/files');
    expect(stripQuery('/health')).toBe('/health');
    expect(stripQuery(undefined)).toBe('');
  });
});

function host(req: object) {
  const res: { status: jest.Mock; json: jest.Mock } = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  const h = {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }),
  } as unknown as ArgumentsHost;
  return { res, h };
}

describe('ErrorFilter', () => {
  const f = new ErrorFilter();
  it('hides the internals of unexpected errors and logs them', () => {
    const spy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { res, h } = host({ id: 'r1' });
    f.catch(new Error('db password is hunter2'), h);
    expect(res.status).toHaveBeenCalledWith(500);
    const body = res.json.mock.calls[0][0];
    expect(body).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      requestId: 'r1',
    });
    expect(JSON.stringify(body)).not.toContain('hunter2');
    f.catch('a string', host({}).h);
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });
  it('uses the request id "unknown" when none was set', () => {
    const { res, h } = host({});
    f.catch(new ForbiddenException('no'), h);
    expect(res.json.mock.calls[0][0]).toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
      requestId: 'unknown',
    });
  });
  it('maps validation arrays, custom codes, explicit details and plain HttpExceptions', () => {
    let c = host({ id: 'x' });
    f.catch(new BadRequestException(['email must be an email']), c.h);
    expect(c.res.json.mock.calls[0][0]).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: ['email must be an email'],
    });
    c = host({ id: 'x' });
    f.catch(new HttpException({ code: 'CUSTOM', message: 'm', details: { a: 1 } }, 409), c.h);
    expect(c.res.json.mock.calls[0][0]).toMatchObject({
      statusCode: 409,
      code: 'CUSTOM',
      message: 'm',
      details: { a: 1 },
    });
    c = host({ id: 'x' });
    f.catch(new HttpException('teapot', 418), c.h);
    expect(c.res.json.mock.calls[0][0]).toMatchObject({
      statusCode: 418,
      code: 'ERROR',
      message: 'teapot',
    });
    c = host({ id: 'x' });
    f.catch(new HttpException({ other: true }, 400), c.h);
    expect(c.res.json.mock.calls[0][0].code).toBe('BAD_REQUEST');
  });
});

describe('ClientThrottlerGuard tracker', () => {
  const jwt = { verify: jest.fn() };
  const g = new ClientThrottlerGuard(
    { throttlers: [] } as never,
    {} as never,
    {} as never,
    jwt as never,
    { rateLimitOnStoreError: null } as never,
  ) as unknown as { getTracker(r: object): Promise<string> };
  it('keys on the user when the token verifies, else on the IP', async () => {
    jwt.verify.mockReturnValueOnce({ sub: 'u1' });
    expect(await g.getTracker({ headers: { authorization: 'Bearer t' }, ip: '1.1.1.1' })).toBe(
      'user:u1',
    );
    jwt.verify.mockImplementationOnce(() => {
      throw new Error('bad');
    });
    expect(await g.getTracker({ headers: { authorization: 'Bearer t' }, ip: '1.1.1.1' })).toBe(
      'ip:1.1.1.1',
    );
    expect(await g.getTracker({ headers: {}, ip: '2.2.2.2' })).toBe('ip:2.2.2.2');
    expect(await g.getTracker({})).toBe('ip:unknown');
  });
});

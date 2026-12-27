import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  ThrottlerException,
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerStorage,
  getOptionsToken,
  getStorageToken,
} from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type Redis from 'ioredis';
import { APP_CONFIG, AppConfig, QUOTA_DEFAULTS, type QuotaProfile } from '../config/env';
import { buildLogger } from './logger';
import { FixedWindowCounter } from './throttle/fixed-window';
import { RATE_LIMIT_REDIS } from './throttle/redis-token';
import { recordStoreError, resolveStoreErrorMode } from './throttle/store-error';

/**
 * What the store-error log line says about a login refusal. A constant, not the request url:
 * the line names the route, and a query string has no business in a log.
 */
const LOGIN_ROUTE = 'auth/login';

/** The header a service presents to prove which service it is. */
export const QUOTA_TOKEN_HEADER = 'x-gap-quota-token';

/**
 * The policy name a refused authenticated write carries. The write ceiling is its own layer:
 * a client that reads and writes at the same rate must be able to tell which of the two
 * numbers it ran into, and the edge buckets never see an authenticated write at all.
 */
export const WRITE_POLICY = 'write';

/** The methods that change something. Everything else is a read. */
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** What a service signs. A constant, so the token is a stable proof and not a request digest. */
const QUOTA_TOKEN_PAYLOAD = 'gap-quota-v1';

/**
 * The eight read routes the quota owns, matched on the handler that answered rather than on
 * a path prefix: a prefix list drifts the moment a static route is added under a variable
 * one, and a route that fell out of the list would quietly fall back to a different limit.
 */
const QUOTA_ROUTES: ReadonlyArray<readonly [controller: string, handler: string, label: string]> = [
  ['VehiclesController', 'list', 'GET /api/v1/vehicles'],
  ['VehiclesController', 'one', 'GET /api/v1/vehicles/:id'],
  ['CatalogueController', 'facets', 'GET /api/v1/catalogue/facets'],
  ['SearchController', 'run', 'GET /api/v1/search'],
  ['PartsController', 'list', 'GET /api/v1/parts'],
  ['PartsController', 'one', 'GET /api/v1/parts/:slug'],
  ['PartBrandsController', 'list', 'GET /api/v1/part-brands'],
  ['PartCategoriesController', 'list', 'GET /api/v1/part-categories'],
];

/** How many routes the quota owns. The spec asserts this is eight. */
export const QUOTA_ROUTE_COUNT = QUOTA_ROUTES.length;

/** The label of the quota route this handler answers, or null when it is not one of the eight. */
export function quotaRouteFor(controller: string, handler: string): string | null {
  const hit = QUOTA_ROUTES.find(([c, h]) => c === controller && h === handler);
  return hit ? hit[2] : null;
}

/**
 * Which service a token proves, or null.
 *
 * The client does not name itself. It sends the token its secret produces, and the identity
 * is whichever configured secret produced the same token - so a caller cannot choose a
 * bucket, and one service's secret cannot speak for another. The comparison is made on two
 * buffers of the same length, so a refusal cannot be timed. No configured secret, no header
 * and any mismatch all return null: a caller that cannot prove an identity gets the
 * anonymous quota, never a service one.
 */
export function readQuotaServiceId(
  header: string | undefined,
  tokens: Record<string, string>,
): string | null {
  if (!header) return null;
  const given = Buffer.from(header, 'utf8');
  let matched: string | null = null;
  for (const [id, secret] of Object.entries(tokens)) {
    const expected = Buffer.from(
      createHmac('sha256', secret).update(QUOTA_TOKEN_PAYLOAD).digest('hex'),
      'utf8',
    );
    if (given.length !== expected.length) continue;
    if (timingSafeEqual(given, expected) && matched === null) matched = id;
  }
  return matched;
}

/** The token a service with this secret presents. Exported so the web tier and tests share it. */
export function quotaTokenFor(secret: string): string {
  return createHmac('sha256', secret).update(QUOTA_TOKEN_PAYLOAD).digest('hex');
}

/** The account fingerprint a login attempt is counted under. The address itself is never a key. */
export function accountFingerprint(email: string): string {
  return createHmac('sha256', 'gap-account')
    .update(email.trim().toLowerCase())
    .digest('hex')
    .slice(0, 32);
}

/**
 * Rate limit key: the signed-in user when the bearer token verifies, otherwise the client IP.
 * A signed-in client has its own bucket and is not drained by others on the same IP,
 * and one anonymous client cannot drain the API for everyone.
 *
 * The quota on the eight read routes and the two login counters are owned here. They are
 * counted in memory, per process - the same shape as the two edge layers, and the same
 * consequence, which is stated rather than hidden: 1000/minute per service identity is a
 * ceiling inside one instance across the covered routes, not a global ceiling shared by
 * every instance. A deployment with N instances admits up to N x that number. The store the
 * throttler uses is not involved, so a store outage cannot change these numbers.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  private readonly ipQuota: FixedWindowCounter;
  private readonly serviceQuota: FixedWindowCounter;
  private readonly loginByIp: FixedWindowCounter;
  private readonly loginByAccount: FixedWindowCounter;
  private readonly writeQuota: FixedWindowCounter;
  private readonly quota: QuotaProfile;
  /**
   * Built on the first refusal, not in the constructor: the guard is also built by hand in
   * tests and by callers that pass a partial config, and a logger that cannot be built must
   * never be the reason a request is refused - or, worse, admitted. A log line is written
   * only when a refusal actually happens, so the work is paid for then.
   */
  private refusalLog?: ReturnType<typeof buildLogger> | null;

  constructor(
    @Inject(getOptionsToken()) options: ThrottlerModuleOptions,
    @Inject(getStorageToken()) storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    /**
     * The shared rate-limit client. Three states, and they are not the same thing:
     *
     *  - a client: the store is configured, and it is asked whether it answers;
     *  - `null`: no store is configured on purpose, so login counts in memory and nothing is
     *    asked;
     *  - `undefined`: the provider is missing, which is a wiring fault rather than a
     *    deployment choice, and login refuses rather than run without a store.
     *
     * It is declared optional so a caller that builds the guard by hand still compiles, and
     * it has no default on purpose: a `= null` would turn the third state into the second
     * and hide a broken wiring.
     */
    @Optional()
    @Inject(RATE_LIMIT_REDIS)
    private readonly redis?: Redis | null,
  ) {
    super(options, storageService, reflector);
    this.quota = cfg.quota ?? QUOTA_DEFAULTS;
    this.ipQuota = new FixedWindowCounter(this.quota.perIpPerMinute);
    this.serviceQuota = new FixedWindowCounter(this.quota.perServicePerMinute);
    this.loginByIp = new FixedWindowCounter(this.quota.loginPerMinute);
    this.loginByAccount = new FixedWindowCounter(this.quota.loginPerMinute);
    this.writeQuota = new FixedWindowCounter(this.quota.writesPerMinute);
  }

  /** The logger a refusal writes through, built once. Never throws. */
  private log(): ReturnType<typeof buildLogger> | null {
    if (this.refusalLog === undefined) {
      try {
        this.refusalLog = buildLogger(this.cfg.logLevel ?? 'info');
      } catch {
        this.refusalLog = null;
      }
    }
    return this.refusalLog ?? null;
  }

  /**
   * A ThrottlerException is a normal 429 and passes through. Any other error means the
   * storage layer (Redis) failed: apply the configured policy - open (allow, loud log +
   * counter) or closed (503 in the standard error shape). Default: open for public
   * routes, closed for /auth/*.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      const controller = context.getClass().name;
      const handler = context.getHandler().name;

      if (controller === 'AuthController' && handler === 'login') {
        return await this.loginLimit(context);
      }
      const route = quotaRouteFor(controller, handler);
      if (route) return this.quotaLimit(context, route);

      /* An authenticated write is counted against its account, not against the address it
         came from: the account is what the order's 60/minute belongs to, and a signed-in
         client behind a shared address must not be refused for its neighbours' writes. An
         anonymous write keeps the shared per-client bucket below - and is answered by the
         auth guard, which is the refusal that matters for it. */
      const subject = this.authenticatedWriteSubject(context);
      if (subject) return this.writeLimit(context, subject);

      return await super.canActivate(context);
    } catch (err) {
      if (err instanceof ThrottlerException || err instanceof HttpException) throw err;
      const req = context.switchToHttp().getRequest<{ url?: string }>();
      const path = String(req.url ?? '');
      const mode = resolveStoreErrorMode(this.cfg.rateLimitOnStoreError, path);
      recordStoreError(mode, path, err);
      if (mode === 'open') return true;
      throw new ServiceUnavailableException({
        code: 'RATE_LIMIT_STORE_UNAVAILABLE',
        message: 'Rate limit store unavailable',
      });
    }
  }

  /**
   * A refusal in the platform's error shape, with the headers set by the layer that refused.
   *
   * The line is written once per window, not once per refused request, so a flood cannot
   * become a log flood; it carries the request id, the policy, the limit, the route and the
   * kind of key, and never the address or the account itself.
   */
  private refuse(
    res: Response,
    policy: string,
    limit: number,
    retryAfter: number,
    message: string,
    trace?: { route: string; requestId: string; keyType: string; count: number },
  ): never {
    res.setHeader('x-rate-limit-policy', `${policy};limit=${limit};w=60`);
    res.setHeader('Retry-After', String(retryAfter));
    if (trace && trace.count === limit + 1) {
      try {
        this.log()?.warn(
          {
            event: 'rate_limit_exceeded',
            policy,
            limit,
            route: trace.route,
            keyType: trace.keyType,
            retryAfterSeconds: retryAfter,
            requestId: trace.requestId,
          },
          'request over its rate limit',
        );
      } catch {
        /* A log line must never decide a request: the refusal stands either way. */
      }
    }
    throw new HttpException({ statusCode: 429, code: 'RATE_LIMIT_EXCEEDED', message }, 429);
  }

  /** The account a write is signed in as, or null when the request is not an authenticated write. */
  private authenticatedWriteSubject(context: ExecutionContext): string | null {
    const req = context.switchToHttp().getRequest<Request>();
    if (!WRITE_METHODS.has(String(req.method ?? 'GET').toUpperCase())) return null;
    const header = String((req.headers as Record<string, string | undefined>).authorization ?? '');
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return null;
    try {
      const claims = this.jwt.verify<{ sub: string }>(token, { algorithms: ['HS256'] });
      return claims.sub ? String(claims.sub) : null;
    } catch {
      /* An invalid token is an anonymous write: the auth guard answers it, and it must not
         be counted against an account it does not prove. */
      return null;
    }
  }

  /** The 60/minute an account may write, whatever address it writes from. */
  private writeLimit(context: ExecutionContext, subject: string): boolean {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const limit = this.quota.writesPerMinute;
    const decision = this.writeQuota.hit(`write:user:${subject}`);
    if (decision.allowed) return true;
    return this.refuse(
      res,
      WRITE_POLICY,
      limit,
      decision.retryAfterSeconds,
      `Too many writes: ${limit} per minute per account. Retry in ${decision.retryAfterSeconds}s.`,
      {
        route: req.path,
        requestId: (req as Request & { id?: string }).id ?? 'unknown',
        keyType: 'account',
        count: decision.count,
      },
    );
  }

  /** The quota the eight read routes share: one counter per service identity, one per IP. */
  private quotaLimit(context: ExecutionContext, route: string): boolean {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const headers = req.headers as Record<string, string | undefined>;
    const serviceId = readQuotaServiceId(headers[QUOTA_TOKEN_HEADER], this.cfg.quotaServiceTokens);
    const counter = serviceId ? this.serviceQuota : this.ipQuota;
    const limit = serviceId ? this.quota.perServicePerMinute : this.quota.perIpPerMinute;
    const key = serviceId
      ? `quota:service:${serviceId}`
      : `quota:ip:${String(req.ip ?? 'unknown')}`;
    const decision = counter.hit(key);
    if (decision.allowed) return true;
    return this.refuse(
      res,
      'quota',
      limit,
      decision.retryAfterSeconds,
      `Too many requests: ${limit} per minute ${serviceId ? 'per service' : 'per client IP'} on ${route}. Retry in ${decision.retryAfterSeconds}s.`,
      {
        route: req.path,
        requestId: (req as Request & { id?: string }).id ?? 'unknown',
        keyType: serviceId ? 'service' : 'ip',
        count: decision.count,
      },
    );
  }

  /**
   * Login carries two independent counters, and no third: the address it came from and a
   * fingerprint of the account it named. An attacker on one IP cannot spend an account's
   * attempts, and one account cannot be hammered from many addresses unnoticed.
   *
   * The two counters answer differently on purpose. An exhausted address is told so - 429,
   * with the policy and Retry-After every refusal carries. An exhausted account is not:
   * it gets the same 401 a wrong password gets, with no policy header and no Retry-After,
   * because a distinct answer would report which account is being held back. Either way the
   * attempt never reaches the auth service.
   *
   * The store is asked whether it answers before anything else: a PING, not an increment.
   * The counters here are in memory, so without that question a store outage would quietly
   * stop being a 503 on the one route that is closed when the store is down. The question
   * writes nothing, reads no key and consumes no quota. An unanswered question refuses the
   * attempt outright - the route-aware store policy is not consulted here, because an
   * explicit 'open' would otherwise admit a login with no counter at all.
   */
  private async loginLimit(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const limit = this.quota.loginPerMinute;
    const ip = String(req.ip ?? 'unknown');

    if (this.redis === undefined) {
      // The provider is missing rather than deliberately null. A login that cannot ask the
      // store is refused instead of counted in memory, so a broken wiring fails loudly.
      recordStoreError('closed', LOGIN_ROUTE, new Error('rate limit provider missing'));
      throw new ServiceUnavailableException({
        code: 'RATE_LIMIT_STORE_UNAVAILABLE',
        message: 'Rate limit store unavailable',
      });
    }

    if (this.redis) {
      try {
        await this.redis.ping();
      } catch (error) {
        // Login does not consult the store-error policy. That policy is route-aware and an
        // explicit RATE_LIMIT_ON_STORE_ERROR can override it, so asking it would let a
        // configured 'open' admit a login attempt with no counter at all. Here a store that
        // does not answer means no attempt is authenticated, and it is refused before either
        // counter is touched.
        recordStoreError('closed', LOGIN_ROUTE, error);
        throw new ServiceUnavailableException({
          code: 'RATE_LIMIT_STORE_UNAVAILABLE',
          message: 'Rate limit store unavailable',
        });
      }
    }

    const byIp = this.loginByIp.hit(`auth-ip:${ip}`);
    if (!byIp.allowed) {
      return this.refuse(
        res,
        'quota',
        limit,
        byIp.retryAfterSeconds,
        `Too many requests: ${limit} login attempts per minute from one client IP. Retry in ${byIp.retryAfterSeconds}s.`,
        {
          route: LOGIN_ROUTE,
          requestId: (req as Request & { id?: string }).id ?? 'unknown',
          keyType: 'ip',
          count: byIp.count,
        },
      );
    }

    const email = String((req.body as { email?: unknown } | undefined)?.email ?? '');
    const byAccount = this.loginByAccount.hit(`auth-account:${accountFingerprint(email)}`);
    if (!byAccount.allowed) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email or password is wrong',
      });
    }
    return true;
  }

  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const headers = (req.headers ?? {}) as Record<string, string | undefined>;
    const header = headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (token) {
      try {
        const claims = this.jwt.verify<{ sub: string }>(token, { algorithms: ['HS256'] });
        return `user:${claims.sub}`;
      } catch {
        /* an invalid token is treated as anonymous */
      }
    }
    return `ip:${String(req.ip ?? 'unknown')}`;
  }
}

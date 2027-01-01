import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { buildLogger } from '../common/logger';
import { APP_CONFIG, AppConfig } from '../config/env';
import {
  FixedWindowCounter,
  RATE_LIMIT_WINDOW_MS,
  clientIp,
  isServerToServer,
} from '../common/throttle/fixed-window';
import { API_PREFIX } from '../config/api-version';
import { rejectJson } from './reject';

/** Which bucket answered, in the `RateLimit-Bucket` header. */
export const CLIENT_LIMIT_BUCKET = 'client';

/** The policy name this layer writes on a refusal, in `x-rate-limit-policy`. */
export const FLOOD_POLICY = 'flood';

/**
 * The path prefixes that hold the eight read routes the throttler guard's quota owns:
 * vehicles (list and detail), catalogue facets, search, parts (list and detail), part-brands
 * and part-categories.
 *
 * A request on one of them is counted once, by the guard, and never by this layer. Two
 * ceilings on one request would refuse at whichever is lower, which would make the quota
 * profile - the one thing a deployment sets deliberately - the number that never applies.
 * The exclusion is by path shape because a middleware runs before routing and cannot see
 * which handler will answer; the guard matches on the handler itself, so the eight stay
 * exact. Only the eight shapes are excluded - a deeper path under the same prefix
 * (/vehicles/<id>/extra) reaches no quota handler, so it stays counted here instead of
 * flooding 404s under no ceiling at all.
 */
export const QUOTA_OWNED_PATHS: readonly string[] = [
  `/${API_PREFIX}/vehicles`,
  `/${API_PREFIX}/catalogue/facets`,
  `/${API_PREFIX}/search`,
  `/${API_PREFIX}/parts`,
  `/${API_PREFIX}/part-brands`,
  `/${API_PREFIX}/part-categories`,
];

/** Prefixes whose quota routes include one detail segment (/vehicles/:id, /parts/:slug). */
const QUOTA_DETAIL_PATHS: readonly string[] = [`/${API_PREFIX}/vehicles`, `/${API_PREFIX}/parts`];

/** Whether this path is one the guard's quota owns, and so must not be counted here. */
export function isQuotaOwnedPath(path: string, method = 'GET'): boolean {
  if (method.toUpperCase() !== 'GET') return false;
  const p = (path.length > 1 ? path.replace(/\/+$/, '') : path).toLowerCase();
  if (QUOTA_OWNED_PATHS.includes(p)) return true;
  return QUOTA_DETAIL_PATHS.some((prefix) => {
    if (!p.startsWith(`${prefix}/`)) return false;
    const rest = p.slice(prefix.length + 1);
    return rest.length > 0 && !rest.includes('/');
  });
}

/**
 * The visitor's edge ceiling: SECURITY_RATE_LIMIT_PER_MINUTE (default 100) requests per
 * minute per client IP, counted in memory and never globally, so one busy address cannot
 * drain the API for everyone else.
 *
 * It owns the client bucket only. A request with no Origin and no Sec-Fetch-* header is
 * server-to-server - the web tier's own fetch, a script, a CLI - and is passed straight
 * through to ServerToServerRateLimitMiddleware (common/throttle/server-limit.middleware),
 * which counts it in the server bucket at SECURITY_SERVER_RATE_LIMIT_PER_MINUTE. Each
 * request is therefore counted exactly once: the site's aggregate traffic has its own
 * ceiling and never spends a visitor's, and a visitor's requests are never counted twice.
 *
 * The shared, cross-instance bucket stays with the Nest throttler (REDIS_URL); this layer
 * is the per-IP edge ceiling described in docs/security/threat-model.md.
 */
@Injectable()
export class SecurityRateLimitMiddleware implements NestMiddleware {
  private readonly counter: FixedWindowCounter;
  private readonly log: ReturnType<typeof buildLogger>;

  constructor(@Inject(APP_CONFIG) cfg: AppConfig) {
    this.counter = new FixedWindowCounter(cfg.securityRateLimitPerMinute);
    this.log = buildLogger(cfg.logLevel);
  }

  use(req: Request, res: Response, next: NextFunction): void {
    // The quota's own routes are counted by the guard, once, and not here.
    if (isQuotaOwnedPath(req.path, req.method)) {
      next();
      return;
    }

    // Server-to-server requests are counted in their own bucket, by their own middleware.
    if (isServerToServer(req)) {
      next();
      return;
    }

    const ip = clientIp(req);
    const decision = this.counter.hit(`${CLIENT_LIMIT_BUCKET}:${ip}`);

    // The RateLimit-* fields describe this edge ceiling. The older X-RateLimit-* trio is
    // left to the Nest throttler, which sets it from the per-client bucket: two layers
    // writing one header with different numbers would only mislead a client.
    res.setHeader('RateLimit-Limit', String(decision.limit));
    res.setHeader('RateLimit-Remaining', String(decision.remaining));
    res.setHeader('RateLimit-Reset', String(decision.resetInSeconds));
    res.setHeader('RateLimit-Policy', `${decision.limit};w=${RATE_LIMIT_WINDOW_MS / 1000}`);
    res.setHeader('RateLimit-Bucket', CLIENT_LIMIT_BUCKET);

    if (decision.allowed) {
      next();
      return;
    }

    res.setHeader('Retry-After', String(decision.retryAfterSeconds));
    // The refusal names the policy that refused, so a client can tell the flood breaker
    // from the quota without reading the body.
    res.setHeader('x-rate-limit-policy', FLOOD_POLICY);
    // One line per client per window, not one per refused request: a flood must not
    // become a log flood. The line carries no address: the key type and the request id are
    // enough to follow one refusal through the trace, and an address in a log is a record of
    // who visited what.
    if (decision.count === decision.limit + 1) {
      this.log.warn(
        {
          event: 'security_rate_limit_exceeded',
          policy: FLOOD_POLICY,
          limit: decision.limit,
          route: req.path,
          keyType: 'ip',
          retryAfterSeconds: decision.retryAfterSeconds,
          requestId: (req as Request & { id?: string }).id ?? 'unknown',
        },
        'client IP over the edge rate limit',
      );
    }
    rejectJson(
      req,
      res,
      429,
      'RATE_LIMIT_EXCEEDED',
      `Too many requests: ${decision.limit} per minute per client IP. Retry in ${decision.retryAfterSeconds}s.`,
    );
  }
}

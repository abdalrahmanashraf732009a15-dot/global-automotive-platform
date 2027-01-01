import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { buildLogger } from '../logger';
import { APP_CONFIG, AppConfig } from '../../config/env';
import { rejectJson } from '../../security/reject';
import { FLOOD_POLICY, isQuotaOwnedPath } from '../../security/rate-limit.middleware';
import {
  FixedWindowCounter,
  RATE_LIMIT_WINDOW_MS,
  clientIp,
  isServerToServer,
} from './fixed-window';

/**
 * The code a refusal from the server bucket carries. It is deliberately not
 * RATE_LIMIT_EXCEEDED: this bucket is the web tier's own traffic, so a 429 here means
 * the site is asking the API for more than the deployment allows, and whoever reads the
 * log or the alert must be able to tell that apart from a visitor being throttled.
 * A visitor's refusal stays RATE_LIMIT_EXCEEDED (the client bucket and the throttler).
 */
export const SERVER_LIMIT_CODE = 'SERVER_LIMIT';

/** Which bucket answered, in the `RateLimit-Bucket` header. */
export const SERVER_LIMIT_BUCKET = 'server';

/**
 * The web tier's own ceiling, kept in its own bucket.
 *
 * The API keys the per-visitor limit on the client IP. The web server calls the API from
 * one address for the whole site, so without this split every visitor would share the web
 * server's 100/minute and one busy page would refuse the whole site. A request with no
 * Origin and no Sec-Fetch-* header is server-to-server and is counted here, at
 * SECURITY_SERVER_RATE_LIMIT_PER_MINUTE (default 1000) per source IP; a browser-marked
 * request never reaches this counter and stays with SecurityRateLimitMiddleware at 100.
 * One request is counted once: each middleware passes the other's requests straight
 * through.
 *
 * Like the client bucket, this is store-free - no Redis, no I/O - so a store outage cannot
 * take the API down with it. The counter is per process; the shared, cross-instance count
 * stays with the throttler.
 */
@Injectable()
export class ServerToServerRateLimitMiddleware implements NestMiddleware {
  private readonly counter: FixedWindowCounter;
  private readonly log: ReturnType<typeof buildLogger>;

  constructor(@Inject(APP_CONFIG) cfg: AppConfig) {
    this.counter = new FixedWindowCounter(cfg.securityServerRateLimitPerMinute);
    this.log = buildLogger(cfg.logLevel);
  }

  use(req: Request, res: Response, next: NextFunction): void {
    // The quota's own routes are counted by the guard, once, and not here: this bucket is
    // the site's aggregate ceiling, and applying it to the covered reads would refuse them
    // before the quota ever saw them.
    if (isQuotaOwnedPath(req.path, req.method)) {
      next();
      return;
    }

    // A browser-marked request is the client bucket's business, and it must not be
    // counted here as well: two counters on one request would refuse at half the limit.
    if (!isServerToServer(req)) {
      next();
      return;
    }

    const ip = clientIp(req);
    const decision = this.counter.hit(`${SERVER_LIMIT_BUCKET}:${ip}`);

    res.setHeader('RateLimit-Limit', String(decision.limit));
    res.setHeader('RateLimit-Remaining', String(decision.remaining));
    res.setHeader('RateLimit-Reset', String(decision.resetInSeconds));
    res.setHeader('RateLimit-Policy', `${decision.limit};w=${RATE_LIMIT_WINDOW_MS / 1000}`);
    res.setHeader('RateLimit-Bucket', SERVER_LIMIT_BUCKET);

    if (decision.allowed) {
      next();
      return;
    }

    res.setHeader('Retry-After', String(decision.retryAfterSeconds));
    res.setHeader('x-rate-limit-policy', FLOOD_POLICY);
    // One line per source per window, not one per refused request: a flood must not
    // become a log flood. No address in the line, for the same reason as the client bucket.
    if (decision.count === decision.limit + 1) {
      this.log.warn(
        {
          event: 'server_rate_limit_exceeded',
          policy: FLOOD_POLICY,
          limit: decision.limit,
          route: req.path,
          keyType: 'server',
          retryAfterSeconds: decision.retryAfterSeconds,
          requestId: (req as Request & { id?: string }).id ?? 'unknown',
        },
        'server-to-server caller over its own rate limit',
      );
    }
    rejectJson(
      req,
      res,
      429,
      SERVER_LIMIT_CODE,
      `Too many requests: ${decision.limit} per minute from one server address. Retry in ${decision.retryAfterSeconds}s.`,
    );
  }
}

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
import { rejectJson } from './reject';

/** Which bucket answered, in the `RateLimit-Bucket` header. */
export const CLIENT_LIMIT_BUCKET = 'client';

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
    // One line per client per window, not one per refused request: a flood must not
    // become a log flood.
    if (decision.count === decision.limit + 1) {
      this.log.warn(
        {
          event: 'security_rate_limit_exceeded',
          ip,
          bucket: CLIENT_LIMIT_BUCKET,
          path: req.path,
          limit: decision.limit,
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

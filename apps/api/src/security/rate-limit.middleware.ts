import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { buildLogger } from '../common/logger';
import { APP_CONFIG, AppConfig } from '../config/env';
import { rejectJson } from './reject';

/** One fixed window of a minute: cheap to reason about, and a client that bursts is refused. */
export const RATE_LIMIT_WINDOW_MS = 60_000;

/**
 * Memory ceiling for the per-client table. A fixed-window counter is a Map entry per
 * client per minute, so an address-scanning attacker could otherwise grow it without
 * bound. Past this size the expired windows are dropped and then the oldest ones.
 */
export const RATE_LIMIT_MAX_CLIENTS = 50_000;

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  count: number;
  remaining: number;
  /** Whole seconds until this window resets; never 0 so Retry-After is always usable. */
  resetInSeconds: number;
  retryAfterSeconds: number;
}

/**
 * Per-client fixed-window counter. Pure and synchronous on purpose: no I/O in the
 * request path, so the middleware cannot turn a Redis outage into an API outage.
 * The shared, cross-instance bucket is the Nest throttler's job (REDIS_URL); this
 * layer is the per-IP edge ceiling described in docs/security/threat-model.md.
 */
export class FixedWindowCounter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number = RATE_LIMIT_WINDOW_MS,
    private readonly maxClients: number = RATE_LIMIT_MAX_CLIENTS,
  ) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new Error(`rate limit must be an integer >= 1 (got ${String(limit)})`);
    }
  }

  hit(key: string, now: number = Date.now()): RateLimitDecision {
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (this.buckets.size >= this.maxClients) this.evict(now);
      bucket = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    const resetInSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    return {
      allowed: bucket.count <= this.limit,
      limit: this.limit,
      count: bucket.count,
      remaining: Math.max(0, this.limit - bucket.count),
      resetInSeconds,
      retryAfterSeconds: resetInSeconds,
    };
  }

  get size(): number {
    return this.buckets.size;
  }

  /** Drop expired windows first (cheap, keeps live clients), then the oldest entries. */
  private evict(now: number): void {
    for (const [key, bucket] of this.buckets) if (bucket.resetAt <= now) this.buckets.delete(key);
    while (this.buckets.size >= this.maxClients) {
      const oldest = this.buckets.keys().next();
      if (oldest.done) break;
      this.buckets.delete(oldest.value);
    }
  }
}

/**
 * True when the request carries no browser evidence at all: no Origin and no Sec-Fetch-*
 * header. That is how the web tier's own server-side fetch reaches the API, and how a
 * script or a CLI reaches it. Browsers always send at least one of the two on a
 * cross-origin or unsafe request, and Chrome/Firefox/Safari send Sec-Fetch-Site on reads.
 *
 * This is not X-Forwarded-For forwarding: nothing is read from a header the caller
 * controls, and the web tier's traffic is not relabelled as a visitor's. It is the one
 * distinction the API can make on its own, so the site's aggregate traffic gets its own
 * ceiling instead of spending the per-visitor budget.
 */
export function isServerToServer(req: Request): boolean {
  if (req.headers.origin) return false;
  for (const name of Object.keys(req.headers)) {
    if (name.toLowerCase().startsWith('sec-fetch-')) return false;
  }
  return true;
}

/**
 * The client address as Express resolved it. `req.ip` honours the `trust proxy` setting
 * wired from TRUST_PROXY_HOPS, so behind a proxy the bucket is the real client and not
 * the proxy address that every request shares.
 */
export function clientIp(req: Request): string {
  const raw = req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

/**
 * Edge rate limit, in two buckets:
 *
 * - browser-marked requests: SECURITY_RATE_LIMIT_PER_MINUTE (default 100) per client IP.
 * - server-to-server requests: SECURITY_SERVER_RATE_LIMIT_PER_MINUTE (default 1000) per
 *   source IP. The web tier reaches the API from one address for the whole site, so those
 *   calls get their own ceiling instead of spending a single visitor's budget.
 *
 * Per client, never global: one busy address cannot drain the API for everyone else, and
 * the headers tell a well-behaved client where it stands before it is refused.
 */
@Injectable()
export class SecurityRateLimitMiddleware implements NestMiddleware {
  private readonly clientCounter: FixedWindowCounter;
  private readonly serverCounter: FixedWindowCounter;
  private readonly log: ReturnType<typeof buildLogger>;

  constructor(@Inject(APP_CONFIG) cfg: AppConfig) {
    this.clientCounter = new FixedWindowCounter(cfg.securityRateLimitPerMinute);
    this.serverCounter = new FixedWindowCounter(cfg.securityServerRateLimitPerMinute);
    this.log = buildLogger(cfg.logLevel);
  }

  use(req: Request, res: Response, next: NextFunction): void {
    const ip = clientIp(req);
    const serverToServer = isServerToServer(req);
    // Two buckets, because one address can be a whole website or a single visitor:
    // browser-marked requests get the per-visitor ceiling, the web tier's own calls get
    // the aggregate one. Neither drains the other.
    const bucket = serverToServer ? 'server' : 'client';
    const counter = serverToServer ? this.serverCounter : this.clientCounter;
    const decision = counter.hit(`${bucket}:${ip}`);

    // The RateLimit-* fields describe this edge ceiling. The older X-RateLimit-* trio is
    // left to the Nest throttler, which sets it from the per-client bucket: two layers
    // writing one header with different numbers would only mislead a client.
    res.setHeader('RateLimit-Limit', String(decision.limit));
    res.setHeader('RateLimit-Remaining', String(decision.remaining));
    res.setHeader('RateLimit-Reset', String(decision.resetInSeconds));
    res.setHeader('RateLimit-Policy', `${decision.limit};w=${RATE_LIMIT_WINDOW_MS / 1000}`);
    res.setHeader('RateLimit-Bucket', bucket);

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
          bucket,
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

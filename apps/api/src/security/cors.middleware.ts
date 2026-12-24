import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { APP_CONFIG, AppConfig } from '../config/env';
import { rejectJson } from './reject';

/** Mirrors what the API accepted before WP24: reads, the writes the web app makes, preflight. */
const ALLOWED_METHODS = 'GET, POST, OPTIONS';
const ALLOWED_HEADERS = 'Content-Type, Authorization, X-Request-Id, X-CSRF-Token';
const EXPOSED_HEADERS = [
  'X-Request-Id',
  'X-CSRF-Token',
  'RateLimit-Limit',
  'RateLimit-Remaining',
  'RateLimit-Reset',
  'RateLimit-Policy',
  'RateLimit-Bucket',
  'Retry-After',
].join(', ');
const PREFLIGHT_MAX_AGE_SECONDS = 600;

/**
 * Turns WEB_ORIGIN into an allowlist, refusing anything that is not a bare origin.
 * A wildcard is not a shortcut here: `*` would let any site read authenticated
 * responses, and `https://*.example.com` would let any tenant of a shared domain in.
 */
export function parseCorsAllowlist(origins: string[]): string[] {
  const list = origins.map((o) => o.trim()).filter(Boolean);
  if (list.length === 0) {
    throw new Error(
      'WEB_ORIGIN must list at least one explicit origin; the CORS allowlist is empty',
    );
  }
  for (const origin of list) {
    if (origin.includes('*')) {
      throw new Error(`WEB_ORIGIN must be explicit: wildcard origin "${origin}" is refused`);
    }
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`WEB_ORIGIN entry "${origin}" is not a URL origin`);
    }
    if (parsed.origin !== origin) {
      throw new Error(
        `WEB_ORIGIN entry "${origin}" must be a bare origin (scheme://host[:port], no path)`,
      );
    }
  }
  return list;
}

/**
 * Explicit CORS allowlist. An allowed origin gets the headers it needs; any other origin
 * is refused outright with 403 instead of quietly losing its headers, so a misconfigured
 * deployment shows up in the logs as a rejection rather than as an empty response body.
 * Preflight from an unknown origin is refused the same way.
 */
@Injectable()
export class CorsAllowlistMiddleware implements NestMiddleware {
  private readonly allowed: Set<string>;

  constructor(@Inject(APP_CONFIG) cfg: AppConfig) {
    this.allowed = new Set(parseCorsAllowlist(cfg.webOrigins));
  }

  use(req: Request, res: Response, next: NextFunction): void {
    // The response differs by origin, so caches must key on it.
    res.vary('Origin');
    const origin = req.headers.origin;
    if (!origin) {
      next();
      return;
    }
    if (!this.allowed.has(origin)) {
      rejectJson(
        req,
        res,
        403,
        'CORS_ORIGIN_DENIED',
        `Origin ${origin} is not in the API's CORS allowlist.`,
      );
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Expose-Headers', EXPOSED_HEADERS);

    const isPreflight =
      req.method === 'OPTIONS' && req.headers['access-control-request-method'] !== undefined;
    if (isPreflight) {
      res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS);
      res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS);
      res.setHeader('Access-Control-Max-Age', String(PREFLIGHT_MAX_AGE_SECONDS));
      res.status(204).end();
      return;
    }
    next();
  }
}

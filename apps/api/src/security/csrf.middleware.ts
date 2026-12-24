import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { APP_CONFIG, AppConfig } from '../config/env';
import { rejectJson } from './reject';

/**
 * The refresh cookie is the only cookie the API authenticates a request with
 * (REFRESH_COOKIE in auth.controller.ts, HttpOnly, Path=/auth). A cookie the browser
 * attaches on its own is exactly what a cross-site request forges, so it is the trigger
 * for the CSRF checks below. Bearer-token requests carry no ambient credential and are
 * not CSRF-able, so they are left alone.
 */
export const COOKIE_AUTH_COOKIES: readonly string[] = ['gap_rt'];

export const CSRF_COOKIE = 'gap_csrf';
export const CSRF_HEADER = 'x-csrf-token';
/** Readable by the page's own JavaScript on purpose: it has to be echoed in the header. */
export const CSRF_COOKIE_MAX_AGE_MS = 30 * 86_400_000;

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Sec-Fetch-Site values that mean "this request came from our own page". */
const SAME_ORIGIN_FETCH_SITES = new Set(['same-origin', 'none']);

/**
 * Signed double-submit token: `<nonce>.<hmac>`. The signature is what makes the
 * double submit safe - a value an attacker can plant in the victim's cookie jar
 * (from a sibling host, say) does not carry a valid MAC and is refused.
 */
/** The MAC key: derived from the JWT secret, so a leaked CSRF MAC says nothing about tokens. */
export function csrfKeyFromSecret(secret: string): Buffer {
  return createHmac('sha256', secret).update('gap-csrf-v1').digest();
}

export function signCsrfToken(
  key: Buffer,
  nonce: string = randomBytes(32).toString('base64url'),
): string {
  const mac = createHmac('sha256', key).update(nonce).digest('base64url');
  return `${nonce}.${mac}`;
}

export function verifyCsrfToken(key: Buffer, token: string | undefined): boolean {
  if (!token) return false;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot === token.length - 1) return false;
  const nonce = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(createHmac('sha256', key).update(nonce).digest('base64url'));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Reads one cookie straight from the Cookie header, so the check does not depend on
 * cookie-parser having run earlier: a middleware whose security value silently becomes
 * "no cookies, therefore nothing to protect" when a sibling is removed is not a control.
 */
export function readCookie(req: Request, name: string): string | undefined {
  const parsed = (req as Request & { cookies?: Record<string, string | undefined> }).cookies;
  const fromParser = parsed?.[name];
  if (typeof fromParser === 'string' && fromParser.length > 0) return fromParser;
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    const value = part.slice(eq + 1).trim();
    return value.length > 0 ? value : undefined;
  }
  return undefined;
}

/** `https://app.example` from a Referer header, or null when it is absent or unparseable. */
export function originOfReferer(referer: string | undefined): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

/**
 * CSRF protection for the cookie-authenticated routes: same-origin plus a token.
 *
 * 1. Same-origin. A request that carries Origin (every browser POST does, cross-site or
 *    not) must name an origin on the CORS allowlist. A request without Origin falls back
 *    to Sec-Fetch-Site, then to Referer.
 * 2. Token. The X-CSRF-Token header must match the signed gap_csrf cookie exactly.
 *
 * A request with neither Origin, Sec-Fetch-Site nor Referer is not browser-initiated
 * (server-to-server, curl, the web tier's own fetch), and a non-browser client cannot be
 * made to replay a victim's cookies, so the token is not demanded of it. That is also why
 * the API keeps working for the Next.js server routes, which send no Origin header.
 */
@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  private readonly key: Buffer;
  private readonly origins: Set<string>;
  private readonly secureCookie: boolean;

  constructor(@Inject(APP_CONFIG) cfg: AppConfig) {
    // Derived, not the JWT secret itself: a CSRF MAC leaking tells an attacker nothing
    // about access-token signing.
    this.key = csrfKeyFromSecret(cfg.jwtAccessSecret);
    this.origins = new Set(cfg.webOrigins.map((o) => o.trim()).filter(Boolean));
    this.secureCookie = cfg.cookieSecure;
  }

  use(req: Request, res: Response, next: NextFunction): void {
    if (SAFE_METHODS.has(req.method)) {
      // A read is where a client picks the token up: the page's first data request hands
      // out the cookie, and an expired or tampered one is replaced. Writes never mint a
      // token, so a refused write cannot hand the caller a fresh credential either.
      this.issueTokenIfMissing(req, res);
      next();
      return;
    }
    const cookieAuthenticated = COOKIE_AUTH_COOKIES.some((name) => Boolean(readCookie(req, name)));
    if (!cookieAuthenticated) {
      next();
      return;
    }

    const origin = req.headers.origin;
    const fetchSite = req.headers['sec-fetch-site'];
    const referer = req.headers.referer;
    const browserInitiated = Boolean(origin ?? fetchSite ?? referer);

    if (browserInitiated && !this.sameOrigin(origin, fetchSite, referer)) {
      rejectJson(
        req,
        res,
        403,
        'CSRF_ORIGIN_REJECTED',
        'Cross-site request refused: the request origin is not allowed.',
      );
      return;
    }

    if (browserInitiated) {
      const cookieToken = readCookie(req, CSRF_COOKIE);
      const headerToken = req.headers[CSRF_HEADER];
      if (!cookieToken) {
        rejectJson(
          req,
          res,
          403,
          'CSRF_TOKEN_MISSING',
          `Missing ${CSRF_COOKIE} cookie: reload the page to receive a CSRF token.`,
        );
        return;
      }
      if (typeof headerToken !== 'string' || !verifyCsrfToken(this.key, cookieToken)) {
        rejectJson(
          req,
          res,
          403,
          'CSRF_TOKEN_INVALID',
          `Missing or invalid ${CSRF_HEADER} header for a cookie-authenticated request.`,
        );
        return;
      }
      if (headerToken !== cookieToken) {
        rejectJson(
          req,
          res,
          403,
          'CSRF_TOKEN_MISMATCH',
          `The ${CSRF_HEADER} header does not match the ${CSRF_COOKIE} cookie.`,
        );
        return;
      }
    }

    next();
  }

  /** Origin wins; without it Sec-Fetch-Site, then the Referer's origin. */
  private sameOrigin(
    origin: string | undefined,
    fetchSite: string | undefined,
    referer: string | undefined,
  ): boolean {
    if (origin) return this.origins.has(origin);
    if (fetchSite) return SAME_ORIGIN_FETCH_SITES.has(String(fetchSite));
    return this.origins.has(originOfReferer(referer) ?? '');
  }

  private issueTokenIfMissing(req: Request, res: Response): void {
    const existing = readCookie(req, CSRF_COOKIE);
    if (verifyCsrfToken(this.key, existing)) {
      // Re-expose it for same-origin script without touching the cookie.
      res.setHeader('X-CSRF-Token', existing as string);
      return;
    }
    const token = signCsrfToken(this.key);
    res.cookie(CSRF_COOKIE, token, {
      httpOnly: false,
      secure: this.secureCookie,
      sameSite: 'lax',
      path: '/',
      maxAge: CSRF_COOKIE_MAX_AGE_MS,
    });
    res.setHeader('X-CSRF-Token', token);
  }
}

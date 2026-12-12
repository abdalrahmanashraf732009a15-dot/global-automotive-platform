import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, of } from 'rxjs';
import { APP_CONFIG, AppConfig } from '../config/env';

/**
 * Cache policy for the public catalogue reads.
 *
 * Two layers, both plain HTTP semantics, no new response shape:
 *
 * 1. `Cache-Control` on the response, so a browser, a proxy or a CDN may reuse
 *    the body for the number of seconds the route declares. This is the real
 *    caching mechanism the HTTP stack already has; the API does not invent one.
 * 2. A short in-process cache, so a burst of identical requests inside one
 *    instance is answered from memory instead of running the query again. Its
 *    TTL is `API_CACHE_TTL_SECONDS` (0 turns it off), capped by the route's own
 *    max-age.
 *
 * What it deliberately is not: a cache that outlives the data. The catalogue is
 * written by the importer and the admin routes, not by this process, so the only
 * invalidation is time. That is why the TTL is seconds, not minutes, and why
 * `X-Cache` says HIT or MISS on every cached route: a stale answer is visible
 * rather than silent.
 */
export const PUBLIC_CACHE_TTL = 'gap:public-cache-ttl-seconds';

/** Marks a GET route as cacheable for `seconds` of max-age. */
export const Cacheable = (seconds: number): MethodDecorator =>
  SetMetadata(PUBLIC_CACHE_TTL, seconds);

interface CacheEntry {
  body: unknown;
  expiresAt: number;
}

/** Bounded so a hostile query-string space cannot grow it without limit. */
const MAX_ENTRIES = 256;

@Injectable()
export class PublicCacheInterceptor implements NestInterceptor {
  private readonly entries = new Map<string, CacheEntry>();

  constructor(
    private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const declared = this.reflector.getAllAndOverride<number | undefined>(PUBLIC_CACHE_TTL, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (declared === undefined || declared <= 0) return next.handle();

    const http = context.switchToHttp();
    const req = http.getRequest<{
      method: string;
      originalUrl?: string;
      url?: string;
      headers: Record<string, string | undefined>;
    }>();
    const res = http.getResponse<{ setHeader(name: string, value: string): void }>();

    // Only a GET is cacheable: every write path must reach the database.
    if (req.method !== 'GET') return next.handle();

    res.setHeader(
      'Cache-Control',
      `public, max-age=${declared}, stale-while-revalidate=${declared}`,
    );

    const ttlSeconds = Math.min(declared, this.cfg.cacheTtlSeconds);
    if (ttlSeconds <= 0) {
      res.setHeader('X-Cache', 'MISS');
      return next.handle();
    }

    const key = req.originalUrl ?? req.url ?? '';
    const now = Date.now();
    const hit = this.entries.get(key);
    if (hit && hit.expiresAt > now) {
      res.setHeader('X-Cache', 'HIT');
      return of(hit.body);
    }
    if (hit) this.entries.delete(key);

    return new Observable<unknown>((subscriber) => {
      res.setHeader('X-Cache', 'MISS');
      const sub = next.handle().subscribe({
        next: (body) => {
          this.remember(key, body, now + ttlSeconds * 1000);
          subscriber.next(body);
        },
        error: (err: unknown) => subscriber.error(err),
        complete: () => subscriber.complete(),
      });
      return () => sub.unsubscribe();
    });
  }

  private remember(key: string, body: unknown, expiresAt: number): void {
    if (body === undefined) return;
    if (this.entries.size >= MAX_ENTRIES) {
      const oldest = this.entries.keys().next();
      if (!oldest.done) this.entries.delete(oldest.value);
    }
    this.entries.set(key, { body, expiresAt });
  }
}

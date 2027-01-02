import { unversionedPath } from '../../config/api-version';
import { buildLogger } from '../logger';

export type StoreErrorMode = 'open' | 'closed';

/**
 * Failure policy when the rate limit store (Redis) errors.
 * Explicit RATE_LIMIT_ON_STORE_ERROR wins; otherwise the default is route-aware:
 * open for public routes (availability first), closed for /auth/* (credential
 * endpoints must not lose their brute-force protection silently).
 *
 * The route is matched after the version segment is removed (WP63): the policy names the
 * route, not the URL, so it keeps holding when the surface moves under /api/v1.
 */
export function resolveStoreErrorMode(
  configured: StoreErrorMode | null,
  path: string,
): StoreErrorMode {
  if (configured) return configured;
  /* Express routing is case-insensitive and resolves dot segments, so the
     policy must classify the path the router actually serves:
     /API/V1/AUTH/REFRESH and /api/v1/./auth/register reach the auth handlers
     and must fail closed, not slip past a literal lowercase prefix. */
  const segments: string[] = [];
  for (const segment of path.split('?')[0].toLowerCase().split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') segments.pop();
    else segments.push(segment);
  }
  const route = unversionedPath(`/${segments.join('/')}`);
  return route === '/auth' || route.startsWith('/auth/') ? 'closed' : 'open';
}

const counts = { open: 0, closed: 0, total: 0 };

const logger = buildLogger(process.env.LOG_LEVEL ?? 'info');

/** Loud structured log plus an in-memory counter (test-observable). */
export function recordStoreError(mode: StoreErrorMode, path: string, error: unknown): void {
  counts.total += 1;
  counts[mode] += 1;
  logger.error(
    {
      event: 'rate_limit_store_error',
      policy: mode,
      path,
      error: error instanceof Error ? error.message : String(error),
      counters: { ...counts },
    },
    `rate limit store error - failing ${mode}`,
  );
}

export function getStoreErrorCounts(): { open: number; closed: number; total: number } {
  return { ...counts };
}

/** Test hook. */
export function resetStoreErrorCounts(): void {
  counts.open = 0;
  counts.closed = 0;
  counts.total = 0;
}

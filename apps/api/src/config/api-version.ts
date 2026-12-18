/**
 * WP63 (order 066): the version segment every client-facing route lives under, and the
 * legacy surface that redirects into it.
 *
 * Until this change the API's routes sat at the root (`/vehicles`, `/auth/login`). A
 * versioned path is now canonical; legacy paths still point to the same contract.
 *
 * Two routes stay outside the version, and the reason is operational rather than cosmetic:
 * `/health` is what a load balancer and the container healthcheck poll, and `/metrics` is
 * what Prometheus scrapes. Neither is part of the client contract, both are configured in
 * files this package does not own (ops/monitoring/prometheus.yml, docker-compose.yml,
 * .github/workflows/*.yml), and versioning them would turn a deployment cutover into an
 * outage. They are named here so the exclusion is a decision someone made, not a category
 * that was forgotten.
 *
 * The Swagger routes (`/api/docs`, `/api/docs-json`) also stay where they are: they serve
 * the documentation of every version, so they cannot belong to one of them.
 */

/** The major version in the URL. The compatibility boundary clients pin themselves to. */
export const API_URL_VERSION = 'v1';

/** The segment the versioned surface lives under, without slashes: `api/v1`. */
export const API_PREFIX = `api/${API_URL_VERSION}`;

/** Keep unversioned callers on their original contract when a future major ships. */
const LEGACY_TARGET_PREFIX = 'api/v1';

/** Routes served outside the versioned surface, by path without a leading slash. */
export const UNVERSIONED_ROUTES: readonly string[] = ['health', 'health/live', 'metrics'];

/** Root-level route families served before WP63, from the pre-versioned controllers. */
const LEGACY_ROOT_SEGMENTS: ReadonlySet<string> = new Set([
  'accounts',
  'admin',
  'auth',
  'builds',
  'contact',
  'currencies',
  'media',
  'push',
  'search',
  'studio',
  'users',
  'vdv',
  'vehicles',
]);

/** A first segment beginning with `v` and a digit is reserved for explicit versions. */
function versionSegment(segment: string): boolean {
  try {
    return /^v[0-9]/i.test(decodeURIComponent(segment));
  } catch {
    return /^v[0-9]/i.test(segment);
  }
}

/** Recognize unknown versions before any legacy alias can redirect them into v1. */
export function isUnsupportedApiVersion(originalUrl: string): boolean {
  const [path] = originalUrl.split('?', 1);
  const [, namespace, segment] = path.split('/', 3);
  return (
    path.startsWith('/') &&
    namespace?.toLowerCase() === 'api' &&
    Boolean(segment && segment !== API_URL_VERSION && versionSegment(segment))
  );
}

/**
 * Redirect the old root paths and the unversioned `/api/*` alias to v1, query intact.
 * Explicit versions (supported or not), Swagger and operational routes never redirect.
 */
export function legacyRedirectTarget(originalUrl: string): string | null {
  if (!originalUrl.startsWith('/')) return null;
  const queryAt = originalUrl.indexOf('?');
  const path = queryAt === -1 ? originalUrl : originalUrl.slice(0, queryAt);
  const query = queryAt === -1 ? '' : originalUrl.slice(queryAt);
  const [, namespace, segment] = path.split('/', 3);
  if (namespace.toLowerCase() === 'api') {
    if (!segment) return path.length <= 5 ? `/${LEGACY_TARGET_PREFIX}${query}` : null;
    if (versionSegment(segment) || segment.toLowerCase().startsWith('docs')) return null;
    return `/${LEGACY_TARGET_PREFIX}${path.slice('/api'.length)}${query}`;
  }
  if (!LEGACY_ROOT_SEGMENTS.has(namespace.toLowerCase())) return null;
  return `/${LEGACY_TARGET_PREFIX}${path}${query}`;
}

/**
 * The path with the version segment removed, so a policy written against a route
 * (`/auth/*` fails closed when the rate-limit store dies) keeps matching after the surface
 * moved under the version. `/api/v1/auth/login` becomes `/auth/login`; an unversioned path is
 * returned unchanged.
 */
export function unversionedPath(path: string): string {
  const prefix = `/${API_PREFIX}`;
  if (path === prefix || path === `${prefix}/`) return '/';
  return path.startsWith(`${prefix}/`) ? path.slice(prefix.length) : path;
}

/**
 * The path a documented route is served at. The health and metrics routes are outside the
 * version, everything else is under it, so the contract tests can take a route's documented
 * path and ask the app for it without hard-coding the prefix at each call site.
 */
export function servedPath(documentPath: string): string {
  if (!documentPath.startsWith('/')) return documentPath;
  if (
    UNVERSIONED_ROUTES.some(
      (route) => documentPath === `/${route}` || documentPath.startsWith(`/${route}/`),
    )
  )
    return documentPath;
  return `/${API_PREFIX}${documentPath}`;
}

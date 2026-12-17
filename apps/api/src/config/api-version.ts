/**
 * WP63 (order 066): the version segment every client-facing route lives under, and the
 * legacy surface that redirects into it.
 *
 * Until this change the API's routes sat at the root (`/vehicles`, `/auth/login`). A
 * version cannot be added to a path later without either breaking every client or
 * pretending the old path was always versioned, so the surface moves once, now, while the
 * only clients are this repository's own web tier and its test suites.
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

/** The pre-versioning segment, which now redirects. */
export const LEGACY_API_PREFIX = 'api';

/** Routes served outside the versioned surface, by path without a leading slash. */
export const UNVERSIONED_ROUTES: readonly string[] = ['health', 'health/live', 'metrics'];

/** The documentation routes under `/api`, which are not versioned and not redirected. */
const DOCS_SEGMENTS: readonly string[] = ['docs'];

/**
 * Where a legacy request must be sent, or `null` when it is not a legacy request.
 *
 * Pure and exported so the rule can be tested without an HTTP server: the redirect is the
 * one place a mistake would silently send a client to the wrong route.
 *
 * - `/api/<route>` becomes `/api/v1/<route>`, query string included.
 * - `/api` becomes `/api/v1`.
 * - `/api/v1...` is already versioned: no redirect, or every request would loop.
 * - `/api/docs...` is documentation, not the API: no redirect.
 */
export function legacyRedirectTarget(originalUrl: string): string | null {
  if (!originalUrl.startsWith(`/${LEGACY_API_PREFIX}`)) return null;
  const queryAt = originalUrl.indexOf('?');
  const path = queryAt === -1 ? originalUrl : originalUrl.slice(0, queryAt);
  const query = queryAt === -1 ? '' : originalUrl.slice(queryAt);
  if (path === `/${LEGACY_API_PREFIX}` || path === `/${LEGACY_API_PREFIX}/`)
    return `/${API_PREFIX}${query}`;
  if (!path.startsWith(`/${LEGACY_API_PREFIX}/`)) return null;
  const rest = path.slice(LEGACY_API_PREFIX.length + 2);
  const [segment] = rest.split('/');
  if (segment === 'v1') return null;
  // `docs` covers /api/docs, /api/docs-json and /api/docs-yaml: the documentation of every
  // version, which cannot belong to one of them.
  if (DOCS_SEGMENTS.some((docs) => segment.startsWith(docs))) return null;
  return `/${API_PREFIX}/${rest}${query}`;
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

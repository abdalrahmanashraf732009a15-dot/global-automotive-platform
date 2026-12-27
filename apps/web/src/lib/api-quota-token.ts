import 'server-only';

/**
 * The proof the web server presents when it calls the API on a visitor's behalf.
 *
 * The API counts those reads against a service identity rather than the visitor's address,
 * because one page render fans out into many API calls and the site's own traffic would
 * otherwise spend a visitor's budget. The web tier does not name itself: it sends the token
 * its secret produces, and the API decides which identity that is by finding the configured
 * secret that produces the same token. A caller cannot choose a bucket, and one service's
 * token cannot speak for another.
 *
 * Three rules keep the token from becoming a leak, the same three the trusted-source header
 * lives by:
 *
 *  - it is only attached on the server: `server-only` makes a client import a build error,
 *    and the runtime check below keeps a bundler that ignored the marker from shipping it;
 *  - it is only attached to the read paths the quota covers, by path and nothing else, so a
 *    token cannot follow a redirect or a new call site;
 *  - it is never logged, and an absent token is not an error: the call goes out unproven and
 *    the API answers it against the visitor's own quota.
 */
export const QUOTA_TOKEN_HEADER = 'x-gap-quota-token';

/**
 * The eight read routes the API's quota owns, as path patterns - all eight, so a page render
 * never spends a visitor's budget on any of them. `/search` is here because the search page
 * renders server-side like the rest: leaving it out made the site's own search count against
 * the address it happened to leave from, which is the shared-IP refusal #119's order names.
 *
 * Nothing else is proven: a route the quota does not own (the studio's camera presets, an
 * admin write) is answered against the caller's own quota, and a new call site cannot inherit
 * the token by being added under one of these prefixes.
 */
const QUOTA_PATHS: readonly RegExp[] = [
  /^\/vehicles$/,
  /^\/vehicles\/[^/]+$/,
  /^\/catalogue\/facets$/,
  /^\/search$/,
  /^\/parts$/,
  /^\/parts\/[^/]+$/,
  /^\/part-brands$/,
  /^\/part-categories$/,
];

/** Whether a path is one of the seven the web tier proves itself on. Query string ignored. */
export function isQuotaProvenPath(path: string): boolean {
  const pathOnly = path.split('?')[0].replace(/\/+$/, '');
  return QUOTA_PATHS.some((pattern) => pattern.test(pathOnly));
}

/**
 * The headers to merge into a server-side API call, for a given path.
 *
 * Nothing is thrown and nothing is guessed: no token configured, a path outside the seven, or
 * a call made in the browser all return no header, and the request is sent as an ordinary
 * unproven one.
 */
export function quotaTokenHeaders(
  path: string,
  env: Record<string, string | undefined> = process.env,
  inBrowser: boolean = typeof window !== 'undefined',
): Record<string, string> {
  if (inBrowser) return {};
  if (!isQuotaProvenPath(path)) return {};
  const token = (env.API_QUOTA_TOKEN ?? '').trim();
  if (!token) return {};
  return { [QUOTA_TOKEN_HEADER]: token };
}

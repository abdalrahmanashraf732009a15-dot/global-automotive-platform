/**
 * The URL the parts proxy asks the API for.
 *
 * The API's client surface is versioned, and `apiBase()` in `./api-base` is the one
 * place that knows the version. The first version of the proxy built its own
 * `${API_URL}/${path}`, which asked an unversioned path the API does not serve: every
 * call from the two parts pages ended in a 500 there and not in the API. The caller
 * passes the base in, so this file has no second copy of the prefix and nothing to
 * drift from `api-base.ts`.
 */

/** A path segment arrives from the URL, so a stray slash at either end is dropped. */
function trimSegment(segment: string): string {
  return segment.replace(/^\/+|\/+$/g, '');
}

/**
 * `['parts']` + `'?take=1'` + `http://localhost:4000/api/v1`
 *   -> `http://localhost:4000/api/v1/parts?take=1`
 */
export function partsProxyUrl(path: string[], search = '', base: string): string {
  const prefix = base.replace(/\/+$/, '');
  const tail = path
    .map(trimSegment)
    .filter((segment) => segment.length > 0)
    .join('/');
  return `${prefix}/${tail}${search}`;
}

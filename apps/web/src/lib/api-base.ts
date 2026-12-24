/**
 * Where the API lives, and which version of it this app speaks (WP63, order 066).
 *
 * The API's client surface is versioned (`/api/v1/...`). Keeping the version in one place
 * means the next move - a v2 that this app adopts while older clients stay on v1 - is a
 * change to this file plus the routes it calls, not a search through every fetch.
 *
 * `API_URL` stays the origin (`http://localhost:4000`); it is not expected to carry the
 * version, so a deployment that sets it keeps working unchanged.
 */
export const API_VERSION_PREFIX = '/api/v1';

/** The API origin with its version segment, no trailing slash. */
export function apiBase(): string {
  const origin = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
  return `${origin}${API_VERSION_PREFIX}`;
}

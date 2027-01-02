import 'server-only';
import { getVercelOidcToken } from '@vercel/oidc';

/**
 * The proof a preview's web server attaches when it calls the preview API.
 *
 * A preview API sits behind Deployment Protection, so a request without proof is refused.
 * The proof is a Vercel OIDC token issued to this deployment, attached in
 * `x-vercel-trusted-oidc-idp-token`. Three rules keep it from becoming a leak:
 *
 *  - it is only ever attached in a preview deployment (VERCEL_ENV=preview);
 *  - it is only ever attached to the API origin this app is configured with, so a URL that
 *    is not that origin gets no token at all;
 *  - a preview request does not follow redirects, so a redirect cannot carry the token to
 *    another host.
 *
 * `server-only` makes importing this module from a client bundle a build error, so the token
 * cannot reach the browser. The test runner gets an empty stub of that marker through the
 * patched package below, which is what lets a plain `node --test` import this file without
 * weakening the barrier in the app.
 */
export const TRUSTED_OIDC_HEADER = 'x-vercel-trusted-oidc-idp-token';

export type TokenGetter = () => Promise<string | null | undefined>;

/** True only on a Vercel preview deployment, whatever phase the code is configured for. */
export function isPreviewDeploymentEnv(env: Record<string, string | undefined>): boolean {
  return (env.VERCEL_ENV ?? '').trim().toLowerCase() === 'preview';
}

/** The API origin this app is configured with, with no trailing slash. */
export function configuredApiOrigin(env: Record<string, string | undefined>): string {
  return (env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
}

/** Whether a request URL goes to the configured API origin, and to nothing else. */
export function isConfiguredApiDestination(
  targetUrl: string,
  env: Record<string, string | undefined>,
): boolean {
  let target: URL;
  let allowed: URL;
  try {
    target = new URL(String(targetUrl));
    allowed = new URL(configuredApiOrigin(env));
  } catch {
    return false;
  }
  return target.origin === allowed.origin;
}

/**
 * The headers to merge into a server-side API call, for a given destination.
 *
 * Nothing is thrown: when the token cannot be obtained, or the destination is not the
 * configured API origin, the call goes out without the header and the API answers as it
 * would for any unproven request.
 */
export async function trustedSourceHeaders(
  targetUrl: string,
  env: Record<string, string | undefined> = process.env,
  getToken: TokenGetter = getVercelOidcToken,
): Promise<Record<string, string>> {
  if (!isPreviewDeploymentEnv(env)) return {};
  if (!isConfiguredApiDestination(targetUrl, env)) return {};
  try {
    const token = await getToken();
    if (!token) return {};
    return { [TRUSTED_OIDC_HEADER]: token };
  } catch {
    return {};
  }
}

/**
 * Redirect policy for a server-side API call.
 *
 * In a preview the request must not follow a redirect, because a followed redirect would
 * resend the token to wherever it points. Everywhere else the previous behaviour stands.
 */
export function apiRequestPolicy(env: Record<string, string | undefined>): { redirect?: 'manual' } {
  return isPreviewDeploymentEnv(env) ? { redirect: 'manual' } : {};
}

/**
 * One server-side call to the API, with the proof attached only where it belongs.
 *
 * Wrapping the fetch keeps the three rules in one place: the token is decided per
 * destination, a preview request is sent with `redirect: 'manual'`, and nothing else about
 * the call changes. The dependency seam exists so a test can prove what actually goes out on
 * the wire instead of trusting the helper's return value.
 */
export async function authorizedApiFetch(
  targetUrl: string,
  init: RequestInit = {},
  deps: {
    env?: Record<string, string | undefined>;
    getToken?: TokenGetter;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<Response> {
  const env = deps.env ?? process.env;
  const getToken = deps.getToken ?? getVercelOidcToken;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const headers = {
    ...((init.headers as Record<string, string> | undefined) ?? {}),
    ...(await trustedSourceHeaders(targetUrl, env, getToken)),
  };
  return fetchImpl(targetUrl, { ...init, headers, ...apiRequestPolicy(env) });
}

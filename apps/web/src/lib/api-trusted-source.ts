import { isPreviewDeployment } from '../../scripts/preview-mode.mjs';

/**
 * The header a preview's web server sends when it calls the preview API.
 *
 * A preview API sits behind Deployment Protection, so a request without proof is refused.
 * The proof is a Vercel OIDC token issued to this deployment, which the web server fetches
 * per request and attaches to the API call. It exists only on the server: the token is never
 * handed to the browser, never written to a log, and never sent anywhere but the API origin
 * this app is configured with.
 *
 * Outside a preview deployment the function returns no header at all, so production keeps
 * calling the API exactly as it did.
 */
export const TRUSTED_OIDC_HEADER = 'x-vercel-trusted-oidc-idp-token';

export type TokenGetter = () => Promise<string | null | undefined>;

async function vercelOidcToken(): Promise<string | null> {
  // Imported by name so the package is optional at type-check time and never bundled into a
  // client build: only a server call in a preview deployment reaches this line.
  const moduleName = '@vercel/oidc';
  const mod = (await import(moduleName)) as { getVercelOidcToken: () => Promise<string | null> };
  return (await mod.getVercelOidcToken()) ?? null;
}

/**
 * The headers to merge into a server-side API call.
 *
 * A failure to obtain a token is not thrown: the call goes out without the header and the
 * preview API answers as it would for any unproven request. What must never happen is the
 * token appearing in an error message, so the failure carries no detail.
 */
export async function trustedSourceHeaders(
  env: Record<string, string | undefined> = process.env,
  getToken: TokenGetter = vercelOidcToken,
): Promise<Record<string, string>> {
  if (!isPreviewDeployment(env as NodeJS.ProcessEnv)) return {};
  try {
    const token = await getToken();
    if (!token) return {};
    return { [TRUSTED_OIDC_HEADER]: token };
  } catch {
    return {};
  }
}

// META-011: what "this is a preview deployment" means on the web side.
//
// One function decides it, and the two places a crawler reads (robots.txt and the
// X-Robots-Tag response header) both ask it, so a preview cannot be indexable through one
// and hidden through the other.
//
// The mode is the pair: GAP_PHASE=preview, which the phase gate refuses anywhere but a
// Vercel preview, and VERCEL_ENV=preview, which is Vercel's own description of the
// deployment. Either one alone is not a preview.

/** True only on a deployment that is both configured for preview and running as one. */
export function isPreviewDeployment(env = process.env) {
  return (
    (env.GAP_PHASE ?? '').trim().toLowerCase() === 'preview' &&
    (env.VERCEL_ENV ?? '').trim().toLowerCase() === 'preview'
  );
}

/** The header every response carries in preview mode. */
export const PREVIEW_ROBOTS_HEADER = { key: 'X-Robots-Tag', value: 'noindex, nofollow' };

/**
 * robots.txt for the deployment. A preview disallows everything: noindex is the header a
 * crawler honours, and this is the file it reads first.
 */
export function robotsPolicy(preview) {
  return preview
    ? { rules: { userAgent: '*', disallow: '/' } }
    : { rules: { userAgent: '*', allow: '/' } };
}

/** The origins a preview may claim, from Vercel's own variables (mirrors phase.ts). */
export function previewDeploymentOrigins(vercelUrl, vercelBranchUrl) {
  const out = [];
  for (const raw of [vercelUrl, vercelBranchUrl]) {
    const value = (raw ?? '').trim().replace(/\/+$/, '');
    if (!value) continue;
    const origin = value.startsWith('http') ? value : `https://${value}`;
    if (!out.includes(origin)) out.push(origin);
  }
  return out;
}

/** A comparable origin: https, no trailing slash, no path. Null when it is not one. */
export function normaliseOrigin(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (url.pathname !== '/' && url.pathname !== '') return null;
    return url.origin;
  } catch {
    return null;
  }
}

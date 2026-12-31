/**
 * Branch-review surface flags (reviewer decision, 2026-12-31).
 *
 * The full account profile, the garage and the community viewer are built on
 * the work branch so the reviewer can open them there, while production stays
 * closed until the review, merge and publish decision is taken. A surface is
 * therefore:
 *
 *   - closed by default (no variable, or any value other than `open`);
 *   - open only where the deployment explicitly sets its variable to `open`
 *     (a branch preview / local review), and
 *   - hard-closed on a production deployment (`VERCEL_ENV=production` or
 *     `GAP_PHASE=public`) whatever the variable says, so an environment
 *     mistake cannot publish an unreviewed surface. Opening production later
 *     is a deliberate code change taken with the merge/publish decision.
 *
 * Finance is stricter still: it stays closed whatever any variable says
 * until a verified source for prices, rates and instalments exists and a
 * separate decision opens it. No financed figure is ever invented here.
 *
 * Public registration follows the existing API rule
 * (`PUBLIC_REGISTRATION=open`, closed by default; accounts are issued by an
 * administrator meanwhile). Production is hard-closed even if that variable is opened by mistake. The web side mirrors that lock so the
 * sign-up page can state the closed state up front instead of after a
 * submit; the API remains the authority that refuses.
 */
export type SurfaceName = 'account' | 'garage' | 'communityViewer' | 'finance';

const ENV_OF: Record<SurfaceName, string> = {
  account: 'VISION_ACCOUNT',
  garage: 'VISION_GARAGE',
  communityViewer: 'VISION_COMMUNITY_VIEWER',
  finance: 'VISION_FINANCE',
};

export type FlagEnv = Record<string, string | undefined>;

/** True on a deployment that serves the public production site. */
export function isProductionDeployment(env: FlagEnv): boolean {
  return (
    (env.VERCEL_ENV ?? '').trim().toLowerCase() === 'production' ||
    (env.GAP_PHASE ?? '').trim().toLowerCase() === 'public'
  );
}

function explicitlyOpen(env: FlagEnv, name: string): boolean {
  return (env[name] ?? '').trim().toLowerCase() === 'open';
}

/** Whether a branch-review surface may be shown in this deployment. */
export function surfaceOpen(surface: SurfaceName, env: FlagEnv = process.env): boolean {
  /* Finance: closed until a verified source and a separate decision. No
     environment variable opens it, on any deployment. */
  if (surface === 'finance') return false;
  if (isProductionDeployment(env)) return false;
  return explicitlyOpen(env, ENV_OF[surface]);
}

/** Whether public registration is open (mirrors the API switch). */
export function publicRegistrationOpen(env: FlagEnv = process.env): boolean {
  if (isProductionDeployment(env)) return false;
  return explicitlyOpen(env, 'PUBLIC_REGISTRATION');
}

/**
 * The refusal body a same-origin proxy returns while a surface is closed, or
 * null when it is open. Proxies check this before any API call so a closed
 * surface is refused at the web origin too, not only by the API behind it —
 * the same FEATURE_CLOSED code the API answers, so clients see one shape.
 */
export function closedSurfaceBody(
  surface: SurfaceName,
  env: FlagEnv = process.env,
): { code: 'FEATURE_CLOSED'; message: string } | null {
  if (surfaceOpen(surface, env)) return null;
  return {
    code: 'FEATURE_CLOSED',
    message: `The ${surface} surface is not open on this deployment`,
  };
}

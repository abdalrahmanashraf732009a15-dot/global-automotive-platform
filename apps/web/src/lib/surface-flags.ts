/**
 * Expanded first-launch surface flags (reviewer decisions, 2026-12-31 and 2027-01-01).
 *
 * The account profile, garage and community viewer are complete authenticated
 * surfaces in the expanded first launch: ownership is enforced by the API,
 * community writes pass moderation, and none of them needs photo storage.
 * They are therefore:
 *
 *   - closed by default (no variable, or any value other than `open`);
 *   - open only where the deployment explicitly sets its variable to `open`;
 *   - in production, open only on a recognised, non-contradictory production
 *     declaration (`VERCEL_ENV=production` and/or `GAP_PHASE=public`) plus
 *     that explicit variable. An undeclared or misspelled production runtime
 *     stays closed, so a copied variable alone cannot publish a surface.
 *
 * Finance is stricter still: it stays closed whatever any variable says
 * until a verified source for prices, rates and instalments exists and a
 * separate decision opens it. No financed figure is ever invented here.
 *
 * Community, part and admin-media uploads remain storage-gated by the reviewer's
 * storage decision: today's local-disk driver is temporary, not durable
 * production storage, so upload is hard-closed in production whatever its
 * variable says until a free durable store is proven with supervision,
 * deletion and backup and a deliberate code decision opens it. The picker
 * is hidden while closed; reading/deleting existing photos stays available
 * for supervision.
 *
 * Public registration follows the existing API rule
 * (`PUBLIC_REGISTRATION=open`, closed by default; accounts are issued by an
 * administrator meanwhile). Production is hard-closed even if that variable is opened by mistake. The web side mirrors that lock so the
 * sign-up page can state the closed state up front instead of after a
 * submit; the API remains the authority that refuses.
 */
export type SurfaceName =
  | 'account'
  | 'garage'
  | 'communityViewer'
  | 'communityPhotoUpload'
  | 'partPhotoUpload'
  | 'adminMediaUpload'
  | 'finance';

const ENV_OF: Record<SurfaceName, string> = {
  account: 'VISION_ACCOUNT',
  garage: 'VISION_GARAGE',
  communityViewer: 'VISION_COMMUNITY_VIEWER',
  communityPhotoUpload: 'VISION_COMMUNITY_PHOTO_UPLOAD',
  partPhotoUpload: 'VISION_PART_PHOTO_UPLOAD',
  adminMediaUpload: 'VISION_ADMIN_MEDIA_UPLOAD',
  finance: 'VISION_FINANCE',
};

export type FlagEnv = Record<string, string | undefined>;

/** Complete authenticated surfaces admitted to the expanded first launch. */
const PRODUCTION_LAUNCHABLE: ReadonlySet<SurfaceName> = new Set([
  'account',
  'garage',
  'communityViewer',
]);

/** Uploads stay hard-closed in production until durable storage is proven. */
const STORAGE_GATED: ReadonlySet<SurfaceName> = new Set([
  'communityPhotoUpload',
  'partPhotoUpload',
  'adminMediaUpload',
]);

/**
 * True on a deployment that serves the public production site.
 *
 * `VERCEL_ENV=production` and `GAP_PHASE=public` say so outright. A bare
 * production runtime (`NODE_ENV=production`) that declares neither a Vercel
 * environment nor a phase is also treated as production: an undeclared
 * production process must not open a branch-review surface just because a
 * variable was copied into its environment. A declared preview/private
 * review deployment stays reviewable, which is where these surfaces open.
 */
export function isProductionDeployment(env: FlagEnv): boolean {
  const vercelEnv = (env.VERCEL_ENV ?? '').trim().toLowerCase();
  const phase = (env.GAP_PHASE ?? '').trim().toLowerCase();
  if (vercelEnv === 'production' || phase === 'public') return true;
  const knownVercel = vercelEnv === '' || vercelEnv === 'preview' || vercelEnv === 'development';
  const knownPhase = phase === '' || phase === 'private' || phase === 'preview';
  /* Fail closed: a misspelled or invented deployment declaration is not a
     branch-review declaration. Only the exact preview/private values above
     can keep a production runtime reviewable. */
  if (!knownVercel || !knownPhase) return true;
  /* Only a declared preview/private review deployment keeps a production
     runtime reviewable. `VERCEL_ENV=development` copied into a production
     process is not such a declaration and must not unlock surfaces. */
  if (vercelEnv === 'preview' || phase === 'private' || phase === 'preview') return false;
  return (env.NODE_ENV ?? '').trim().toLowerCase() === 'production';
}

/**
 * A production declaration clear enough to admit a launchable surface when
 * its own variable is also explicitly open. Contradictory, unknown or absent
 * declarations fail closed; `NODE_ENV=production` alone is not a launch
 * decision.
 */
export function isRecognisedProductionDeployment(env: FlagEnv): boolean {
  const vercelEnv = (env.VERCEL_ENV ?? '').trim().toLowerCase();
  const phase = (env.GAP_PHASE ?? '').trim().toLowerCase();
  const knownVercel = ['', 'production', 'preview', 'development'].includes(vercelEnv);
  const knownPhase = ['', 'public', 'private', 'preview'].includes(phase);
  if (!knownVercel || !knownPhase) return false;
  if (vercelEnv === 'preview' || vercelEnv === 'development') return false;
  if (phase === 'private' || phase === 'preview') return false;
  return vercelEnv === 'production' || phase === 'public';
}

/** A deployment explicitly declared as preview/private branch review. */
export function isDeclaredReviewDeployment(env: FlagEnv): boolean {
  const vercelEnv = (env.VERCEL_ENV ?? '').trim().toLowerCase();
  const phase = (env.GAP_PHASE ?? '').trim().toLowerCase();
  return (
    !isProductionDeployment(env) &&
    (vercelEnv === 'preview' || phase === 'private' || phase === 'preview')
  );
}

function explicitlyOpen(env: FlagEnv, name: string): boolean {
  return (env[name] ?? '').trim().toLowerCase() === 'open';
}

/** Whether a surface may be shown in this deployment. */
export function surfaceOpen(surface: SurfaceName, env: FlagEnv = process.env): boolean {
  /* Finance: closed until a verified source and a separate decision. No
     environment variable opens it, on any deployment. */
  if (surface === 'finance') return false;
  if (!explicitlyOpen(env, ENV_OF[surface])) return false;
  if (STORAGE_GATED.has(surface) && isProductionDeployment(env)) return false;
  if (PRODUCTION_LAUNCHABLE.has(surface) && isProductionDeployment(env)) {
    return isRecognisedProductionDeployment(env);
  }
  return !isProductionDeployment(env);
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

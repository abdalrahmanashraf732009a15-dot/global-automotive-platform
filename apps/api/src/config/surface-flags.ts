import { CanActivate, ForbiddenException, Injectable } from '@nestjs/common';

/**
 * Expanded first-launch surface flags (reviewer decisions, 2026-12-31 and 2027-01-01) — the API half
 * of `apps/web/src/lib/surface-flags.ts`, with the same semantics so the two
 * sides cannot disagree:
 *
 *   - account, garage and community viewer are complete authenticated
 *     surfaces in the expanded first launch (API ownership checks, community
 *     moderation, no photo-storage dependency);
 *   - every surface is closed by default and opens only on its explicit
 *     `open` variable;
 *   - those three may open in production only on a recognised,
 *     non-contradictory production declaration plus the explicit variable;
 *     an undeclared or misspelled production runtime stays closed.
 *
 * The web UI hiding a surface is never the only lock: every endpoint behind
 * one of these flags refuses here too, so production cannot be reached by
 * calling the API directly.
 *
 * Community, part and admin vehicle-media uploads remain storage-gated by the
 * reviewer's storage decision: the only driver today is temporary local
 * disk, which is not durable production storage. Upload therefore stays
 * hard-closed in production — whatever its variable says — until a free
 * durable store is proven together with supervision, deletion and backup,
 * and a deliberate code decision opens it. Reading and deleting an already
 * stored photo are not gated: supervision and removal must keep working.
 */
export type SurfaceName =
  | 'account'
  | 'garage'
  | 'communityViewer'
  | 'communityPhotoUpload'
  | 'partPhotoUpload'
  | 'adminMediaUpload';

const ENV_OF: Record<SurfaceName, string> = {
  account: 'VISION_ACCOUNT',
  garage: 'VISION_GARAGE',
  communityViewer: 'VISION_COMMUNITY_VIEWER',
  communityPhotoUpload: 'VISION_COMMUNITY_PHOTO_UPLOAD',
  partPhotoUpload: 'VISION_PART_PHOTO_UPLOAD',
  adminMediaUpload: 'VISION_ADMIN_MEDIA_UPLOAD',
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

/**
 * Public registration remains production-locked: it may open only on an explicitly opened non-production
 * deployment, never in production by environment variable alone.
 */
export function publicRegistrationOpen(env: FlagEnv = process.env): boolean {
  if (isProductionDeployment(env)) return false;
  return (env.PUBLIC_REGISTRATION ?? '').trim().toLowerCase() === 'open';
}

/** Whether a surface may answer in this deployment. */
export function surfaceOpen(surface: SurfaceName, env: FlagEnv = process.env): boolean {
  if ((env[ENV_OF[surface]] ?? '').trim().toLowerCase() !== 'open') return false;
  if (STORAGE_GATED.has(surface) && isProductionDeployment(env)) return false;
  if (PRODUCTION_LAUNCHABLE.has(surface) && isProductionDeployment(env)) {
    return isRecognisedProductionDeployment(env);
  }
  return !isProductionDeployment(env);
}

/**
 * Guard form of requireSurfaceOpen. Guards run before interceptors, so an
 * upload route behind this guard refuses a closed surface before Multer
 * buffers the file into memory — the handler check alone only refused
 * after the whole body had been read.
 */
export function surfaceGuard(surface: SurfaceName) {
  @Injectable()
  class SurfaceGuard implements CanActivate {
    canActivate(): boolean {
      requireSurfaceOpen(surface);
      return true;
    }
  }
  return SurfaceGuard;
}

/** Refuse with a named code when the surface is closed in this deployment. */
export function requireSurfaceOpen(surface: SurfaceName, env: FlagEnv = process.env): void {
  if (!surfaceOpen(surface, env)) {
    throw new ForbiddenException({
      code: 'FEATURE_CLOSED',
      message: `The ${surface} surface is not open on this deployment`,
    });
  }
}

/**
 * Swagger mounts for local/test work, or anywhere only on the explicit
 * OPENAPI_DOCS=public opt-in. A declared preview/private review deployment
 * is reachable by other people, so `off` must really keep docs off there.
 */
export function openApiDocsShouldMount(mode: string, env: FlagEnv = process.env): boolean {
  /* A leaked OPENAPI_DOCS=public from another environment must not mount
     Swagger in production: hard-closed there like the other surfaces. */
  if (isProductionDeployment(env)) return false;
  if (mode === 'public') return true;
  return !isProductionDeployment(env) && !isDeclaredReviewDeployment(env);
}

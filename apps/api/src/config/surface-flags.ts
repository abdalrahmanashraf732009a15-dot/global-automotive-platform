import { CanActivate, ForbiddenException, Injectable } from '@nestjs/common';

/**
 * Branch-review surface flags (reviewer decision, 2026-12-31) — the API half
 * of `apps/web/src/lib/surface-flags.ts`, with the same semantics so the two
 * sides cannot disagree:
 *
 *   - closed by default (no variable, or any value other than `open`);
 *   - open only where the deployment explicitly sets its variable to `open`
 *     (a branch preview / local review), and
 *   - hard-closed on a production deployment (`VERCEL_ENV=production`,
 *     `GAP_PHASE=public`, or an undeclared `NODE_ENV=production` runtime)
 *     whatever the variable says, until the review,
 *     merge and publish decision opens it deliberately.
 *
 * The web UI hiding a surface is never the only lock: every endpoint behind
 * one of these flags refuses here too, so production cannot be reached by
 * calling the API directly.
 *
 * Community, part and admin vehicle-media uploads are in the same branch-review class by the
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
 * Public registration follows the same production lock as the branch-review
 * surfaces: it may open only on an explicitly opened non-production
 * deployment, never in production by environment variable alone.
 */
export function publicRegistrationOpen(env: FlagEnv = process.env): boolean {
  if (isProductionDeployment(env)) return false;
  return (env.PUBLIC_REGISTRATION ?? '').trim().toLowerCase() === 'open';
}

/** Whether a branch-review surface may answer in this deployment. */
export function surfaceOpen(surface: SurfaceName, env: FlagEnv = process.env): boolean {
  if (isProductionDeployment(env)) return false;
  return (env[ENV_OF[surface]] ?? '').trim().toLowerCase() === 'open';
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

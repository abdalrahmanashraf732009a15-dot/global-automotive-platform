import { ForbiddenException } from '@nestjs/common';

/**
 * Branch-review surface flags (reviewer decision, 2026-12-31) — the API half
 * of `apps/web/src/lib/surface-flags.ts`, with the same semantics so the two
 * sides cannot disagree:
 *
 *   - closed by default (no variable, or any value other than `open`);
 *   - open only where the deployment explicitly sets its variable to `open`
 *     (a branch preview / local review), and
 *   - hard-closed on a production deployment (`VERCEL_ENV=production` or
 *     `GAP_PHASE=public`) whatever the variable says, until the review,
 *     merge and publish decision opens it deliberately.
 *
 * The web UI hiding a surface is never the only lock: every endpoint behind
 * one of these flags refuses here too, so production cannot be reached by
 * calling the API directly.
 */
export type SurfaceName = 'account' | 'garage' | 'communityViewer';

const ENV_OF: Record<SurfaceName, string> = {
  account: 'VISION_ACCOUNT',
  garage: 'VISION_GARAGE',
  communityViewer: 'VISION_COMMUNITY_VIEWER',
};

export type FlagEnv = Record<string, string | undefined>;

/** True on a deployment that serves the public production site. */
export function isProductionDeployment(env: FlagEnv): boolean {
  return (
    (env.VERCEL_ENV ?? '').trim().toLowerCase() === 'production' ||
    (env.GAP_PHASE ?? '').trim().toLowerCase() === 'public'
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

/** Refuse with a named code when the surface is closed in this deployment. */
export function requireSurfaceOpen(surface: SurfaceName, env: FlagEnv = process.env): void {
  if (!surfaceOpen(surface, env)) {
    throw new ForbiddenException({
      code: 'FEATURE_CLOSED',
      message: `The ${surface} surface is not open on this deployment`,
    });
  }
}

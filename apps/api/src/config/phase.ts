/**
 * Phase boundary gate (owner decision, 2026-12-04).
 *
 * The product has two phases. During the build phase it is a private internal demo:
 * closed to the owner and the team, zero spend on hosting or commercial licences, and
 * the 3D models are temporary test models that must stay labelled PLACEHOLDER. Later it
 * becomes a public commercial platform, but only on the owner's decision, once licensed
 * assets replace the placeholders and a real domain is attached.
 *
 * This module is the mechanism that enforces the boundary. It refuses to let the process
 * run in public mode, and refuses a production origin, until an explicit flag asserts the
 * licensed assets are in place. It fails loudly and names everything that is missing.
 *
 * The same rules are mirrored in apps/web/scripts/check-phase.mjs for the web build and
 * start, because the web app and the API can be deployed independently.
 */

export const PHASES = ['private', 'preview', 'public'] as const;
export type Phase = (typeof PHASES)[number];

export interface PhaseInput {
  phase?: string | undefined;
  licensedAssetsConfirmed?: string | undefined;
  webOrigins: string[];
  nodeEnv?: string | undefined;
  /** Vercel sets VERCEL_ENV to `production`, `preview` or `development`. */
  vercelEnv?: string | undefined;
  /** This deployment's own host, without a scheme (Vercel's VERCEL_URL). */
  vercelUrl?: string | undefined;
  /** The branch alias host, without a scheme (Vercel's VERCEL_BRANCH_URL). */
  vercelBranchUrl?: string | undefined;
  /** Whether public registration is switched on (PUBLIC_REGISTRATION=open). */
  publicRegistrationOpen?: boolean | undefined;
}

/** Everything that must be true before a public, commercial deploy is allowed. */
export const PUBLIC_MODE_REQUIREMENTS = [
  'GAP_LICENSED_ASSETS_CONFIRMED=true — an explicit assertion that licensed 3D assets, images and interior assets have replaced every placeholder',
  'no published 3D model may still be a generic test model (standard 1 publish gates are the enforcement, this flag is the human sign-off)',
  'every web origin must be https and must not be localhost (a real domain, attached on purpose)',
  'zero-spend build phase ended: hosting, domain and any commercial licence is an owner decision',
] as const;

/** What `GAP_PHASE=preview` requires, in the order a deployment meets them. */
export const PREVIEW_MODE_REQUIREMENTS = [
  'VERCEL_ENV=preview — this mode exists for a Vercel preview deployment and refuses every other environment',
  "WEB_ORIGIN must be this deployment's own https origin (https://$VERCEL_URL or https://$VERCEL_BRANCH_URL), and nothing else",
  'public registration stays closed (PUBLIC_REGISTRATION is not "open")',
  'its own database and session secret (PREVIEW_DATABASE_URL, PREVIEW_JWT_ACCESS_SECRET)',
] as const;

/**
 * The production variable names a preview environment must not carry.
 *
 * A preview reads PREVIEW_DATABASE_URL and PREVIEW_JWT_ACCESS_SECRET. If the production
 * names are present at all, the preview could fall back to them, and "separate database and
 * separate session secret" would be a promise instead of a fact. So the process refuses to
 * boot with them set, which is checked here and applied in loadConfig.
 */
export const PREVIEW_FORBIDDEN_VARIABLES = ['DATABASE_URL', 'JWT_ACCESS_SECRET'] as const;

/** Which of those names a preview environment still carries. Empty means it is clean. */
export function previewLeakedVariables(env: Record<string, string | undefined>): readonly string[] {
  return PREVIEW_FORBIDDEN_VARIABLES.filter((name) => (env[name] ?? '').trim().length > 0);
}

/**
 * The origins a preview deployment may claim, from Vercel's own variables.
 *
 * Two are accepted: the deployment URL, which is unique per deployment, and the branch
 * alias, which is stable for the branch. Both are this deployment's own host, which is what
 * "matches the project's preview domain exactly" means here: no wildcard, no list, no
 * production domain.
 */
function previewOrigins(vercelUrl?: string, vercelBranchUrl?: string): string[] {
  const out: string[] = [];
  for (const raw of [vercelUrl, vercelBranchUrl]) {
    const value = (raw ?? '').trim().replace(/\/+$/, '');
    if (!value) continue;
    const origin = value.startsWith('http') ? value : `https://${value}`;
    if (!out.includes(origin)) out.push(origin);
  }
  return out;
}

/** A comparable origin: https, no trailing slash, no path. Null when it is not one. */
function normaliseOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (url.pathname !== '/' && url.pathname !== '') return null;
    return url.origin;
  } catch {
    return null;
  }
}

function isLocal(host: string): boolean {
  return (
    host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.localhost')
  );
}

function hostOf(origin: string): string | null {
  try {
    const host = new URL(origin).hostname;
    // An IPv6 literal keeps its brackets in URL.hostname, so "http://[::1]:3000" would
    // otherwise read as a production origin and be refused in the private phase.
    return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  } catch {
    return null;
  }
}

/**
 * Throws when the configured phase is not allowed to run as configured.
 * Returns the resolved phase when it is.
 */
export function assertPhaseAllowed(input: PhaseInput): Phase {
  /* Deployment declarations are case-insensitive everywhere or nowhere:
     surface flags already lowercase VERCEL_ENV/GAP_PHASE, so a gate that
     compared literally let `VERCEL_ENV=Preview` open review surfaces on
     production variables while skipping preview isolation. Normalize once. */
  const rawPhase = (input.phase ?? '').trim().toLowerCase();
  const vercelEnv = (input.vercelEnv ?? '').trim().toLowerCase();
  const phase = (rawPhase === '' ? 'private' : rawPhase) as Phase;
  if (!PHASES.includes(phase)) {
    throw new Error(
      `phase gate: GAP_PHASE must be one of ${PHASES.slice(0, -1).join(', ')} or ${PHASES[PHASES.length - 1]} (got "${input.phase}"). ` +
        'Refusing to start rather than guess which phase this is.',
    );
  }

  if (vercelEnv === 'production' && phase !== 'public') {
    throw new Error(
      `phase gate: VERCEL_ENV=production requires GAP_PHASE=public (got GAP_PHASE=${phase}). ` +
        'A production deployment is the public site; private/preview labelling must not ' +
        'serve it without the licensed-assets flag.',
    );
  }

  if (vercelEnv === 'preview' && phase !== 'preview') {
    throw new Error(
      `phase gate: VERCEL_ENV=preview requires GAP_PHASE=preview (got GAP_PHASE=${phase}). ` +
        'A preview deployment must use its isolated preview database and session secret, never production variables. ' +
        'On Vercel set GAP_PHASE=preview scoped to the Preview environment only (not All Environments), ' +
        "with WEB_ORIGIN set to this deployment's own preview origin; production keeps its own phase.",
    );
  }
  const origins = input.webOrigins.filter((o) => o && o.trim().length > 0);
  const nonLocal = origins.filter((o) => {
    const host = hostOf(o);
    return host === null || !isLocal(host);
  });

  if (phase === 'preview') {
    if (vercelEnv !== 'preview') {
      throw new Error(
        'phase gate: GAP_PHASE=preview is refused here. This mode exists for a Vercel preview ' +
          `deployment and requires VERCEL_ENV=preview (got ${vercelEnv === '' ? 'nothing' : `"${vercelEnv}"`}). ` +
          'A production deployment states GAP_PHASE=public with the licensed-assets flag, or GAP_PHASE=private ' +
          'for the internal demo.',
      );
    }
    const accepted = previewOrigins(input.vercelUrl, input.vercelBranchUrl);
    if (accepted.length === 0) {
      throw new Error(
        'phase gate: GAP_PHASE=preview needs VERCEL_URL or VERCEL_BRANCH_URL so WEB_ORIGIN can be ' +
          'checked against this deployment. Refusing to accept an origin it cannot verify.',
      );
    }
    if (origins.length !== 1) {
      throw new Error(
        `phase gate: GAP_PHASE=preview requires exactly one WEB_ORIGIN (got ${origins.length}). ` +
          'A preview serves one origin; a list is a deploy mistake.',
      );
    }
    const given = normaliseOrigin(origins[0] as string);
    if (given === null || !accepted.includes(given)) {
      throw new Error(
        "phase gate: WEB_ORIGIN must be this deployment's own https preview origin. " +
          `Accepted: ${accepted.join(' or ')} (got "${origins[0]}").`,
      );
    }
    if (input.publicRegistrationOpen) {
      throw new Error(
        'phase gate: GAP_PHASE=preview refuses public registration. ' +
          'PUBLIC_REGISTRATION=open would let a preview create real accounts; set it closed there.',
      );
    }
    return phase;
  }

  if (phase === 'public') {
    if (vercelEnv === 'preview') {
      throw new Error(
        'phase gate: GAP_PHASE=public is refused on a Vercel preview deployment (VERCEL_ENV=preview). ' +
          'A preview is not the public site; use GAP_PHASE=preview there.',
      );
    }
    const missing: string[] = [];
    if ((input.licensedAssetsConfirmed ?? '').toLowerCase() !== 'true') {
      missing.push(...PUBLIC_MODE_REQUIREMENTS.slice(0, 3));
    }
    if (nonLocal.length === 0) {
      missing.push('a real https domain in WEB_ORIGIN (public mode cannot serve only localhost)');
    } else {
      const notHttps = nonLocal.filter((o) => !o.startsWith('https://'));
      if (notHttps.length > 0) {
        missing.push(`https for every public origin (these are not https: ${notHttps.join(', ')})`);
      }
    }
    const unparseable = origins.filter((o) => hostOf(o) === null);
    if (unparseable.length > 0) {
      missing.push(
        `an absolute URL for every WEB_ORIGIN (these could not be parsed: ${unparseable.join(', ')})`,
      );
    }
    if (missing.length > 0) {
      throw new Error(
        'phase gate: public/commercial mode refused. GAP_PHASE=public requires:\n  - ' +
          missing.join('\n  - ') +
          '\nRun with GAP_PHASE=private for the internal demo, or satisfy the list above.',
      );
    }
    return phase;
  }

  // Private phase: a public-looking origin is a deploy mistake, not a preference.
  if (nonLocal.length > 0) {
    throw new Error(
      'phase gate: GAP_PHASE=private refuses a production origin. ' +
        `These origins are not localhost: ${nonLocal.join(', ')}. ` +
        'Either serve the private demo on localhost, set GAP_PHASE=preview on a Vercel preview ' +
        'deployment, or set GAP_PHASE=public together with ' +
        `GAP_LICENSED_ASSETS_CONFIRMED=true once licensed assets are in place (missing: ${PUBLIC_MODE_REQUIREMENTS[0]}).`,
    );
  }

  if ((input.nodeEnv ?? '').trim().toLowerCase() === 'production' && rawPhase === '') {
    throw new Error(
      'phase gate: NODE_ENV=production with no GAP_PHASE set. Refusing to guess whether this is a ' +
        'public deploy; set GAP_PHASE=private (internal demo) or GAP_PHASE=public with the licensed-assets flag.',
    );
  }

  return phase;
}

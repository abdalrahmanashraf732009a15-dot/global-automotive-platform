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

export const PHASES = ['private', 'public'] as const;
export type Phase = (typeof PHASES)[number];

export interface PhaseInput {
  phase?: string | undefined;
  licensedAssetsConfirmed?: string | undefined;
  webOrigins: string[];
  nodeEnv?: string | undefined;
}

/** Everything that must be true before a public, commercial deploy is allowed. */
export const PUBLIC_MODE_REQUIREMENTS = [
  'GAP_LICENSED_ASSETS_CONFIRMED=true — an explicit assertion that licensed 3D assets, images and interior assets have replaced every placeholder',
  'no published 3D model may still be a generic test model (standard 1 publish gates are the enforcement, this flag is the human sign-off)',
  'every web origin must be https and must not be localhost (a real domain, attached on purpose)',
  'zero-spend build phase ended: hosting, domain and any commercial licence is an owner decision',
] as const;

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
  const rawPhase = (input.phase ?? '').trim();
  const phase = (rawPhase === '' ? 'private' : rawPhase) as Phase;
  if (!PHASES.includes(phase)) {
    throw new Error(
      `phase gate: GAP_PHASE must be one of ${PHASES.join(' or ')} (got "${input.phase}"). ` +
        'Refusing to start rather than guess which phase this is.',
    );
  }

  const origins = input.webOrigins.filter((o) => o && o.trim().length > 0);
  const nonLocal = origins.filter((o) => {
    const host = hostOf(o);
    return host === null || !isLocal(host);
  });

  if (phase === 'public') {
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
        'Either serve the private demo on localhost, or set GAP_PHASE=public together with ' +
        `GAP_LICENSED_ASSETS_CONFIRMED=true once licensed assets are in place (missing: ${PUBLIC_MODE_REQUIREMENTS[0]}).`,
    );
  }

  if (input.nodeEnv === 'production' && rawPhase === '') {
    throw new Error(
      'phase gate: NODE_ENV=production with no GAP_PHASE set. Refusing to guess whether this is a ' +
        'public deploy; set GAP_PHASE=private (internal demo) or GAP_PHASE=public with the licensed-assets flag.',
    );
  }

  return phase;
}

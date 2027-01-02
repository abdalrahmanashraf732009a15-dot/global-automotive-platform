/**
 * Phase boundary gate for the web app (mirror of apps/api/src/config/phase.ts).
 *
 * The web app and the API deploy independently, so both refuse public mode until the
 * licensed-assets flag is set, and both refuse a production origin while the phase is
 * private. This assertion is shared by the build/start script, next.config.ts on a
 * Vercel deployment, and production server startup (instrumentation), so a direct
 * `next build`/`next start` cannot bypass it by forgetting the package script.
 */
import { normaliseOrigin, previewDeploymentOrigins } from './preview-mode.mjs';

export function assertPhaseGate(env = process.env) {
  const PHASES = ['private', 'preview', 'public'];

  const PUBLIC_MODE_REQUIREMENTS = [
    'GAP_LICENSED_ASSETS_CONFIRMED=true — an explicit assertion that licensed 3D assets, images and interior assets have replaced every placeholder',
    'no published 3D model may still be a generic test model (standard 1 publish gates are the enforcement, this flag is the human sign-off)',
    'every web origin must be https and must not be localhost (a real domain, attached on purpose)',
  ];

  const isLocal = (host) =>
    host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.localhost');
  const hostOf = (origin) => {
    try {
      const host = new URL(origin).hostname;
      // An IPv6 literal keeps its brackets in URL.hostname (mirrors phase.ts).
      return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
    } catch {
      return null;
    }
  };

  /* Case-insensitive like surface flags: `VERCEL_ENV=Preview` must meet
     the same preview isolation, not slip past it into production rules. */
  const rawPhase = (env.GAP_PHASE ?? '').trim().toLowerCase();
  const vercelEnv = (env.VERCEL_ENV ?? '').trim().toLowerCase();
  const phase = rawPhase === '' ? 'private' : rawPhase;
  const confirmed = (env.GAP_LICENSED_ASSETS_CONFIRMED ?? '').toLowerCase();
  // The API splits WEB_ORIGIN on commas (apps/api/src/config/env.ts), so the web mirror has
  // to split it the same way: one comma-separated list means the same thing on both sides.
  const origins = [env.WEB_ORIGIN, env.NEXT_PUBLIC_SITE_URL]
    .filter(Boolean)
    .flatMap((v) => v.split(','))
    .map((o) => o.trim())
    .filter((o) => o.length > 0);

  // Same rule as assertPhaseAllowed: production must state its phase, never inherit one.
  if ((env.NODE_ENV ?? '').trim().toLowerCase() === 'production' && rawPhase === '') {
    throw new Error(
      'phase gate: NODE_ENV=production with no GAP_PHASE set. Refusing to guess whether this is a ' +
        'public deploy; set GAP_PHASE=private (internal demo) or GAP_PHASE=public with the licensed-assets flag.',
    );
  }

  if (!PHASES.includes(phase)) {
    throw new Error(
      `phase gate: GAP_PHASE must be one of ${PHASES.slice(0, -1).join(', ')} or ${PHASES[PHASES.length - 1]} (got "${phase}")`,
    );
  }

  // Mirror of the API rule (apps/api/src/config/phase.ts): a Vercel preview deployment
  // must declare GAP_PHASE=preview. Accepting private/public there would skip the preview
  // restrictions (single verified origin, no public registration, noindex) while the
  // deployment is still reachable on its preview host.
  // Mirror of the API rule: a Vercel production deployment is the public site, so it
  // must state GAP_PHASE=public (with the licensed-assets flag checked below). Running
  // it as private would serve the placeholder-asset site publicly by env labelling.
  if (vercelEnv === 'production' && phase !== 'public') {
    throw new Error(
      `phase gate: VERCEL_ENV=production requires GAP_PHASE=public (got "${phase}"). ` +
        'A production deployment must not run under private or preview rules.',
    );
  }

  if (vercelEnv === 'preview' && phase !== 'preview') {
    throw new Error(
      `phase gate: VERCEL_ENV=preview requires GAP_PHASE=preview (got "${phase}"). ` +
        'A preview deployment must not run under private or public rules; set GAP_PHASE=preview there. ' +
        'On Vercel scope that value to the Preview environment only (not All Environments) and set ' +
        "WEB_ORIGIN to this deployment's own https preview origin (the VERCEL_URL or VERCEL_BRANCH_URL host); " +
        'production keeps its own phase and stays fail-closed.',
    );
  }

  const nonLocal = origins.filter((o) => {
    const host = hostOf(o);
    return host === null || !isLocal(host);
  });

  if (phase === 'preview') {
    const fail = (message) => {
      throw new Error(message);
    };
    if (vercelEnv !== 'preview') {
      fail(
        'phase gate: GAP_PHASE=preview is refused here. This mode exists for a Vercel preview ' +
          `deployment and requires VERCEL_ENV=preview (got ${vercelEnv === '' ? 'nothing' : `"${vercelEnv}"`}).`,
      );
    }
    const accepted = previewDeploymentOrigins(env.VERCEL_URL, env.VERCEL_BRANCH_URL);
    if (accepted.length === 0) {
      fail(
        'phase gate: GAP_PHASE=preview needs VERCEL_URL or VERCEL_BRANCH_URL so WEB_ORIGIN can be ' +
          'checked against this deployment. Refusing to accept an origin it cannot verify.',
      );
    }
    if (origins.length !== 1) {
      fail(
        `phase gate: GAP_PHASE=preview requires exactly one WEB_ORIGIN (got ${origins.length}). ` +
          'A preview serves one origin; a list is a deploy mistake.',
      );
    }
    const given = normaliseOrigin(origins[0]);
    if (given === null || !accepted.includes(given)) {
      fail(
        "phase gate: WEB_ORIGIN must be this deployment's own https preview origin. " +
          `Accepted: ${accepted.join(' or ')} (got "${origins[0]}").`,
      );
    }
    if ((env.PUBLIC_REGISTRATION ?? '').trim().toLowerCase() === 'open') {
      fail(
        'phase gate: GAP_PHASE=preview refuses public registration. ' +
          'PUBLIC_REGISTRATION=open would let a preview create real accounts; set it closed there.',
      );
    }
    return `phase gate: ok (GAP_PHASE=preview, origin ${given}, noindex on)`;
  } else if (phase === 'public') {
    if (vercelEnv === 'preview') {
      throw new Error(
        'phase gate: GAP_PHASE=public is refused on a Vercel preview deployment (VERCEL_ENV=preview). ' +
          'A preview is not the public site; use GAP_PHASE=preview there.',
      );
    }
    const missing = [];
    if (confirmed !== 'true') missing.push(...PUBLIC_MODE_REQUIREMENTS);
    if (nonLocal.length === 0) {
      missing.push('a real https domain in WEB_ORIGIN (public mode cannot serve only localhost)');
    } else {
      const notHttps = nonLocal.filter((o) => !o.startsWith('https://'));
      if (notHttps.length > 0)
        missing.push(`https for every public origin (not https: ${notHttps.join(', ')})`);
    }
    const unparseable = origins.filter((o) => hostOf(o) === null);
    if (unparseable.length > 0)
      missing.push(
        `an absolute URL for every WEB_ORIGIN (not parseable: ${unparseable.join(', ')})`,
      );
    if (missing.length > 0) {
      throw new Error(
        'phase gate: public/commercial mode refused. GAP_PHASE=public requires:\n  - ' +
          missing.join('\n  - '),
      );
    }
  } else if (nonLocal.length > 0) {
    throw new Error(
      'phase gate: GAP_PHASE=private refuses a production origin. Not localhost: ' +
        nonLocal.join(', ') +
        '. Serve the private demo on localhost, or set GAP_PHASE=public with GAP_LICENSED_ASSETS_CONFIRMED=true once licensed assets are in place.',
    );
  }

  return `phase gate: ok (GAP_PHASE=${phase}${nonLocal.length ? `, origins ${nonLocal.join(', ')}` : ', localhost only'})`;
}

#!/usr/bin/env node
/**
 * Phase boundary gate for the web app (mirror of apps/api/src/config/phase.ts).
 *
 * The web app and the API deploy independently, so both refuse public mode until the
 * licensed-assets flag is set, and both refuse a production origin while the phase is
 * private. Runs before `next build` and before `next start`, so a public deploy cannot
 * happen by forgetting a flag.
 */
import { normaliseOrigin, previewDeploymentOrigins } from './preview-mode.mjs';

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

const rawPhase = (process.env.GAP_PHASE ?? '').trim();
const phase = rawPhase === '' ? 'private' : rawPhase;
const confirmed = (process.env.GAP_LICENSED_ASSETS_CONFIRMED ?? '').toLowerCase();
// The API splits WEB_ORIGIN on commas (apps/api/src/config/env.ts), so the web mirror has
// to split it the same way: one comma-separated list means the same thing on both sides.
const origins = [process.env.WEB_ORIGIN, process.env.NEXT_PUBLIC_SITE_URL]
  .filter(Boolean)
  .flatMap((v) => v.split(','))
  .map((o) => o.trim())
  .filter((o) => o.length > 0);

// Same rule as assertPhaseAllowed: production must state its phase, never inherit one.
if (process.env.NODE_ENV === 'production' && rawPhase === '') {
  console.error(
    'phase gate: NODE_ENV=production with no GAP_PHASE set. Refusing to guess whether this is a ' +
      'public deploy; set GAP_PHASE=private (internal demo) or GAP_PHASE=public with the licensed-assets flag.',
  );
  process.exit(1);
}

if (!PHASES.includes(phase)) {
  console.error(
    `phase gate: GAP_PHASE must be one of ${PHASES.slice(0, -1).join(', ')} or ${PHASES[PHASES.length - 1]} (got "${phase}")`,
  );
  process.exit(1);
}

// Mirror of the API rule (apps/api/src/config/phase.ts): a Vercel preview deployment
// must declare GAP_PHASE=preview. Accepting private/public there would skip the preview
// restrictions (single verified origin, no public registration, noindex) while the
// deployment is still reachable on its preview host.
// Mirror of the API rule: a Vercel production deployment is the public site, so it
// must state GAP_PHASE=public (with the licensed-assets flag checked below). Running
// it as private would serve the placeholder-asset site publicly by env labelling.
if ((process.env.VERCEL_ENV ?? '').trim() === 'production' && phase !== 'public') {
  console.error(
    `phase gate: VERCEL_ENV=production requires GAP_PHASE=public (got "${phase}"). ` +
      'A production deployment must not run under private or preview rules.',
  );
  process.exit(1);
}

if ((process.env.VERCEL_ENV ?? '').trim() === 'preview' && phase !== 'preview') {
  console.error(
    `phase gate: VERCEL_ENV=preview requires GAP_PHASE=preview (got "${phase}"). ` +
      'A preview deployment must not run under private or public rules; set GAP_PHASE=preview there.',
  );
  process.exit(1);
}

const nonLocal = origins.filter((o) => {
  const host = hostOf(o);
  return host === null || !isLocal(host);
});

if (phase === 'preview') {
  const fail = (message) => {
    console.error(message);
    process.exit(1);
  };
  const vercelEnv = (process.env.VERCEL_ENV ?? '').trim();
  if (vercelEnv !== 'preview') {
    fail(
      'phase gate: GAP_PHASE=preview is refused here. This mode exists for a Vercel preview ' +
        `deployment and requires VERCEL_ENV=preview (got ${vercelEnv === '' ? 'nothing' : `"${vercelEnv}"`}).`,
    );
  }
  const accepted = previewDeploymentOrigins(process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL);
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
  if ((process.env.PUBLIC_REGISTRATION ?? '').trim().toLowerCase() === 'open') {
    fail(
      'phase gate: GAP_PHASE=preview refuses public registration. ' +
        'PUBLIC_REGISTRATION=open would let a preview create real accounts; set it closed there.',
    );
  }
  console.log(`phase gate: ok (GAP_PHASE=preview, origin ${given}, noindex on)`);
  process.exit(0);
} else if (phase === 'public') {
  if ((process.env.VERCEL_ENV ?? '').trim() === 'preview') {
    console.error(
      'phase gate: GAP_PHASE=public is refused on a Vercel preview deployment (VERCEL_ENV=preview). ' +
        'A preview is not the public site; use GAP_PHASE=preview there.',
    );
    process.exit(1);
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
    missing.push(`an absolute URL for every WEB_ORIGIN (not parseable: ${unparseable.join(', ')})`);
  if (missing.length > 0) {
    console.error(
      'phase gate: public/commercial mode refused. GAP_PHASE=public requires:\n  - ' +
        missing.join('\n  - '),
    );
    process.exit(1);
  }
} else if (nonLocal.length > 0) {
  console.error(
    'phase gate: GAP_PHASE=private refuses a production origin. Not localhost: ' +
      nonLocal.join(', ') +
      '. Serve the private demo on localhost, or set GAP_PHASE=public with GAP_LICENSED_ASSETS_CONFIRMED=true once licensed assets are in place.',
  );
  process.exit(1);
}

console.log(
  `phase gate: ok (GAP_PHASE=${phase}${nonLocal.length ? `, origins ${nonLocal.join(', ')}` : ', localhost only'})`,
);

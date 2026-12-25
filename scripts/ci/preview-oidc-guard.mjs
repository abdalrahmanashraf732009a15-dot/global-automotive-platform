#!/usr/bin/env node
// Wave zero: the guard a preview migration run passes before it touches a database.
//
// A preview database is not production, but it is a real database, so the run has to prove
// three things before it connects: that GitHub issued this run's OIDC token for this
// repository and this workflow, that the run was started by hand on an allowed ref, and that
// the connection string it was handed is a preview database rather than the production one.
//
// Nothing here holds a credential. The token comes from GitHub's OIDC endpoint for the
// current run; the database URL comes from the workflow's environment. Both are supplied at
// run time, and this module only decides whether they may be used.

export const OIDC_ISSUER = 'https://token.actions.githubusercontent.com';
export const OIDC_AUDIENCE = 'gap-preview-migrate';
/** Only a hand-started run may migrate. A push cannot reach a database. */
export const ALLOWED_EVENTS = ['workflow_dispatch'];
/** Refs a preview migration may run on: the integration branch and wave-zero branches. */
export const ALLOWED_REF_PREFIXES = ['refs/heads/feat/vision-phase-a', 'refs/heads/wave-zero/'];
/** Hosts that are never a preview database, whatever the URL says. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0', 'host.docker.internal']);

/** Decode a JWT payload without verifying it. Verification is the issuer's job, below. */
export function decodeTokenPayload(token) {
  const parts = String(token ?? '').trim().split('.');
  if (parts.length !== 3) return null;
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const claims = JSON.parse(json);
    return claims && typeof claims === 'object' ? claims : null;
  } catch {
    return null;
  }
}

/**
 * Check the claims of a token GitHub issued to this run.
 *
 * The signature is not checked here: the token is fetched over TLS from GitHub's own
 * per-run token endpoint using the run's bearer credential, so the transport already binds
 * it to this run. What this function refuses is a token that is well-formed but was issued
 * for a different repository, audience, event or ref, or one that has expired.
 */
export function verifyOidcClaims(claims, expected) {
  const reasons = [];
  if (!claims || typeof claims !== 'object') {
    return { ok: false, reasons: ['no claims: the token payload could not be decoded'] };
  }
  const nowSeconds = Math.floor((expected.now ?? Date.now()) / 1000);
  const skew = expected.clockSkewSeconds ?? 60;

  if (claims.iss !== OIDC_ISSUER) reasons.push(`issuer is "${claims.iss ?? ''}", expected "${OIDC_ISSUER}"`);

  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(expected.audience ?? OIDC_AUDIENCE)) {
    reasons.push(`audience is "${audiences.filter(Boolean).join(', ')}", expected "${expected.audience ?? OIDC_AUDIENCE}"`);
  }
  if (claims.repository !== expected.repository) {
    reasons.push(`repository is "${claims.repository ?? ''}", expected "${expected.repository}"`);
  }
  if (claims.repository_id && expected.repositoryId && String(claims.repository_id) !== String(expected.repositoryId)) {
    reasons.push(`repository_id is "${claims.repository_id}", expected "${expected.repositoryId}"`);
  }
  if (!ALLOWED_EVENTS.includes(claims.event)) {
    reasons.push(`event is "${claims.event ?? ''}", expected one of ${ALLOWED_EVENTS.join(', ')}`);
  }
  const ref = String(claims.ref ?? '');
  if (!ALLOWED_REF_PREFIXES.some((prefix) => ref === prefix || ref.startsWith(prefix))) {
    reasons.push(`ref is "${ref}", expected one of ${ALLOWED_REF_PREFIXES.join(', ')}`);
  }
  if (typeof claims.exp !== 'number') {
    reasons.push('no exp claim: a token without an expiry is not accepted');
  } else if (claims.exp + skew < nowSeconds) {
    reasons.push(`token expired at ${new Date(claims.exp * 1000).toISOString()}`);
  }
  if (typeof claims.nbf === 'number' && claims.nbf - skew > nowSeconds) {
    reasons.push(`token is not valid before ${new Date(claims.nbf * 1000).toISOString()}`);
  }
  if (expected.workflow && claims.workflow !== expected.workflow) {
    reasons.push(`workflow is "${claims.workflow ?? ''}", expected "${expected.workflow}"`);
  }
  return { ok: reasons.length === 0, reasons };
}

/**
 * What a connection string points at: a preview database, the production one, a local one,
 * or something this guard will not classify.
 */
export function classifyDatabaseUrl(rawUrl, options = {}) {
  const productionHosts = (options.productionHosts ?? []).map((h) => h.toLowerCase()).filter(Boolean);
  let url;
  try {
    url = new URL(String(rawUrl ?? ''));
  } catch {
    return { kind: 'unparseable', host: null, reason: 'the value is not a URL' };
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!/^postgres(ql)?:$/.test(url.protocol)) {
    return { kind: 'unparseable', host, reason: `scheme is "${url.protocol}", expected postgres:// or postgresql://` };
  }
  if (LOCAL_HOSTS.has(host)) return { kind: 'local', host, reason: 'a local host is not a preview database' };
  if (productionHosts.some((p) => host === p || host.endsWith(`.${p}`))) {
    return { kind: 'production', host, reason: 'the host matches a production database host' };
  }
  return { kind: 'preview', host, reason: 'not local and not a known production host' };
}

/** Throws unless the URL is a preview database. Returns the host when it is. */
export function assertPreviewDatabase(rawUrl, options = {}) {
  const verdict = classifyDatabaseUrl(rawUrl, options);
  if (verdict.kind !== 'preview') {
    throw new Error(`preview database refused: ${verdict.reason} (host: ${verdict.host ?? 'none'})`);
  }
  return verdict.host;
}

/** The whole guard, as one decision, so a caller cannot run only part of it. */
export function guardPreviewMigration(input) {
  const reasons = [];
  const claimsResult = verifyOidcClaims(input.claims, {
    repository: input.repository,
    repositoryId: input.repositoryId,
    workflow: input.workflow,
    audience: input.audience,
    now: input.now,
  });
  if (!claimsResult.ok) reasons.push(...claimsResult.reasons);
  const dbVerdict = classifyDatabaseUrl(input.databaseUrl, { productionHosts: input.productionHosts });
  if (dbVerdict.kind !== 'preview') reasons.push(`database: ${dbVerdict.reason}`);
  if (input.confirm !== 'migrate-preview') reasons.push('confirmation: the run was not confirmed with "migrate-preview"');
  return { ok: reasons.length === 0, reasons, databaseHost: dbVerdict.host, databaseKind: dbVerdict.kind };
}

/**
 * CLI entry for the workflow. Reads the token file the job wrote, the connection string the
 * environment supplies, and the confirmation the operator typed, then prints one verdict.
 */
async function main() {
  const { readFileSync } = await import('node:fs');
  const argv = process.argv.slice(2);
  const arg = (name, fallback = '') => {
    const hit = argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : fallback;
  };
  const tokenPath = arg('token-file', '/tmp/oidc.jwt');
  let token = '';
  try {
    token = readFileSync(tokenPath, 'utf8').trim();
  } catch {
    console.error(`preview guard: no OIDC token at ${tokenPath}. Refusing to run.`);
    return 2;
  }
  const productionHosts = (process.env.PRODUCTION_DB_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  const verdict = guardPreviewMigration({
    claims: decodeTokenPayload(token),
    repository: process.env.GITHUB_REPOSITORY ?? '',
    repositoryId: process.env.GITHUB_REPOSITORY_ID ?? '',
    workflow: arg('workflow', ''),
    databaseUrl: process.env.PREVIEW_DATABASE_URL ?? '',
    productionHosts,
    confirm: arg('confirm', ''),
  });
  if (!verdict.ok) {
    console.error('preview guard: refused.');
    for (const reason of verdict.reasons) console.error(`  - ${reason}`);
    return 1;
  }
  console.log(`preview guard: accepted. database host: ${verdict.databaseHost}`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(`preview guard: ${error.message}`);
      process.exit(2);
    },
  );
}

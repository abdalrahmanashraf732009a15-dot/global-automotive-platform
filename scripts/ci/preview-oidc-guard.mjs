#!/usr/bin/env node
// The gate a preview migration run passes before it connects to a database.
//
// Three things are decided together, because passing any one of them alone proves nothing:
// the OIDC token is a real token from GitHub for this repository (signature checked against
// GitHub's published keys, then the claims), the run was started by hand on an allowed ref,
// and the connection string points at a host:port/database identity on the preview allowlist. A missing
// allowlist is a refusal, never a pass.
import { createPublicKey, verify as cryptoVerify } from 'node:crypto';

export const OIDC_ISSUER = 'https://token.actions.githubusercontent.com';
export const OIDC_AUDIENCE = 'gap-preview-migrate';
export const OIDC_JWKS_URL = 'https://token.actions.githubusercontent.com/.well-known/jwks';
/** Only a hand-started run may migrate. */
export const ALLOWED_EVENTS = ['workflow_dispatch'];
/** Refs a preview migration may run on. */
export const ALLOWED_REF_PREFIXES = [
  'refs/heads/feat/vision-phase-a',
  'refs/heads/feat/vision-approved-design-parts',
  'refs/heads/wave-zero/',
];
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0', 'host.docker.internal']);

function b64urlToBuffer(value) {
  return Buffer.from(String(value), 'base64url');
}

/** Split a JWT into its parts. Null when it is not a three-part token. */
export function decodeJwt(token) {
  const parts = String(token ?? '')
    .trim()
    .split('.');
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) return null;
  let header;
  let payload;
  try {
    header = JSON.parse(b64urlToBuffer(parts[0]).toString('utf8'));
    payload = JSON.parse(b64urlToBuffer(parts[1]).toString('utf8'));
  } catch {
    return null;
  }
  if (!header || typeof header !== 'object' || !payload || typeof payload !== 'object') return null;
  return {
    header,
    payload,
    signingInput: `${parts[0]}.${parts[1]}`,
    signature: b64urlToBuffer(parts[2]),
  };
}

/**
 * Check the token's signature against a JWKS, as an OIDC verifier does: RS256 only, the key
 * named by `kid`, and the signature over the exact signing input.
 */
export function verifySignature(jwt, jwks) {
  if (!jwt) return { ok: false, reasons: ['no token: it is not a three-part JWT'] };
  if (jwt.header.alg !== 'RS256') {
    return { ok: false, reasons: [`token alg is "${jwt.header.alg}", expected "RS256"`] };
  }
  const keys = Array.isArray(jwks?.keys) ? jwks.keys : [];
  if (keys.length === 0)
    return { ok: false, reasons: ['no JWKS keys: cannot verify the signature'] };
  const key = keys.find((k) => k.kid && k.kid === jwt.header.kid);
  if (!key) return { ok: false, reasons: ['no JWKS key matches the token kid'] };
  let publicKey;
  try {
    publicKey = createPublicKey({ key, format: 'jwk' });
  } catch {
    return { ok: false, reasons: ['the JWKS key could not be read as a public key'] };
  }
  let valid = false;
  try {
    valid = cryptoVerify('RSA-SHA256', Buffer.from(jwt.signingInput), publicKey, jwt.signature);
  } catch {
    valid = false;
  }
  return valid
    ? { ok: true, reasons: [] }
    : { ok: false, reasons: ['the token signature does not verify'] };
}

/**
 * Check the claims of a verified token. Claim names follow GitHub's OIDC documentation:
 * `iss`, `aud`, `sub`, `repository`, `repository_id`, `event_name`, `ref`, `sha`,
 * `environment`, `workflow`, `exp`, `nbf`, `iat`.
 */
export function verifyOidcClaims(claims, expected) {
  const reasons = [];
  if (!claims || typeof claims !== 'object') return { ok: false, reasons: ['no claims'] };
  const nowSeconds = Math.floor((expected.now ?? Date.now()) / 1000);
  const skew = expected.clockSkewSeconds ?? 60;
  const audience = expected.audience ?? OIDC_AUDIENCE;

  if (claims.iss !== OIDC_ISSUER) reasons.push(`iss is not ${OIDC_ISSUER}`);
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(audience)) reasons.push(`aud does not include ${audience}`);
  if (claims.repository !== expected.repository) reasons.push('repository does not match');
  if (!expected.repositoryId)
    reasons.push('no expected repository_id: refusing an unpinned repository');
  else if (String(claims.repository_id ?? '') !== String(expected.repositoryId)) {
    reasons.push('repository_id does not match');
  }
  if (expected.sub) {
    if (claims.sub !== expected.sub)
      reasons.push('sub does not match the expected workflow identity');
  } else if (!String(claims.sub ?? '').startsWith('repo:')) {
    reasons.push('sub is not a repository identity');
  }
  if (expected.environment && claims.environment !== expected.environment) {
    reasons.push('environment does not match');
  }
  if (!ALLOWED_EVENTS.includes(claims.event_name)) {
    reasons.push(`event_name is not one of ${ALLOWED_EVENTS.join(', ')}`);
  }
  const ref = String(claims.ref ?? '');
  if (
    !ALLOWED_REF_PREFIXES.some(
      (prefix) => ref === prefix || (prefix.endsWith('/') && ref.startsWith(prefix)),
    )
  ) {
    reasons.push('ref is not on the allowed list');
  }
  if (expected.sha && claims.sha !== expected.sha)
    reasons.push('sha does not match the expected commit');
  if (typeof claims.exp !== 'number') reasons.push('no exp claim');
  else if (claims.exp + skew < nowSeconds) reasons.push('token expired');
  if (typeof claims.nbf === 'number' && claims.nbf - skew > nowSeconds)
    reasons.push('token not valid yet');
  if (expected.workflow && claims.workflow !== expected.workflow)
    reasons.push('workflow does not match');
  return { ok: reasons.length === 0, reasons };
}

/** Signature first, then claims: a claim check on an unsigned token proves nothing. */
export function verifyOidcToken(token, jwks, expected) {
  const jwt = decodeJwt(token);
  const signature = verifySignature(jwt, jwks);
  if (!signature.ok) return { ok: false, reasons: signature.reasons };
  const claims = verifyOidcClaims(jwt.payload, expected);
  return { ok: claims.ok, reasons: claims.reasons, payload: jwt.payload };
}

/**
 * Whether a connection string points at the preview database.
 *
 * The allowlist is the identity, in `host:port/database` form: host alone
 * is not enough, because preview and production can share a host with a
 * different port or database. A bare-host entry is refused as malformed
 * rather than widened. Local hosts are refused before the list is
 * consulted. The refusal never repeats the identity back.
 */
export function classifyDatabaseUrl(rawUrl, options = {}) {
  /* Host is case-insensitive; the database name is not (quoted PostgreSQL
     identifiers keep case), so only the host part is lowercased. */
  const allowed = (options.allowedHosts ?? [])
    .map((h) => {
      const entry = String(h).trim();
      const slash = entry.indexOf('/');
      return slash === -1
        ? entry.toLowerCase()
        : entry.slice(0, slash).toLowerCase() + entry.slice(slash);
    })
    .filter(Boolean);
  if (allowed.length === 0) {
    return { ok: false, reason: 'no preview host allowlist is configured, so no host is accepted' };
  }
  let url;
  try {
    url = new URL(String(rawUrl ?? ''));
  } catch {
    return { ok: false, reason: 'the connection string is not a URL' };
  }
  if (!/^postgres(ql)?:$/.test(url.protocol)) {
    return { ok: false, reason: 'the connection string is not a postgres URL' };
  }
  const overrideKeys = new Set([
    'host',
    'hostaddr',
    'port',
    'dbname',
    'user',
    'password',
    'passfile',
    'service',
    'servicefile',
    'options',
    'channel_binding',
    'load_balance_mode',
  ]);
  for (const key of url.searchParams.keys()) {
    if (overrideKeys.has(key.toLowerCase())) {
      return { ok: false, reason: 'connection parameters must not override the preview host' };
    }
  }
  if (url.hash) return { ok: false, reason: 'the connection string must not carry a fragment' };
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (LOCAL_HOSTS.has(host))
    return { ok: false, reason: 'a local host is never the preview database' };
  const port = url.port || '5432';
  let database = '';
  try {
    database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  } catch {
    return { ok: false, reason: 'the connection string database name is not readable' };
  }
  if (!database || database.includes('/'))
    return { ok: false, reason: 'the connection string must name exactly one database' };
  const identity = `${host}:${port}/${database}`;
  if (!allowed.includes(identity))
    return { ok: false, reason: 'the database identity is not on the preview allowlist' };
  return { ok: true, reason: 'the database identity is on the preview allowlist' };
}

/** The whole gate, as one decision. */
export function guardPreviewMigration(input) {
  const reasons = [];
  const tokenResult = verifyOidcToken(input.token, input.jwks, input.expected ?? {});
  if (!tokenResult.ok) reasons.push(...tokenResult.reasons);
  const dbResult = classifyDatabaseUrl(input.databaseUrl, { allowedHosts: input.allowedHosts });
  if (!dbResult.ok) reasons.push(`database: ${dbResult.reason}`);
  if (input.confirm !== 'migrate-preview')
    reasons.push('the run was not confirmed with "migrate-preview"');
  return { ok: reasons.length === 0, reasons };
}

async function main() {
  const { readFileSync } = await import('node:fs');
  const argv = process.argv.slice(2);
  const arg = (name, fallback = '') => {
    const hit = argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : fallback;
  };
  const readJson = (path, label) => {
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      console.error(`preview guard: cannot read the ${label} at ${path}. Refusing to run.`);
      return null;
    }
  };
  const tokenPath = arg('token-file', '/tmp/oidc.jwt');
  let token = '';
  try {
    token = readFileSync(tokenPath, 'utf8').trim();
  } catch {
    console.error('preview guard: no OIDC token for this run. Refusing to run.');
    return 2;
  }
  const jwks = readJson(arg('jwks-file', '/tmp/oidc-jwks.json'), 'JWKS');
  if (!jwks) return 2;
  const result = guardPreviewMigration({
    token,
    jwks,
    expected: {
      repository: process.env.GITHUB_REPOSITORY ?? '',
      repositoryId: process.env.GITHUB_REPOSITORY_ID ?? '',
      environment: arg('environment', 'preview'),
      sha: arg('sha', ''),
      workflow: arg('workflow', ''),
    },
    databaseUrl: process.env.PREVIEW_DATABASE_URL ?? '',
    allowedHosts: (process.env.PREVIEW_DB_ALLOWED_HOSTS ?? '')
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean),
    confirm: arg('confirm', ''),
  });
  if (!result.ok) {
    console.error('preview guard: refused.');
    for (const reason of result.reasons) console.error(`  - ${reason}`);
    return 1;
  }
  console.log('preview guard: accepted.');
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

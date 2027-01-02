import { config as loadDotenv } from 'dotenv';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { previewLeakedVariables, type Phase } from './phase';
import { isProductionDeployment, publicRegistrationOpen } from './surface-flags';

/**
 * Where this build's migration files live, found by walking up from this
 * module instead of counting `..` segments. The count differed by build
 * layout: the production build emits `dist/config/env.js` (four levels below
 * the repository root) while the CI build emits `dist-ci/src/config/env.js`
 * (five), so a fixed `../../../../packages/db/migrations` resolved to the
 * nonexistent `apps/packages/db/migrations` under the CI entrypoint. The
 * health check then reported the shipped migration set unreadable and
 * `/health` answered 503 MIGRATIONS_MISMATCH forever, however healthy the
 * database was — every CI job that waits on `/health` timed out. Walking up
 * to the first ancestor that actually holds `packages/db/migrations` with
 * migration files in it is correct for `src`, `dist` and `dist-ci` alike.
 * When no ancestor holds it (a deployment shipping only the built API), the
 * historical fixed path is returned and readiness fails closed exactly as
 * before unless MIGRATIONS_DIR/MIGRATIONS_EXPECTED is set.
 */
export function resolveMigrationsDir(fromDir: string = __dirname): string {
  let dir = resolve(fromDir);
  for (let depth = 0; depth < 10; depth += 1) {
    const candidate = join(dir, 'packages', 'db', 'migrations');
    try {
      if (existsSync(candidate) && readdirSync(candidate).some((f) => /^\d{4}_.+\.sql$/.test(f)))
        return candidate;
    } catch {
      /* unreadable ancestor: keep walking, the fallback below fails closed */
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return resolve(fromDir, '../../../../packages/db/migrations');
}

loadDotenv({ path: resolve(__dirname, '../../../../.env') });

/** Max upload size in bytes. PROPOSED default 10 MB (not owner-approved).
 *  Exported so the multipart parser can reject an oversized part before it is
 *  buffered, using the same default the service-level check uses. */
export const MEDIA_MAX_BYTES_DEFAULT = 10_485_760;

/**
 * Web Push credentials (WP28).
 *
 * They come from the environment and never from this file: a VAPID private key
 * committed to the repository would let anyone who can read the repository send a
 * push to every subscription this platform holds, signed as the platform. The key
 * pair is generated once by the owner with apps/api/scripts/generate-vapid-keys.mjs
 * and set as VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT.
 */
export interface VapidConfig {
  /** base64url of the 65-byte uncompressed P-256 point. Public: the browser needs it to subscribe. */
  publicKey: string;
  /** base64url of the 32-byte P-256 private scalar. Never leaves the process. */
  privateKey: string;
  /** `mailto:` address or `https:` URL a push service can use to contact the sender. */
  subject: string;
}

export interface AppConfig {
  port: number;
  /**
   * The phase this process was configured for, as GAP_PHASE states it. The gate in
   * assertPhaseAllowed is what refuses a phase; this field is what the process reports.
   */
  phase: Phase;
  /** True for a production runtime/deployment, whatever phase label it carries. */
  productionRuntime: boolean;
  /**
   * Whether public registration is switched on (META-011 preview mode). Closed unless
   * PUBLIC_REGISTRATION=open on a non-production deployment; production is
   * hard-closed and a preview deployment refuses to boot with it open.
   */
  publicRegistrationOpen: boolean;
  databaseUrl: string;
  /**
   * Postgres pool ceiling. Sourced from DATABASE_POOL_MAX, default 10.
   * The local PGlite verification database (scripts/dev-db.mjs) serves one
   * connection at a time and drops the rest, so a local e2e run against it
   * sets this to 1; a real Postgres keeps the default.
   */
  databasePoolMax: number;
  webOrigins: string[];
  jwtAccessSecret: string;
  cookieSecure: boolean;
  accessTtlSeconds: number;
  refreshTtlDays: number;
  rateLimitPerMinute: number;
  /**
   * Edge flood ceiling per client IP, enforced by the security middleware in
   * src/security/rate-limit.middleware.ts. Sourced from SECURITY_RATE_LIMIT_PER_MINUTE,
   * default 100. Per client, never global; the per-route throttler limits below still apply.
   */
  securityRateLimitPerMinute: number;
  /**
   * Edge ceiling for server-to-server calls - a request with neither Origin nor any
   * Sec-Fetch-* header, which is how the web tier calls the API. It comes from one
   * address for the whole site, so it must not share the per-visitor budget.
   * Sourced from SECURITY_SERVER_RATE_LIMIT_PER_MINUTE, default 1000.
   */
  securityServerRateLimitPerMinute: number;
  /** Auth-route limit per minute (stricter than reads). Sourced from AUTH_RATE_LIMIT_PER_MINUTE, default 10. */
  authRateLimitPerMinute: number;
  /**
   * The quota the throttler guard enforces on the eight classified read routes, and the
   * limit it enforces on login. Sourced from QUOTA_* with the defaults below. A CI run may
   * raise these through its own entrypoint (apps/api/ci/main.ci.ts); the production
   * entrypoint reads them from the environment and from nothing else.
   *
   */
  quota: QuotaProfile;
  /**
   * The service identities that may claim the service quota, as id -> secret. The client
   * never names itself: it sends a token, and the identity is whichever configured secret
   * produced it. Empty by default, so an unconfigured deployment grants no service quota.
   */
  quotaServiceTokens: Record<string, string>;
  /** Local media storage root (LocalDiskDriver): temporary, not durable production storage. */
  mediaDir: string;
  /** Max upload size in bytes. PROPOSED default 10 MB (not owner-approved). */
  mediaMaxBytes: number;
  /** Redis connection string for the shared rate limit store. Null = in-memory store (local dev / tests). */
  redisUrl: string | null;
  /**
   * Explicit store-failure policy. Null = route-aware default:
   * open for public routes, closed for /auth/* (brute-force protection must not fail silently).
   */
  rateLimitOnStoreError: 'open' | 'closed' | null;
  /** Number of reverse proxies in front of the API (0 = none). Needed so rate limits see the real client IP. */
  trustProxyHops: number;
  buildSha: string;
  logLevel: string;
  /**
   * Web Push credentials, or null when push is not configured.
   *
   * Null is a supported state, not a misconfiguration: the API boots, the public
   * key route answers `enabled: false`, and the send path reports that it did
   * nothing. That is what lets CI, a fresh clone and this repository's own tests
   * run without a secret in them.
   */
  vapid: VapidConfig | null;
  /**
   * Sentry-protocol DSN for error tracking. Null = no network: errors are
   * written to the structured log in the same event shape. Any self-hosted
   * Sentry or GlitchTip is free; no paid service is involved either way.
   */
  sentryDsn: string | null;
  /**
   * How many migrations this build expects to be applied. Null = count the
   * files in packages/db/migrations, which is available in the repository and
   * in CI; a deployment that ships only the built API sets MIGRATIONS_EXPECTED.
   */
  expectedMigrations: number | null;
  /** Directory holding this build's migration files, counted when MIGRATIONS_EXPECTED is unset. */
  migrationsDir: string;
  /**
   * Bearer token a scraper must present to read `/metrics` (META-011 item 8).
   *
   * Null keeps the documented open scrape path only for local development.
   * Production/preview/public runtimes fail closed without it; setting it
   * requires the scraper to be configured with the same value.
   */
  metricsScrapeToken: string | null;
  /**
   * Whether `/api/docs` and `/api/docs-json` are served by a production build (META-011
   * item 8). Outside production they are always mounted; `public` is the opt-in that keeps
   * a deployed environment publishing its contract.
   */
  openApiDocs: 'off' | 'public';
  /**
   * Seconds an in-process cache may answer a cacheable public read from memory.
   * 0 turns the in-process layer off and leaves only the Cache-Control header.
   * Never larger than the route's own max-age; the smaller of the two wins.
   */
  cacheTtlSeconds: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const phase = ((env.GAP_PHASE ?? '').trim().toLowerCase() || 'private') as Phase;
  const preview = phase === 'preview';
  /* META-011: a preview deployment reads its own database and its own session secret, and
     refuses to boot when the production names are present at all. That is structural rather
     than a promise: the preview cannot fall back to the production values, because it is
     never given them. The gate in assertPhaseAllowed then checks the rest of the mode. */
  if (preview || (env.VERCEL_ENV ?? '').trim().toLowerCase() === 'preview') {
    const leaked = previewLeakedVariables(env);
    if (leaked.length > 0) {
      throw new Error(
        `preview mode: ${leaked.join(' and ')} must not be set in a preview environment. ` +
          'Set PREVIEW_DATABASE_URL and PREVIEW_JWT_ACCESS_SECRET instead, so a preview can never ' +
          'read the production database or sign a session with the production secret.',
      );
    }
  }
  const secret = (preview ? env.PREVIEW_JWT_ACCESS_SECRET : env.JWT_ACCESS_SECRET) ?? '';
  if (secret.length < 32 || secret.startsWith('change-me')) {
    throw new Error(
      `${preview ? 'PREVIEW_JWT_ACCESS_SECRET' : 'JWT_ACCESS_SECRET'} must be set to a random value of at least 32 characters`,
    );
  }
  /* The local fallback below is a development convenience. In production it is a silent
     misconfiguration: the API would start against a database that does not exist, and the
     first request would fail instead of the process refusing to boot. */
  const databaseUrl = (preview ? env.PREVIEW_DATABASE_URL : env.DATABASE_URL)?.trim();
  if ((env.NODE_ENV ?? '').trim().toLowerCase() === 'production' && !databaseUrl) {
    throw new Error(
      preview
        ? 'PREVIEW_DATABASE_URL must be set explicitly in a preview deployment'
        : 'DATABASE_URL must be set explicitly in production',
    );
  }
  return {
    port: intRange('API_PORT', env.API_PORT, 4000, 1, 65535),
    phase,
    productionRuntime:
      (env.NODE_ENV ?? '').trim().toLowerCase() === 'production' ||
      (env.VERCEL_ENV ?? '').trim().toLowerCase() === 'production',
    publicRegistrationOpen: publicRegistrationOpen(env),
    databaseUrl: databaseUrl || 'postgresql://gap:localdev_throwaway_7b3e91@localhost:5432/gap_dev',
    databasePoolMax: intRange('DATABASE_POOL_MAX', env.DATABASE_POOL_MAX, 10, 1, 100),
    webOrigins: (env.WEB_ORIGIN ?? 'http://localhost:3000')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    jwtAccessSecret: secret,
    /* COOKIE_SECURE=false is for local/CI http runs; on a real production
       deployment it must not strip Secure from session cookies. */
    /* Production is wider than Vercel: GAP_PHASE=public (or an undeclared
       production runtime) off Vercel is still production, so a copied
       COOKIE_SECURE=false cannot strip Secure there either. Declared
       preview/private review on http keeps the local override. */
    cookieSecure: env.COOKIE_SECURE !== 'false' || isProductionDeployment(env),
    accessTtlSeconds: 15 * 60,
    refreshTtlDays: 30,
    rateLimitPerMinute: intAtLeast('RATE_LIMIT_PER_MINUTE', env.RATE_LIMIT_PER_MINUTE, 60, 1),
    securityRateLimitPerMinute: intAtLeast(
      'SECURITY_RATE_LIMIT_PER_MINUTE',
      env.SECURITY_RATE_LIMIT_PER_MINUTE,
      100,
      1,
    ),
    securityServerRateLimitPerMinute: intAtLeast(
      'SECURITY_SERVER_RATE_LIMIT_PER_MINUTE',
      env.SECURITY_SERVER_RATE_LIMIT_PER_MINUTE,
      1000,
      1,
    ),
    authRateLimitPerMinute: intAtLeast(
      'AUTH_RATE_LIMIT_PER_MINUTE',
      env.AUTH_RATE_LIMIT_PER_MINUTE,
      10,
      1,
    ),
    quotaServiceTokens: quotaServiceTokens(env.QUOTA_SERVICE_TOKENS),
    quota: {
      perIpPerMinute: intAtLeast(
        'QUOTA_PER_IP_PER_MINUTE',
        env.QUOTA_PER_IP_PER_MINUTE,
        QUOTA_DEFAULTS.perIpPerMinute,
        1,
      ),
      perServicePerMinute: intAtLeast(
        'QUOTA_PER_SERVICE_PER_MINUTE',
        env.QUOTA_PER_SERVICE_PER_MINUTE,
        QUOTA_DEFAULTS.perServicePerMinute,
        1,
      ),
      loginPerMinute: intAtLeast(
        'QUOTA_LOGIN_PER_MINUTE',
        env.QUOTA_LOGIN_PER_MINUTE,
        QUOTA_DEFAULTS.loginPerMinute,
        1,
      ),
    },
    mediaDir: env.MEDIA_DIR ?? './.media',
    mediaMaxBytes: intAtLeast(
      'MEDIA_MAX_BYTES',
      env.MEDIA_MAX_BYTES,
      MEDIA_MAX_BYTES_DEFAULT,
      1024,
    ),
    redisUrl: env.REDIS_URL?.trim() ? env.REDIS_URL.trim() : null,
    rateLimitOnStoreError: storeErrorMode(env.RATE_LIMIT_ON_STORE_ERROR),
    trustProxyHops: intRange('TRUST_PROXY_HOPS', env.TRUST_PROXY_HOPS, 0, 0, 5),
    buildSha: env.BUILD_SHA ?? 'dev',
    logLevel: env.LOG_LEVEL ?? 'info',
    vapid: vapidFromEnv(env),
    sentryDsn: env.SENTRY_DSN?.trim() ? env.SENTRY_DSN.trim() : null,
    expectedMigrations: env.MIGRATIONS_EXPECTED?.trim()
      ? intAtLeast('MIGRATIONS_EXPECTED', env.MIGRATIONS_EXPECTED, 1, 1)
      : null,
    migrationsDir: env.MIGRATIONS_DIR?.trim() || resolveMigrationsDir(),
    metricsScrapeToken: scrapeToken(env.METRICS_SCRAPE_TOKEN),
    openApiDocs: openApiDocsMode(env.OPENAPI_DOCS),
    cacheTtlSeconds: intRange('API_CACHE_TTL_SECONDS', env.API_CACHE_TTL_SECONDS, 10, 0, 3600),
  };
}

function intRange(
  name: string,
  raw: string | undefined,
  dflt: number,
  min: number,
  max: number,
): number {
  if (raw === undefined || raw === '') return dflt;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max} (got "${raw}")`);
  }
  return n;
}

function intAtLeast(name: string, raw: string | undefined, dflt: number, min: number): number {
  if (raw === undefined || raw === '') return dflt;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min) {
    throw new Error(`${name} must be an integer >= ${min} (got "${raw}")`);
  }
  return n;
}

/**
 * Reads the three VAPID values, all or none.
 *
 * A partial set is refused at startup rather than half-working: a public key with
 * no private key produces a subscription every browser accepts and no send can
 * ever be signed for, which fails days later as "notifications do not arrive".
 * The shapes are decoded, not just matched: a truncated key passes any length
 * regex and fails every signature.
 */
function vapidFromEnv(env: NodeJS.ProcessEnv): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() ?? '';
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() ?? '';
  const subject = env.VAPID_SUBJECT?.trim() ?? '';
  if (!publicKey && !privateKey && !subject) return null;
  const missing = [
    !publicKey && 'VAPID_PUBLIC_KEY',
    !privateKey && 'VAPID_PRIVATE_KEY',
    !subject && 'VAPID_SUBJECT',
  ].filter(Boolean);
  if (missing.length)
    throw new Error(
      `VAPID keys are set partially: ${missing.join(', ')} missing. Set all three or none; ` +
        'generate a pair with apps/api/scripts/generate-vapid-keys.mjs.',
    );
  const publicBytes = Buffer.from(publicKey, 'base64url');
  if (publicBytes.length !== 65 || publicBytes[0] !== 0x04)
    throw new Error(
      'VAPID_PUBLIC_KEY must be the base64url of a 65-byte uncompressed P-256 point ' +
        `(0x04 || X || Y); got ${publicBytes.length} bytes.`,
    );
  if (Buffer.from(privateKey, 'base64url').length !== 32)
    throw new Error(
      `VAPID_PRIVATE_KEY must be the base64url of a 32-byte P-256 scalar; got ` +
        `${Buffer.from(privateKey, 'base64url').length} bytes.`,
    );
  // RFC 8292 section 2.1: a push service contacts the sender at this address.
  if (!/^(mailto:[^@\s]+@[^@\s]+|https:\/\/[^\s]+)$/.test(subject))
    throw new Error(`VAPID_SUBJECT must be a mailto: address or an https: URL (got "${subject}").`);
  return { publicKey, privateKey, subject };
}

/**
 * The metrics scrape token, or null for the documented open path.
 *
 * A short value is refused at boot: a one-character token is not a secret, and a deployment
 * that set one would believe the scrape was protected when it is not.
 */
function scrapeToken(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  if (value.length < 24) {
    throw new Error('METRICS_SCRAPE_TOKEN must be at least 24 characters, or unset');
  }
  return value;
}

function openApiDocsMode(raw: string | undefined): 'off' | 'public' {
  const value = raw?.trim().toLowerCase();
  if (!value) return 'off';
  if (value === 'off' || value === 'public') return value;
  throw new Error(`OPENAPI_DOCS must be "off" or "public" (got "${raw}")`);
}

function storeErrorMode(raw: string | undefined): 'open' | 'closed' | null {
  if (raw === undefined || raw === '') return null;
  if (raw !== 'open' && raw !== 'closed') {
    throw new Error(`RATE_LIMIT_ON_STORE_ERROR must be "open" or "closed" (got "${raw}")`);
  }
  return raw;
}

/**
 * Startup warnings about the proxy posture. With TRUST_PROXY_HOPS=0 in production the
 * API cannot see real client IPs, so IP rate limits key on the proxy address instead.
 */
export function proxyStartupWarnings(cfg: AppConfig, nodeEnv: string | undefined): string[] {
  if ((nodeEnv ?? '').trim().toLowerCase() === 'production' && cfg.trustProxyHops === 0) {
    return [
      'TRUST_PROXY_HOPS=0 while NODE_ENV=production: if a reverse proxy fronts this API, ' +
        'client IPs resolve to the proxy address and rate limits are shared by all proxied traffic. ' +
        'Set TRUST_PROXY_HOPS to the number of trusted proxies.',
    ];
  }
  return [];
}

/**
 * The quota profile, and the two pure functions that read it and apply it.
 *
 * They are pure on purpose: the CI entrypoint is the only caller of applyQuotaProfile, and
 * a test can prove what it does to an environment without booting an app, opening a
 * connection or reading a file.
 */
export interface QuotaProfile {
  perIpPerMinute: number;
  perServicePerMinute: number;
  loginPerMinute: number;
}

export const QUOTA_DEFAULTS: QuotaProfile = {
  perIpPerMinute: 300,
  perServicePerMinute: 1000,
  loginPerMinute: 10,
};

const QUOTA_KEYS = ['perIpPerMinute', 'perServicePerMinute', 'loginPerMinute'] as const;

/**
 * Read a quota profile out of parsed JSON. Anything other than an object holding exactly
 * these three positive integers is refused: a half-read profile would silently change a
 * limit, and a limit that changed by accident is worse than a run that refused to start.
 */
export function readQuotaProfile(raw: unknown): QuotaProfile {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('the quota profile is not an object');
  }
  const record = raw as Record<string, unknown>;
  const extra = Object.keys(record).filter((k) => !(QUOTA_KEYS as readonly string[]).includes(k));
  if (extra.length) throw new Error(`the quota profile has unknown keys: ${extra.join(',')}`);
  for (const key of QUOTA_KEYS) {
    const value = record[key];
    if (!Number.isInteger(value) || (value as number) < 1) {
      throw new Error(`the quota profile field ${key} is not a positive integer`);
    }
  }
  return {
    perIpPerMinute: record.perIpPerMinute as number,
    perServicePerMinute: record.perServicePerMinute as number,
    loginPerMinute: record.loginPerMinute as number,
  };
}

/** A copy of the environment with the profile written into it. The input is not mutated. */
export function applyQuotaProfile(
  env: NodeJS.ProcessEnv,
  profile: QuotaProfile,
): NodeJS.ProcessEnv {
  return {
    ...env,
    QUOTA_PER_IP_PER_MINUTE: String(profile.perIpPerMinute),
    QUOTA_PER_SERVICE_PER_MINUTE: String(profile.perServicePerMinute),
    QUOTA_LOGIN_PER_MINUTE: String(profile.loginPerMinute),
  };
}

/**
 * The service identities, parsed from a JSON object of id -> secret. A malformed map is
 * refused at boot: a deployment that meant to grant a service quota and mistyped it would
 * otherwise run with none and fail in a way nobody could trace back to the typo.
 */
function quotaServiceTokens(raw: string | undefined): Record<string, string> {
  if (raw === undefined || raw.trim() === '') return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('QUOTA_SERVICE_TOKENS is not JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('QUOTA_SERVICE_TOKENS must be an object of id -> secret');
  }
  const out: Record<string, string> = {};
  for (const [id, secret] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof secret !== 'string' || secret.length < 16) {
      throw new Error(`QUOTA_SERVICE_TOKENS entry ${id} is not a secret of at least 16 characters`);
    }
    out[id] = secret;
  }
  return out;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

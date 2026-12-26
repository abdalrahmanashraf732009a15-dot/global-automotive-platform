import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { previewLeakedVariables, type Phase } from './phase';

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

/** Password reset: link lifetime and the two hourly budgets (owner order, 2026-12-26). */
export interface PasswordResetConfig {
  /** Minutes a reset link stays valid. Default 30, the number the order states. */
  ttlMinutes: number;
  /** Base URL the link points at. Null = WEB_ORIGIN[0], so the link follows the deployment. */
  urlBase: string | null;
  /** Requests allowed per address per hour, counted on a digest of the address. */
  perEmailPerHour: number;
  /** Requests allowed per client IP per hour. */
  perIpPerHour: number;
}

/** Account mail: the transport seam and its settings, all from the environment. */
export interface EmailConfig {
  /** 'outbox' writes a file and opens no socket; 'http' posts to a provider. */
  transport: 'outbox' | 'http';
  from: string | null;
  providerUrl: string | null;
  providerApiKey: string | null;
  timeoutMs: number;
  /** Where the outbox transport writes. Outside the repository by default. */
  outboxDir: string;
}

export interface AppConfig {
  port: number;
  /**
   * The phase this process was configured for, as GAP_PHASE states it. The gate in
   * assertPhaseAllowed is what refuses a phase; this field is what the process reports.
   */
  phase: Phase;
  /**
   * Whether public registration is switched on (META-011 preview mode). Closed unless
   * PUBLIC_REGISTRATION=open, and a preview deployment refuses to boot with it open.
   */
  publicRegistrationOpen: boolean;
  databaseUrl: string;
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
  /** Local media storage root (LocalDiskDriver). S3-compatible driver is a later owner decision. */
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
   * Null is a supported state, not a misconfiguration: it keeps the documented open scrape
   * path in ops/monitoring/prometheus.yml working. Setting it turns the gate on for the API
   * and requires the scraper to be configured with the same value.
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
  passwordReset: PasswordResetConfig;
  email: EmailConfig;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const phase = ((env.GAP_PHASE ?? '').trim() || 'private') as Phase;
  const preview = phase === 'preview';
  /* META-011: a preview deployment reads its own database and its own session secret, and
     refuses to boot when the production names are present at all. That is structural rather
     than a promise: the preview cannot fall back to the production values, because it is
     never given them. The gate in assertPhaseAllowed then checks the rest of the mode. */
  if (preview) {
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
  if (env.NODE_ENV === 'production' && !databaseUrl) {
    throw new Error(
      preview
        ? 'PREVIEW_DATABASE_URL must be set explicitly in a preview deployment'
        : 'DATABASE_URL must be set explicitly in production',
    );
  }
  return {
    port: Number(env.API_PORT ?? 4000),
    phase,
    publicRegistrationOpen: (env.PUBLIC_REGISTRATION ?? '').trim().toLowerCase() === 'open',
    databaseUrl: databaseUrl || 'postgresql://gap:localdev_throwaway_7b3e91@localhost:5432/gap_dev',
    webOrigins: (env.WEB_ORIGIN ?? 'http://localhost:3000')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    jwtAccessSecret: secret,
    cookieSecure: env.COOKIE_SECURE !== 'false',
    accessTtlSeconds: 15 * 60,
    refreshTtlDays: 30,
    rateLimitPerMinute: Number(env.RATE_LIMIT_PER_MINUTE ?? 60),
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
    migrationsDir:
      env.MIGRATIONS_DIR?.trim() || resolve(__dirname, '../../../../packages/db/migrations'),
    metricsScrapeToken: scrapeToken(env.METRICS_SCRAPE_TOKEN),
    openApiDocs: openApiDocsMode(env.OPENAPI_DOCS),
    cacheTtlSeconds: intRange('API_CACHE_TTL_SECONDS', env.API_CACHE_TTL_SECONDS, 10, 0, 3600),
    passwordReset: {
      ttlMinutes: intRange('PASSWORD_RESET_TTL_MINUTES', env.PASSWORD_RESET_TTL_MINUTES, 30, 5, 120),
      urlBase: env.PASSWORD_RESET_URL_BASE?.trim() || null,
      perEmailPerHour: intAtLeast(
        'PASSWORD_RESET_PER_EMAIL_PER_HOUR',
        env.PASSWORD_RESET_PER_EMAIL_PER_HOUR,
        3,
        1,
      ),
      perIpPerHour: intAtLeast(
        'PASSWORD_RESET_PER_IP_PER_HOUR',
        env.PASSWORD_RESET_PER_IP_PER_HOUR,
        10,
        1,
      ),
    },
    email: {
      transport: emailTransport(env.EMAIL_TRANSPORT),
      from: env.EMAIL_FROM?.trim() || null,
      providerUrl: env.EMAIL_PROVIDER_URL?.trim() || null,
      providerApiKey: env.EMAIL_PROVIDER_API_KEY?.trim() || null,
      timeoutMs: intAtLeast('EMAIL_SEND_TIMEOUT_MS', env.EMAIL_SEND_TIMEOUT_MS, 10_000, 1000),
      outboxDir: env.EMAIL_OUTBOX_DIR?.trim() || resolve(process.cwd(), '.email-outbox'),
    },
  };
}

function emailTransport(raw: string | undefined): 'outbox' | 'http' {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === '' || v === 'outbox') return 'outbox';
  if (v === 'http') return 'http';
  throw new Error(`EMAIL_TRANSPORT must be "outbox" or "http" (got "${raw}")`);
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
  if (nodeEnv === 'production' && cfg.trustProxyHops === 0) {
    return [
      'TRUST_PROXY_HOPS=0 while NODE_ENV=production: if a reverse proxy fronts this API, ' +
        'client IPs resolve to the proxy address and rate limits are shared by all proxied traffic. ' +
        'Set TRUST_PROXY_HOPS to the number of trusted proxies.',
    ];
  }
  return [];
}

export const APP_CONFIG = Symbol('APP_CONFIG');

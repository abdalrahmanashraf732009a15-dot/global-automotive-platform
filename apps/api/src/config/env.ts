import { ACCESS_TTL_CEILING_SECONDS } from '../auth/session-security';
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';

loadDotenv({ path: resolve(__dirname, '../../../../.env') });

/** Max upload size in bytes. Default 10 MB (10485760), set by the owner on 2026-12-08 for phase 1; MEDIA_MAX_BYTES overrides it.
 *  Exported so the multipart parser can reject an oversized part before it is
 *  buffered, using the same default the service-level check uses. */
export const MEDIA_MAX_BYTES_DEFAULT = 10_485_760;

export interface AppConfig {
  port: number;
  databaseUrl: string;
  webOrigins: string[];
  jwtAccessSecret: string;
  cookieSecure: boolean;
  accessTtlSeconds: number;
  refreshTtlDays: number;
  rateLimitPerMinute: number;
  /** Auth-route limit per minute (stricter than reads). Sourced from AUTH_RATE_LIMIT_PER_MINUTE, default 10. */
  authRateLimitPerMinute: number;
  /** Local media storage root (LocalDiskDriver). S3-compatible driver is a later owner decision. */
  mediaDir: string;
  /** Max upload size in bytes. Default 10 MB (10485760), set by the owner on 2026-12-08 for phase 1; MEDIA_MAX_BYTES overrides it. */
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
   * Public registration switch (owner decision, 2026-12-08: signup stays closed until a real
   * email provider has sent a real message). This build has no signup flow, so turning the
   * switch on refuses the boot instead of pretending to open a door that is not built.
   */
  publicRegistrationEnabled: boolean;
  /** How account email leaves the process: a local outbox file (dev, tests) or a provider API. */
  emailTransport: EmailTransportKind;
  /** The From: line. Required by the http transport, e.g. "YOUR CAR <no-reply@example.com>". */
  emailFrom: string | null;
  /** The provider's send endpoint, e.g. https://api.resend.com/emails. */
  emailProviderUrl: string | null;
  emailProviderApiKey: string | null;
  /** Directory the outbox transport appends to. Development and tests only. */
  emailOutboxDir: string;
  emailSendTimeoutMs: number;
  /** How long a password reset link stays usable. */
  passwordResetTtlMinutes: number;
  /** Base the reset link is built on. Null = the first WEB_ORIGIN. */
  passwordResetUrlBase: string | null;
}

export type EmailTransportKind = 'outbox' | 'http';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const secret = env.JWT_ACCESS_SECRET ?? '';
  if (secret.length < 32 || secret.startsWith('change-me')) {
    throw new Error('JWT_ACCESS_SECRET must be set to a random value of at least 32 characters');
  }
  /* The local fallback below is a development convenience. In production it is a silent
     misconfiguration: the API would start against a database that does not exist, and the
     first request would fail instead of the process refusing to boot. */
  const databaseUrl = env.DATABASE_URL?.trim();
  if (env.NODE_ENV === 'production' && !databaseUrl) {
    throw new Error('DATABASE_URL must be set explicitly in production');
  }
  return {
    port: Number(env.API_PORT ?? 4000),
    databaseUrl: databaseUrl || 'postgresql://gap:localdev_throwaway_7b3e91@localhost:5432/gap_dev',
    webOrigins: (env.WEB_ORIGIN ?? 'http://localhost:3000')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    jwtAccessSecret: secret,
    cookieSecure: env.COOKIE_SECURE !== 'false',
    accessTtlSeconds: ACCESS_TTL_CEILING_SECONDS,
    refreshTtlDays: 30,
    rateLimitPerMinute: Number(env.RATE_LIMIT_PER_MINUTE ?? 60),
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
    publicRegistrationEnabled: env.PUBLIC_REGISTRATION_ENABLED === 'true',
    emailTransport: emailTransportKind(env.EMAIL_TRANSPORT),
    emailFrom: trimmedOrNull(env.EMAIL_FROM),
    emailProviderUrl: trimmedOrNull(env.EMAIL_PROVIDER_URL),
    emailProviderApiKey: trimmedOrNull(env.EMAIL_PROVIDER_API_KEY),
    emailOutboxDir: env.EMAIL_OUTBOX_DIR?.trim() || '.email-outbox',
    emailSendTimeoutMs: intRange(
      'EMAIL_SEND_TIMEOUT_MS',
      env.EMAIL_SEND_TIMEOUT_MS,
      5000,
      500,
      60_000,
    ),
    passwordResetTtlMinutes: intRange(
      'PASSWORD_RESET_TTL_MINUTES',
      env.PASSWORD_RESET_TTL_MINUTES,
      30,
      1,
      1440,
    ),
    passwordResetUrlBase: trimmedOrNull(env.PASSWORD_RESET_URL_BASE),
  };
}

function trimmedOrNull(raw: string | undefined): string | null {
  const v = raw?.trim();
  return v ? v : null;
}

function emailTransportKind(raw: string | undefined): EmailTransportKind {
  const v = raw?.trim();
  if (!v) return 'outbox';
  if (v !== 'outbox' && v !== 'http')
    throw new Error(`EMAIL_TRANSPORT must be "outbox" or "http" (got "${raw}")`);
  return v;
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

/**
 * What is missing before this process can send account email to real people.
 *
 * An outbox in production is the dangerous case: the API would answer every reset request
 * with "accepted" while the message sits in a file on the server, and nobody would know.
 * So the outbox is refused in production rather than warned about.
 */
export function accountEmailProblems(cfg: AppConfig, nodeEnv?: string): string[] {
  const problems: string[] = [];
  if (cfg.emailTransport === 'http') {
    if (!cfg.emailProviderUrl) problems.push('EMAIL_PROVIDER_URL is not set');
    if (!cfg.emailProviderApiKey) problems.push('EMAIL_PROVIDER_API_KEY is not set');
    if (!cfg.emailFrom) problems.push('EMAIL_FROM is not set');
  } else if (nodeEnv === 'production') {
    problems.push(
      'EMAIL_TRANSPORT=outbox cannot be used in production: nothing is delivered and the reset link only lands in a file on the server. Set EMAIL_TRANSPORT=http and the provider variables.',
    );
  }
  return problems;
}

/**
 * The account-email guardrail, called once at boot. Throws with every problem listed, so the
 * fix is one edit rather than one restart per missing variable.
 */
export function assertAccountEmailConfig(cfg: AppConfig, nodeEnv?: string): void {
  const problems = accountEmailProblems(cfg, nodeEnv);
  if (cfg.publicRegistrationEnabled)
    problems.push(
      'PUBLIC_REGISTRATION_ENABLED=true but this build has no public signup flow (signup, email verification and account activation are not built). Keep it false, or build the flow first: the owner decision is that registration opens only after a real email provider has sent a real message.',
    );
  if (problems.length)
    throw new Error(`Account email is not ready to send:\n- ${problems.join('\n- ')}`);
}

export const APP_CONFIG = Symbol('APP_CONFIG');

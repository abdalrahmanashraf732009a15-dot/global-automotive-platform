import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';

loadDotenv({ path: resolve(__dirname, '../../../../.env') });

/** Max upload size in bytes. PROPOSED default 10 MB (not owner-approved).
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
  /** Phase K analytics. ANALYTICS_ENABLED=false stops every write and keeps the report readable. */
  analyticsEnabled: boolean;
  /** Key for the daily session-hash salt. Derived, never stored, never logged. */
  analyticsSaltSecret: string;
  /** Timezone the reporting day is cut in, and the day the salt rotates on. */
  analyticsReportTimezone: string;
  /** Raw events older than this are deleted by purge_analytics_events(). */
  analyticsRetentionDays: number;
}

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
    accessTtlSeconds: 15 * 60,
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
    analyticsEnabled: (env.ANALYTICS_ENABLED ?? 'true').toLowerCase() !== 'false',
    analyticsSaltSecret: env.ANALYTICS_SALT_SECRET?.trim() || `${secret}:analytics-salt`,
    analyticsReportTimezone: timeZone(env.ANALYTICS_REPORT_TZ),
    analyticsRetentionDays: intRange(
      'ANALYTICS_RETENTION_DAYS',
      env.ANALYTICS_RETENTION_DAYS,
      90,
      1,
      3650,
    ),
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

/** An IANA timezone, checked at boot: a typo here would break every ingest request. */
function timeZone(raw: string | undefined): string {
  const value = raw?.trim() || 'Africa/Cairo';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value });
  } catch {
    throw new Error(`ANALYTICS_REPORT_TZ must be an IANA timezone (got "${value}")`);
  }
  return value;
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

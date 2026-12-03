import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';

loadDotenv({ path: resolve(__dirname, '../../../../.env') });

export interface AppConfig {
  port: number;
  databaseUrl: string;
  webOrigins: string[];
  jwtAccessSecret: string;
  cookieSecure: boolean;
  accessTtlSeconds: number;
  refreshTtlDays: number;
  rateLimitPerMinute: number;
  /** Number of reverse proxies in front of the API (0 = none). Needed so rate limits see the real client IP. */
  trustProxyHops: number;
  buildSha: string;
  logLevel: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const secret = env.JWT_ACCESS_SECRET ?? '';
  if (secret.length < 32 || secret.startsWith('change-me')) {
    throw new Error('JWT_ACCESS_SECRET must be set to a random value of at least 32 characters');
  }
  return {
    port: Number(env.API_PORT ?? env.PORT ?? 4000),
    databaseUrl: env.DATABASE_URL ?? 'postgresql://gap:gap_local_only@localhost:5432/gap_dev',
    webOrigins: (env.WEB_ORIGIN ?? 'http://localhost:3000')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    jwtAccessSecret: secret,
    cookieSecure: env.COOKIE_SECURE !== 'false',
    accessTtlSeconds: 15 * 60,
    refreshTtlDays: 30,
    rateLimitPerMinute: Number(env.RATE_LIMIT_PER_MINUTE ?? 60),
    trustProxyHops: Number(env.TRUST_PROXY_HOPS ?? 0),
    buildSha: env.BUILD_SHA ?? 'dev',
    logLevel: env.LOG_LEVEL ?? 'info',
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');

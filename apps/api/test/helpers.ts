import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { resolve } from 'node:path';
import { Writable } from 'node:stream';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AppConfig } from '../src/config/env';
import { ARGON } from '../src/auth/auth.service';
import * as webPush from 'web-push';
import { servedPath } from '../src/config/api-version';

export const TEST_SECRET = 'test-secret-test-secret-test-secret-0123456789';

/**
 * One VAPID key pair for the whole test run, generated in memory by web-push's own
 * generator (WP28). Generated rather than committed: a committed key pair would be
 * a real one, and this repository is public. No push is ever sent with it - the
 * push suite injects a transport that records instead of sending.
 */
export const TEST_VAPID = webPush.generateVAPIDKeys();

export function testConfig(over: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 0,
    phase: 'private',
    publicRegistrationOpen: false,
    databaseUrl: process.env.TEST_DATABASE_URL as string,
    webOrigins: ['http://localhost:3000'],
    jwtAccessSecret: TEST_SECRET,
    cookieSecure: true,
    accessTtlSeconds: 900,
    refreshTtlDays: 30,
    mediaDir: '/tmp/gap-test-media',
    mediaMaxBytes: 10_485_760,
    rateLimitPerMinute: 10_000,
    securityRateLimitPerMinute: 10_000,
    securityServerRateLimitPerMinute: 10_000,
    authRateLimitPerMinute: 10,
    redisUrl: null,
    rateLimitOnStoreError: null,
    trustProxyHops: 1,
    buildSha: 'test-sha',
    logLevel: 'info',
    sentryDsn: null,
    expectedMigrations: null,
    migrationsDir: resolve(__dirname, '../../../packages/db/migrations'),
    /* META-011 item 8: the test config keeps the documented open scrape path and leaves the
       docs policy at its default; the docs are still mounted because NODE_ENV is 'test'. */
    metricsScrapeToken: null,
    openApiDocs: 'off',
    /* Off in tests: a spec that uploads media and then reads the same car back
       must see its own write, not a body cached a moment earlier. The cache
       layer is covered by its own spec, which turns it on deliberately. */
    cacheTtlSeconds: 0,
    /* Password reset (owner order, 2026-12-26). The budgets are raised here so a suite
       that asks for several links for one address is not refused by the hourly counter;
       the spec that tests the counter sets its own numbers. */
    passwordReset: {
      ttlMinutes: 30,
      urlBase: 'http://localhost:3000',
      perEmailPerHour: 1000,
      perIpPerHour: 1000,
    },
    /* Account mail in tests: the outbox transport, pointed at a scratch directory, and
       no provider. The suite that exercises the flow injects a fake over the token. */
    email: {
      transport: 'outbox',
      from: null,
      providerUrl: null,
      providerApiKey: null,
      timeoutMs: 5000,
      outboxDir: '/tmp/gap-test-outbox',
    },
    /* Push is on by default here so the contract suite can exercise the routes that
       need a key pair; a spec that wants the unconfigured deployment passes
       `vapid: null` and gets the disabled behaviour. */
    vapid: {
      publicKey: TEST_VAPID.publicKey,
      privateKey: TEST_VAPID.privateKey,
      subject: 'mailto:push-tests@example.test',
    },
    ...over,
  };
}

/**
 * WP63: the version every client route is served under. `v1()` takes the path a test means
 * and returns the path the app serves, so a suite states `/vehicles` once and the version
 * lives in one place. The two operational routes are not versioned and pass through.
 */
export function v1(path: string): string {
  return servedPath(path);
}

export class LogCapture extends Writable {
  lines: string[] = [];
  _write(chunk: Buffer, _enc: string, cb: () => void): void {
    this.lines.push(chunk.toString());
    cb();
  }
  text(): string {
    return this.lines.join('');
  }
}

export async function createApp(
  over: Partial<AppConfig> = {},
  logs: LogCapture = new LogCapture(),
): Promise<INestApplication> {
  const cfg = testConfig(over);
  const mod = await Test.createTestingModule({ imports: [AppModule.register(cfg)] }).compile();
  const app = mod.createNestApplication();
  configureApp(app, cfg, logs);
  await app.init();
  return app;
}

export function pool(): Pool {
  return new Pool({ connectionString: process.env.TEST_DATABASE_URL });
}

export async function createUser(
  p: Pool,
  email: string,
  password: string,
  opts: { status?: string; role?: string } = {},
): Promise<string> {
  const hash = await argon2.hash(password, ARGON);
  const u = await p.query<{ id: string }>(
    `INSERT INTO users (email, password_hash, status) VALUES ($1,$2,$3) RETURNING id`,
    [email, hash, opts.status ?? 'active'],
  );
  const id = u.rows[0].id;
  if (opts.role)
    await p.query(
      `INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = $2`,
      [id, opts.role],
    );
  return id;
}

export function cookieValue(
  setCookie: string[] | string | undefined,
  name: string,
): string | undefined {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const hit = list.find((c) => c.startsWith(`${name}=`));
  return hit?.split(';')[0].slice(name.length + 1);
}

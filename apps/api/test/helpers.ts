import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { Writable } from 'node:stream';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AppConfig } from '../src/config/env';
import { ARGON } from '../src/auth/auth.service';

export const TEST_SECRET = 'test-secret-test-secret-test-secret-0123456789';

export function testConfig(over: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 0,
    databaseUrl: process.env.TEST_DATABASE_URL as string,
    webOrigins: ['http://localhost:3000'],
    jwtAccessSecret: TEST_SECRET,
    cookieSecure: true,
    accessTtlSeconds: 900,
    refreshTtlDays: 30,
    mediaDir: '/tmp/gap-test-media',
    mediaMaxBytes: 10_485_760,
    rateLimitPerMinute: 10_000,
    authRateLimitPerMinute: 10,
    redisUrl: null,
    rateLimitOnStoreError: null,
    trustProxyHops: 1,
    buildSha: 'test-sha',
    logLevel: 'info',
    publicRegistrationEnabled: false,
    emailTransport: 'outbox',
    emailFrom: null,
    emailProviderUrl: null,
    emailProviderApiKey: null,
    emailOutboxDir: '/tmp/gap-test-outbox',
    emailSendTimeoutMs: 5000,
    passwordResetTtlMinutes: 30,
    passwordResetUrlBase: null,
    ...over,
  };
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

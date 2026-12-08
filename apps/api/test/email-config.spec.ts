import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accountEmailProblems, assertAccountEmailConfig, loadConfig } from '../src/config/env';
import type { AppConfig } from '../src/config/env';
import { passwordResetText } from '../src/notifications/email/email.service';
import { createEmailTransport } from '../src/notifications/email/email.module';
import { HttpEmailTransport } from '../src/notifications/email/http.transport';
import { OutboxEmailTransport } from '../src/notifications/email/outbox.transport';

const base = (): AppConfig =>
  loadConfig({ JWT_ACCESS_SECRET: 'a'.repeat(40), DATABASE_URL: 'postgresql://u@h/db' });

describe('account email configuration', () => {
  it('accepts the outbox in development and refuses it in production', () => {
    const cfg = base();
    expect(cfg.emailTransport).toBe('outbox');
    expect(accountEmailProblems(cfg, 'development')).toEqual([]);
    const problems = accountEmailProblems(cfg, 'production');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('EMAIL_TRANSPORT=outbox');
  });

  it('names every missing provider variable instead of failing one restart at a time', () => {
    const cfg: AppConfig = { ...base(), emailTransport: 'http' };
    expect(accountEmailProblems(cfg, 'production')).toEqual([
      'EMAIL_PROVIDER_URL is not set',
      'EMAIL_PROVIDER_API_KEY is not set',
      'EMAIL_FROM is not set',
    ]);
    expect(() => assertAccountEmailConfig(cfg, 'production')).toThrow(
      /EMAIL_PROVIDER_URL is not set\n- EMAIL_PROVIDER_API_KEY is not set\n- EMAIL_FROM is not set/,
    );
  });

  it('a complete http configuration passes, in production too', () => {
    const cfg: AppConfig = {
      ...base(),
      emailTransport: 'http',
      emailProviderUrl: 'https://mail.example.test/send',
      emailProviderApiKey: 'key',
      emailFrom: 'no-reply@example.test',
    };
    expect(accountEmailProblems(cfg, 'production')).toEqual([]);
    expect(() => assertAccountEmailConfig(cfg, 'production')).not.toThrow();
  });

  it('refuses to boot with public registration switched on', () => {
    const cfg: AppConfig = {
      ...base(),
      emailTransport: 'http',
      emailProviderUrl: 'https://mail.example.test/send',
      emailProviderApiKey: 'key',
      emailFrom: 'no-reply@example.test',
      publicRegistrationEnabled: true,
    };
    expect(() => assertAccountEmailConfig(cfg, 'production')).toThrow(
      /PUBLIC_REGISTRATION_ENABLED=true/,
    );
  });

  it('builds the transport the configuration names', () => {
    expect(createEmailTransport(base()).kind).toBe('outbox');
    const httpCfg: AppConfig = {
      ...base(),
      emailTransport: 'http',
      emailProviderUrl: 'https://mail.example.test/send',
      emailProviderApiKey: 'key',
      emailFrom: 'no-reply@example.test',
    };
    expect(createEmailTransport(httpCfg)).toBeInstanceOf(HttpEmailTransport);
    expect(() => createEmailTransport({ ...base(), emailTransport: 'http' })).toThrow(
      /EMAIL_TRANSPORT=http needs EMAIL_PROVIDER_URL, EMAIL_PROVIDER_API_KEY, EMAIL_FROM/,
    );
  });

  it('refuses an unknown transport name at load time', () => {
    expect(() =>
      loadConfig({
        JWT_ACCESS_SECRET: 'a'.repeat(40),
        DATABASE_URL: 'postgresql://u@h/db',
        EMAIL_TRANSPORT: 'smtp',
      }),
    ).toThrow(/EMAIL_TRANSPORT/);
  });
});

describe('outbox transport', () => {
  it('appends one JSON line per message and touches no network', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gap-outbox-unit-'));
    const t = new OutboxEmailTransport(dir);
    expect(t.kind).toBe('outbox');
    await t.send({ to: 'a@example.test', subject: 'one', text: 'first' });
    await t.send({ to: 'b@example.test', subject: 'two', text: 'second' });
    const lines = readFileSync(join(dir, 'outbox.jsonl'), 'utf8').split('\n').filter(Boolean);
    expect(lines).toHaveLength(2);
    const first = JSON.parse(lines[0]) as {
      to: string;
      subject: string;
      text: string;
      sentAt: string;
    };
    expect(first).toMatchObject({ to: 'a@example.test', subject: 'one', text: 'first' });
    expect(Date.parse(first.sentAt)).not.toBeNaN();
  });
});

describe('http transport', () => {
  let server: Server;
  let url: string;
  let seen: Array<{ auth: string | undefined; body: Record<string, unknown> }>;
  let answer = 202;

  beforeAll(async () => {
    seen = [];
    server = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += String(c)));
      req.on('end', () => {
        seen.push({
          auth: req.headers.authorization,
          body: JSON.parse(raw) as Record<string, unknown>,
        });
        res.writeHead(answer).end(answer === 202 ? '{}' : '{"error":"nope"}');
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('no port');
    url = `http://127.0.0.1:${address.port}/emails`;
  });

  afterAll(async () => {
    await new Promise<void>((done) => server.close(() => done()));
  });

  it('posts from, to, subject and text with the bearer key', async () => {
    answer = 202;
    const t = new HttpEmailTransport({
      url,
      apiKey: 'secret-key',
      from: 'no-reply@example.test',
      timeoutMs: 2000,
    });
    expect(t.kind).toBe('http');
    await t.send({ to: 'c@example.test', subject: 'subj', text: 'body' });
    expect(seen).toHaveLength(1);
    expect(seen[0].auth).toBe('Bearer secret-key');
    expect(seen[0].body).toEqual({
      from: 'no-reply@example.test',
      to: ['c@example.test'],
      subject: 'subj',
      text: 'body',
    });
  });

  it('throws on a non-2xx answer so a failed send is never reported as sent', async () => {
    answer = 422;
    const t = new HttpEmailTransport({
      url,
      apiKey: 'secret-key',
      from: 'no-reply@example.test',
      timeoutMs: 2000,
    });
    await expect(t.send({ to: 'c@example.test', subject: 's', text: 'b' })).rejects.toThrow(
      /email provider answered 422/,
    );
    answer = 202;
  });

  it('gives up when the provider does not answer', async () => {
    const slow = createServer(() => {
      /* accept and never answer */
    });
    await new Promise<void>((done) => slow.listen(0, '127.0.0.1', done));
    const address = slow.address();
    if (address === null || typeof address === 'string') throw new Error('no port');
    const t = new HttpEmailTransport({
      url: `http://127.0.0.1:${address.port}/emails`,
      apiKey: 'k',
      from: 'f@example.test',
      timeoutMs: 150,
    });
    await expect(t.send({ to: 'c@example.test', subject: 's', text: 'b' })).rejects.toThrow();
    await new Promise<void>((done) => slow.close(() => done()));
  });
});

describe('the reset email text', () => {
  it('carries the link and the lifetime, in the account language', () => {
    const ar = passwordResetText({
      link: 'http://localhost:3000/ar/reset-password?token=abc',
      ttlMinutes: 30,
      locale: 'ar',
    });
    expect(ar).toContain('http://localhost:3000/ar/reset-password?token=abc');
    expect(ar).toContain('30');
    expect(ar).toContain('مرة واحدة');
    const en = passwordResetText({
      link: 'http://localhost:3000/en/reset-password?token=abc',
      ttlMinutes: 15,
      locale: 'en',
    });
    expect(en).toContain('reset the password');
    expect(en).toContain('15 minutes');
    expect(en).toContain('once');
  });
});

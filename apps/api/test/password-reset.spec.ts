import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { EMAIL_TRANSPORT, EmailTransport, OutgoingEmail } from '../src/notifications/email/email.types';
import { AppConfig } from '../src/config/env';
import { ARGON } from '../src/auth/auth.service';
import { createUser, pool, testConfig, v1 } from './helpers';

const PW = 'correct horse battery staple 42';
const NEW_PW = 'a different horse entirely 43';

/** Records what would have been sent. No socket is opened and no message leaves the process. */
class FakeTransport implements EmailTransport {
  readonly kind = 'outbox' as const;
  sent: OutgoingEmail[] = [];
  fail = false;
  async send(email: OutgoingEmail): Promise<void> {
    if (this.fail) throw new Error('provider is down');
    this.sent.push(email);
  }
  tokenOf(index = this.sent.length - 1): string {
    const m = /[?&]token=([A-Za-z0-9_-]+)/.exec(this.sent[index].text);
    if (!m) throw new Error('no token in the message');
    return decodeURIComponent(m[1]);
  }
}

async function appWith(fake: EmailTransport, over: Partial<AppConfig> = {}): Promise<INestApplication> {
  const cfg = testConfig(over);
  const mod = await Test.createTestingModule({ imports: [AppModule.register(cfg)] })
    .overrideProvider(EMAIL_TRANSPORT)
    .useValue(fake)
    .compile();
  const app = mod.createNestApplication();
  configureApp(app, cfg);
  await app.init();
  return app;
}

describe('password reset', () => {
  let app: INestApplication;
  let db: Pool;
  const fake = new FakeTransport();
  const http = () => request(app.getHttpServer());
  let ipCounter = 0;
  /** A fresh client IP per call: the auth throttle is 10/minute and unrelated calls must not trip it. */
  const ip = () => `10.77.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

  const ask = (email: string) =>
    http()
      .post(v1('/auth/password-reset/request'))
      .set('X-Forwarded-For', ip())
      .send({ email });

  const confirm = (token: string, password = NEW_PW) =>
    http()
      .post(v1('/auth/password-reset/confirm'))
      .set('X-Forwarded-For', ip())
      .send({ token, password });

  beforeAll(async () => {
    app = await appWith(fake);
    db = pool();
    await createUser(db, 'reset-a@example.test', PW);
    await createUser(db, 'reset-b@example.test', PW);
    await createUser(db, 'reset-suspended@example.test', PW, { status: 'suspended' });
  });
  afterAll(async () => {
    await db.end();
    await app.close();
  });

  it('answers 202 with the same body for an unknown address, and writes nothing', async () => {
    const before = await db.query('SELECT count(*)::int AS n FROM password_reset_tokens');
    const r = await ask('nobody-here@example.test');
    expect(r.status).toBe(202);
    expect(r.body).toEqual({ status: 'accepted' });
    const after = await db.query('SELECT count(*)::int AS n FROM password_reset_tokens');
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it('answers exactly the same for a suspended account', async () => {
    const r = await ask('reset-suspended@example.test');
    expect(r.status).toBe(202);
    expect(r.body).toEqual({ status: 'accepted' });
    const rows = await db.query(
      `SELECT count(*)::int AS n FROM password_reset_tokens t JOIN users u ON u.id=t.user_id
        WHERE u.email='reset-suspended@example.test'`,
    );
    expect(rows.rows[0].n).toBe(0);
  });

  it('stores only a 64-hex hash, with a 30-minute life, and hands the link to the transport', async () => {
    const r = await ask('reset-a@example.test');
    expect(r.status).toBe(202);
    const rows = await db.query<{ token_hash: string; minutes: number }>(
      `SELECT t.token_hash, EXTRACT(EPOCH FROM (t.expires_at - t.created_at))/60 AS minutes
         FROM password_reset_tokens t JOIN users u ON u.id=t.user_id
        WHERE u.email='reset-a@example.test' AND t.used_at IS NULL`,
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(Math.round(rows.rows[0].minutes)).toBe(30);
    const token = fake.tokenOf();
    expect(rows.rows[0].token_hash).not.toBe(token);
    expect(fake.sent[fake.sent.length - 1].to).toBe('reset-a@example.test');
  });

  it('a second request retires the first link: one open row, and the old token is refused', async () => {
    const firstToken = fake.tokenOf();
    expect((await ask('reset-a@example.test')).status).toBe(202);
    const open = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM password_reset_tokens t JOIN users u ON u.id=t.user_id
        WHERE u.email='reset-a@example.test' AND t.used_at IS NULL`,
    );
    expect(open.rows[0].n).toBe(1);
    const stale = await confirm(firstToken);
    expect(stale.status).toBe(400);
    expect(stale.body.code).toBe('RESET_TOKEN_INVALID');
  });

  it('a valid token changes the password, spends the link and ends every session and access token', async () => {
    const login = await http()
      .post(v1('/auth/login'))
      .set('X-Forwarded-For', ip())
      .send({ email: 'reset-a@example.test', password: PW });
    expect(login.status).toBe(201);
    const oldAccess = login.body.access as string;
    const before = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM auth_sessions s JOIN users u ON u.id=s.user_id
        WHERE u.email='reset-a@example.test' AND s.revoked_at IS NULL`,
    );
    expect(before.rows[0].n).toBeGreaterThan(0);

    await ask('reset-a@example.test');
    const token = fake.tokenOf();
    const r = await confirm(token);
    expect(r.status).toBe(204);

    const hash = await db.query<{ password_hash: string }>(
      `SELECT password_hash FROM users WHERE email='reset-a@example.test'`,
    );
    expect(await argon2.verify(hash.rows[0].password_hash, NEW_PW)).toBe(true);
    expect(await argon2.verify(hash.rows[0].password_hash, PW)).toBe(false);

    const open = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM password_reset_tokens t JOIN users u ON u.id=t.user_id
        WHERE u.email='reset-a@example.test' AND t.used_at IS NULL`,
    );
    expect(open.rows[0].n).toBe(0);
    const live = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM auth_sessions s JOIN users u ON u.id=s.user_id
        WHERE u.email='reset-a@example.test' AND s.revoked_at IS NULL`,
    );
    expect(live.rows[0].n).toBe(0);

    /* The access token minted before the reset is refused at once: this is the epoch. */
    const guarded = await http()
      .get(v1('/users/me'))
      .set('Authorization', `Bearer ${oldAccess}`)
      .set('X-Forwarded-For', ip());
    expect(guarded.status).toBe(401);

    const fresh = await http()
      .post(v1('/auth/login'))
      .set('X-Forwarded-For', ip())
      .send({ email: 'reset-a@example.test', password: NEW_PW });
    expect(fresh.status).toBe(201);
    const ok = await http()
      .get(v1('/users/me'))
      .set('Authorization', `Bearer ${fresh.body.access}`)
      .set('X-Forwarded-For', ip());
    expect(ok.status).toBe(200);

    const audit = await db.query<{ action: string; changes: unknown }>(
      `SELECT a.action, a.changes FROM audit_logs a JOIN users u ON u.id=a.actor_user_id
        WHERE u.email='reset-a@example.test' AND a.action LIKE 'auth.password_reset.%' ORDER BY a.created_at`,
    );
    expect(audit.rows.map((r) => r.action)).toEqual([
      'auth.password_reset.requested',
      'auth.password_reset.completed',
    ]);
    for (const row of audit.rows) {
      const text = JSON.stringify(row.changes ?? {});
      expect(text).not.toContain('@example.test');
      expect(text).not.toMatch(/[A-Za-z0-9_-]{40,}/);
    }
  });

  it('refuses the same token twice, and an unknown token, with the same 400', async () => {
    await ask('reset-b@example.test');
    const token = fake.tokenOf();
    expect((await confirm(token)).status).toBe(204);
    const again = await confirm(token);
    const unknown = await confirm('not-a-real-token-but-long-enough');
    expect(again.status).toBe(400);
    expect(unknown.status).toBe(400);
    expect(again.body).toEqual(unknown.body);
    expect(again.body.code).toBe('RESET_TOKEN_INVALID');
  });

  it('refuses an expired link with the same 400', async () => {
    await ask('reset-b@example.test');
    const token = fake.tokenOf();
    await db.query(
      `UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute'
        WHERE user_id = (SELECT id FROM users WHERE email='reset-b@example.test') AND used_at IS NULL`,
    );
    const r = await confirm(token);
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('RESET_TOKEN_INVALID');
  });

  it('refuses a weak password without spending the link', async () => {
    await ask('reset-b@example.test');
    const token = fake.tokenOf();
    const r = await confirm(token, 'short');
    expect(r.status).toBe(400);
    const open = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM password_reset_tokens t JOIN users u ON u.id=t.user_id
        WHERE u.email='reset-b@example.test' AND t.used_at IS NULL`,
    );
    expect(open.rows[0].n).toBe(1);
  });

  it('answers 202 even when the transport fails, and the stored link stays usable', async () => {
    fake.fail = true;
    const r = await ask('reset-b@example.test');
    fake.fail = false;
    expect(r.status).toBe(202);
    expect(r.body).toEqual({ status: 'accepted' });
    const open = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM password_reset_tokens t JOIN users u ON u.id=t.user_id
        WHERE u.email='reset-b@example.test' AND t.used_at IS NULL`,
    );
    expect(open.rows[0].n).toBe(1);
  });

  it('does not touch another account: its sessions and access token survive', async () => {
    const other = await http()
      .post(v1('/auth/login'))
      .set('X-Forwarded-For', ip())
      .send({ email: 'reset-suspended@example.test', password: PW });
    expect(other.status).toBe(401); // suspended cannot sign in; use a dedicated account instead
    await createUser(db, 'reset-c@example.test', PW);
    const login = await http()
      .post(v1('/auth/login'))
      .set('X-Forwarded-For', ip())
      .send({ email: 'reset-c@example.test', password: PW });
    expect(login.status).toBe(201);
    await ask('reset-b@example.test');
    const r = await confirm(fake.tokenOf());
    expect([204, 400]).toContain(r.status);
    const still = await http()
      .get(v1('/users/me'))
      .set('Authorization', `Bearer ${login.body.access}`)
      .set('X-Forwarded-For', ip());
    expect(still.status).toBe(200);
  });
});

describe('password reset — hourly budgets', () => {
  let app: INestApplication;
  let db: Pool;
  const fake = new FakeTransport();
  let n = 0;
  const http = () => request(app.getHttpServer());
  const ip = () => `10.88.${Math.floor(++n / 250)}.${n % 250}`;

  beforeAll(async () => {
    app = await appWith(fake, {
      passwordReset: { ttlMinutes: 30, urlBase: null, perEmailPerHour: 3, perIpPerHour: 1000 },
    });
    db = pool();
    await createUser(db, 'budget@example.test', PW);
  });
  afterAll(async () => {
    await db.end();
    await app.close();
  });

  it('answers 202 past the per-address budget and writes no new link', async () => {
    const ask = () =>
      http()
        .post(v1('/auth/password-reset/request'))
        .set('X-Forwarded-For', ip())
        .send({ email: 'budget@example.test' });
    for (let i = 0; i < 3; i++) expect((await ask()).status).toBe(202);
    const sentBefore = fake.sent.length;
    const over = await ask();
    expect(over.status).toBe(202);
    expect(over.body).toEqual({ status: 'accepted' });
    expect(fake.sent.length).toBe(sentBefore);
  });
});

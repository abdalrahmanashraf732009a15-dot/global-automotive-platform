import { INestApplication } from '@nestjs/common';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pool } from 'pg';
import request from 'supertest';
import { sha256 } from '../src/auth/auth.service';
import { cookieValue, createApp, createUser, pool } from './helpers';

const PW = 'reset-flow-password-0001';
const NEW_PW = 'reset-flow-password-0002';
const OWNER = 'reset-owner@example.test';
const SESSION_USER = 'reset-session@example.test';

interface CapturedEmail {
  to: string;
  subject: string;
  text: string;
}

describe('password reset', () => {
  let app: INestApplication;
  let db: Pool;
  let outbox: string;
  const http = () => request(app.getHttpServer());
  let ip = 0;
  /** A fresh client address per call, so the 10-per-minute auth limit does not trip other tests. */
  const fwd = () => `10.44.${Math.floor(++ip / 250)}.${ip % 250}`;

  const messages = (): CapturedEmail[] => {
    try {
      return readFileSync(join(outbox, 'outbox.jsonl'), 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as CapturedEmail);
    } catch {
      return [];
    }
  };
  const lastMessage = (to: string): CapturedEmail => {
    const found = messages()
      .filter((m) => m.to === to)
      .pop();
    if (!found) throw new Error(`no email to ${to} in the outbox`);
    return found;
  };
  const tokenFrom = (to: string): string => {
    const url = /https?:\/\/\S+/.exec(lastMessage(to).text);
    if (!url) throw new Error(`no link in the email to ${to}`);
    return new URL(url[0]).searchParams.get('token') ?? '';
  };

  const askReset = (email: string) =>
    http().post('/auth/password-reset/request').set('X-Forwarded-For', fwd()).send({ email });
  const confirm = (token: string, password = NEW_PW) =>
    http()
      .post('/auth/password-reset/confirm')
      .set('X-Forwarded-For', fwd())
      .send({ token, password });
  const login = (email: string, password: string) =>
    http().post('/auth/login').set('X-Forwarded-For', fwd()).send({ email, password });

  beforeAll(async () => {
    outbox = mkdtempSync(join(tmpdir(), 'gap-reset-outbox-'));
    app = await createApp({ emailOutboxDir: outbox });
    db = pool();
    await createUser(db, OWNER, PW);
    await createUser(db, SESSION_USER, PW);
    await createUser(db, 'reset-suspended@example.test', PW, { status: 'suspended' });
  }, 120_000);

  afterAll(async () => {
    await db.end();
    await app.close();
  });

  it('answers the same for an address with an account and one without, and only mails the account', async () => {
    const before = messages().length;
    const known = await askReset(OWNER).expect(202);
    const unknown = await askReset('nobody-at-all@example.test').expect(202);
    expect(known.body).toEqual({ status: 'accepted' });
    expect(unknown.body).toEqual(known.body);
    expect(unknown.headers['set-cookie']).toBeUndefined();

    const mail = lastMessage(OWNER);
    expect(mail.subject).toBe('إعادة تعيين كلمة المرور');
    expect(mail.text).toContain('/ar/reset-password?token=');
    expect(mail.text).toContain('30 دقيقة');
    // one message for the account, none for the address that has none
    expect(messages().length).toBe(before + 1);
    expect(messages().some((m) => m.to === 'nobody-at-all@example.test')).toBe(false);
  });

  it('stores only the hash of the token, never the token', async () => {
    await askReset(OWNER).expect(202);
    const token = tokenFrom(OWNER);
    const rows = await db.query<{ token_hash: string; expires_at: Date; used_at: Date | null }>(
      `SELECT t.token_hash, t.expires_at, t.used_at
         FROM password_reset_tokens t JOIN users u ON u.id = t.user_id
        WHERE u.email = $1 AND t.used_at IS NULL`,
      [OWNER],
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].token_hash).toBe(sha256(token));
    expect(rows.rows[0].token_hash).not.toContain(token);
    expect(rows.rows[0].used_at).toBeNull();
    expect(rows.rows[0].expires_at.getTime()).toBeGreaterThan(Date.now());
  });

  it('asking again retires the link that was sent first', async () => {
    await askReset(OWNER).expect(202);
    const first = tokenFrom(OWNER);
    await askReset(OWNER).expect(202);
    const second = tokenFrom(OWNER);
    expect(second).not.toBe(first);

    const old = await confirm(first).expect(400);
    expect(old.body.code).toBe('RESET_TOKEN_INVALID');
    await confirm(second).expect(204);
  });

  it('sets the new password and signs every session of the account out', async () => {
    const signedIn = await login(SESSION_USER, PW).expect(200);
    const refreshCookie = cookieValue(signedIn.headers['set-cookie'], 'gap_rt') as string;
    expect(refreshCookie).toBeTruthy();

    await askReset(SESSION_USER).expect(202);
    const token = tokenFrom(SESSION_USER);
    const done = await confirm(token).expect(204);
    expect(done.text).toBe('');

    // the refresh token that was live before the reset is dead
    const reuse = await http()
      .post('/auth/refresh')
      .set('X-Forwarded-For', fwd())
      .set('Cookie', `gap_rt=${refreshCookie}`);
    expect(reuse.status).toBe(401);

    const sessions = await db.query<{ open: string }>(
      `SELECT count(*) AS open FROM auth_sessions s JOIN users u ON u.id = s.user_id
        WHERE u.email = $1 AND s.revoked_at IS NULL`,
      [SESSION_USER],
    );
    expect(Number(sessions.rows[0].open)).toBe(0);

    // the old password is gone, the new one works
    await login(SESSION_USER, PW).expect(401);
    await login(SESSION_USER, NEW_PW).expect(200);

    const audit = await db.query<{ action: string }>(
      `SELECT a.action FROM audit_logs a JOIN users u ON u.id = a.entity_id
        WHERE u.email = $1 AND a.action = 'auth.password_reset.completed'`,
      [SESSION_USER],
    );
    expect(audit.rows).toHaveLength(1);
  });

  it('refuses the same link a second time', async () => {
    await askReset(OWNER).expect(202);
    const token = tokenFrom(OWNER);
    await confirm(token, 'third-password-0003').expect(204);
    const again = await confirm(token, 'fourth-password-0004').expect(400);
    expect(again.body.code).toBe('RESET_TOKEN_INVALID');
    // the second attempt changed nothing: the password from the first use still works
    await login(OWNER, 'third-password-0003').expect(200);
    await login(OWNER, 'fourth-password-0004').expect(401);
  });

  it('refuses an expired link', async () => {
    await askReset(OWNER).expect(202);
    const token = tokenFrom(OWNER);
    // Move the link into the past. created_at moves with it so the table's own expiry check holds.
    await db.query(
      `UPDATE password_reset_tokens
          SET expires_at = now() - interval '1 minute', created_at = now() - interval '1 hour'
        WHERE token_hash = $1`,
      [sha256(token)],
    );
    const expired = await confirm(token, 'expired-password-0005').expect(400);
    expect(expired.body.code).toBe('RESET_TOKEN_INVALID');
    await login(OWNER, 'expired-password-0005').expect(401);
  });

  it('a suspended account gets no link, and looks like an address with no account', async () => {
    const before = messages().length;
    const res = await askReset('reset-suspended@example.test').expect(202);
    expect(res.body).toEqual({ status: 'accepted' });
    expect(messages().length).toBe(before);
    const rows = await db.query(
      `SELECT 1 FROM password_reset_tokens t JOIN users u ON u.id = t.user_id
        WHERE u.email = 'reset-suspended@example.test'`,
    );
    expect(rows.rows).toHaveLength(0);
  });

  it('rejects malformed bodies', async () => {
    await http()
      .post('/auth/password-reset/request')
      .set('X-Forwarded-For', fwd())
      .send({ email: 'not-an-email' })
      .expect(400);
    await http()
      .post('/auth/password-reset/request')
      .set('X-Forwarded-For', fwd())
      .send({})
      .expect(400);
    await confirm('short').expect(400);
    await confirm('x'.repeat(43), 'short').expect(400);
    await http()
      .post('/auth/password-reset/confirm')
      .set('X-Forwarded-For', fwd())
      .send({ token: 'x'.repeat(43), password: NEW_PW, admin: true })
      .expect(400);
  });

  it('rate limits the request route', async () => {
    const from = '10.44.250.1';
    let last = 0;
    for (let i = 0; i < 11; i += 1) {
      const res = await http()
        .post('/auth/password-reset/request')
        .set('X-Forwarded-For', from)
        .send({ email: 'nobody-at-all@example.test' });
      last = res.status;
      if (last === 429) break;
    }
    expect(last).toBe(429);
  });
});

describe('password reset with a real provider transport', () => {
  let app: INestApplication;
  let server: Server;
  let received: Array<{ auth: string | undefined; body: Record<string, unknown> }>;
  let outbox: string;

  beforeAll(async () => {
    outbox = mkdtempSync(join(tmpdir(), 'gap-reset-http-'));
    received = [];
    server = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += String(c)));
      req.on('end', () => {
        received.push({
          auth: req.headers.authorization,
          body: JSON.parse(raw) as Record<string, unknown>,
        });
        res.writeHead(202).end('{}');
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('no port');
    app = await createApp({
      emailOutboxDir: outbox,
      emailTransport: 'http',
      emailProviderUrl: `http://127.0.0.1:${address.port}/emails`,
      emailProviderApiKey: 'test-provider-key',
      emailFrom: 'no-reply@example.test',
    });
  }, 120_000);

  afterAll(async () => {
    await app.close();
    await new Promise<void>((done) => server.close(() => done()));
  });

  it('posts the message to the provider with the key, and nothing lands in the outbox', async () => {
    const db = pool();
    try {
      await createUser(db, 'reset-provider@example.test', PW);
      await request(app.getHttpServer())
        .post('/auth/password-reset/request')
        .set('X-Forwarded-For', '10.45.1.1')
        .send({ email: 'reset-provider@example.test' })
        .expect(202);
    } finally {
      await db.end();
    }
    expect(received).toHaveLength(1);
    expect(received[0].auth).toBe('Bearer test-provider-key');
    expect(received[0].body.from).toBe('no-reply@example.test');
    expect(received[0].body.to).toEqual(['reset-provider@example.test']);
    expect(String(received[0].body.text)).toContain('/ar/reset-password?token=');
    expect(messagesIn(outbox)).toHaveLength(0);
  });
});

function messagesIn(dir: string): string[] {
  try {
    return readFileSync(join(dir, 'outbox.jsonl'), 'utf8').split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

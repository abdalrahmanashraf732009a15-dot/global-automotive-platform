import { Logger } from '@nestjs/common';
import { AppConfig, loadEmailConfig } from '../config/env';
import { Db } from '../db/db.module';
import { EmailService } from './email.service';
import { passwordFingerprint, signEmailToken } from './email.tokens';
import { EmailTransport, OutgoingEmail, SendOutcome } from './email.transport';

const JWT = 'jwt-secret-jwt-secret-jwt-secret-0123456789';
const LINK_SECRET = loadEmailConfig({}, [], JWT).linkSecret;

interface UserRecord {
  id: string;
  email: string;
  password_hash: string | null;
  status: string;
  email_verified_at: Date | null;
  locale_code: string | null;
}

/** The two tables the service touches, small enough to reason about in one screen. */
class FakeDb {
  readonly calls: string[] = [];
  /** Set by a test to model a row another request changed between the read and the write. */
  missVerifyUpdate = false;
  missResetUpdate = false;

  constructor(
    readonly users: UserRecord[],
    public sessions = 0,
  ) {}

  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const text = sql.replace(/\s+/g, ' ').trim();
    this.calls.push(text);

    if (text.includes('SET password_hash = $2')) {
      const user = this.users.find((candidate) => candidate.id === params[0]);
      if (!user || this.missResetUpdate) return [{ users: 0, sessions: 0 }] as T[];
      user.password_hash = params[1] as string;
      const revoked = this.sessions;
      this.sessions = 0;
      return [{ users: 1, sessions: revoked }] as T[];
    }
    if (text.includes('SET email_verified_at = now()')) {
      if (this.missVerifyUpdate) return [];
      const user = this.users.find(
        (candidate) => candidate.id === params[0] && candidate.email_verified_at === null,
      );
      if (!user) return [];
      user.email_verified_at = new Date();
      return [{ id: user.id }] as T[];
    }
    if (text.startsWith('SELECT') && text.includes('FROM users WHERE id = $1')) {
      const user = this.users.find((candidate) => candidate.id === params[0]);
      return (user ? [user] : []) as T[];
    }
    if (text.startsWith('SELECT') && text.includes('FROM users WHERE email = $1')) {
      const address = String(params[0]).toLowerCase();
      const user = this.users.find((candidate) => candidate.email.toLowerCase() === address);
      return (user ? [user] : []) as T[];
    }
    throw new Error(`unexpected query in this spec: ${text}`);
  }
}

class RecordingTransport implements EmailTransport {
  readonly kind = 'smtp' as const;
  readonly provider = 'smtp';
  readonly sent: OutgoingEmail[] = [];

  async send(email: OutgoingEmail): Promise<SendOutcome> {
    this.sent.push(email);
    return { status: 'sent', messageId: `<${this.sent.length}@vision.example>` };
  }

  async close(): Promise<void> {}
}

class UnconfiguredTransport implements EmailTransport {
  readonly kind = 'unconfigured' as const;
  readonly provider = null;
  async send(): Promise<SendOutcome> {
    return { status: 'skipped', reason: 'EMAIL_PROVIDER is not set' };
  }
  async close(): Promise<void> {}
}

function appConfig(over: NodeJS.ProcessEnv = {}): AppConfig {
  return {
    email: loadEmailConfig(
      {
        EMAIL_PROVIDER: 'smtp',
        EMAIL_FROM: 'VISION <no-reply@vision.example>',
        EMAIL_SMTP_HOST: 'smtp.example.test',
        EMAIL_SMTP_PASSWORD: 'test-only',
        ...over,
      },
      ['https://vision.example'],
      JWT,
    ),
  } as unknown as AppConfig;
}

function activeUser(over: Partial<UserRecord> = {}): UserRecord {
  return {
    id: 'user-1',
    email: 'driver@example.com',
    password_hash: '$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA',
    status: 'active',
    email_verified_at: null,
    locale_code: 'ar',
    ...over,
  };
}

function tokenFrom(message: OutgoingEmail): string {
  const match = /[?&]token=([A-Za-z0-9._~-]+)/.exec(message.html);
  if (!match) throw new Error('no token in the rendered message');
  return match[1];
}

function setup(
  users: UserRecord[],
  sessions = 0,
  transport: RecordingTransport = new RecordingTransport(),
) {
  const db = new FakeDb(users, sessions);
  const hashPassword = jest.fn(async (password: string) => `hashed:${password}`);
  const service = new EmailService(appConfig(), db as unknown as Db, transport, hashPassword);
  return { service, db, transport, hashPassword };
}

describe('EmailService', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('welcome', () => {
    it('sends one message in the account language, with the catalogue link', async () => {
      const { service, transport } = setup([activeUser()]);
      const outcome = await service.sendWelcome({ to: 'driver@example.com', name: 'Abdelrahman' });
      expect(outcome.status).toBe('sent');
      expect(transport.sent).toHaveLength(1);
      expect(transport.sent[0]).toMatchObject({ to: 'driver@example.com' });
      expect(transport.sent[0].subject).toBe('مرحبًا بك في VISION');
      expect(transport.sent[0].html).toContain('https://vision.example/ar/cars');
    });

    it('uses the English copy and the /en path for an English reader', async () => {
      const { service, transport } = setup([activeUser()]);
      await service.sendWelcome({ to: 'driver@example.com', locale: 'en' });
      expect(transport.sent[0].subject).toBe('Welcome to VISION');
      expect(transport.sent[0].html).toContain('https://vision.example/en/cars');
    });

    it('reports a skipped send when no provider is configured, and does not throw', async () => {
      const db = new FakeDb([activeUser()]);
      const service = new EmailService(
        appConfig(),
        db as unknown as Db,
        new UnconfiguredTransport(),
        async () => 'hashed',
      );
      const outcome = await service.sendWelcome({ to: 'driver@example.com' });
      expect(outcome).toEqual({ status: 'skipped', reason: 'EMAIL_PROVIDER is not set' });
    });
  });

  describe('email confirmation', () => {
    it('issues a link for the stored address, then confirms it exactly once', async () => {
      const user = activeUser();
      const { service, transport, db } = setup([user]);

      await expect(service.requestEmailVerification(user.id)).resolves.toEqual({ status: 'sent' });
      expect(transport.sent[0].to).toBe('driver@example.com');
      expect(transport.sent[0].html).toContain('https://vision.example/ar/verify-email?token=');

      const token = tokenFrom(transport.sent[0]);
      await expect(service.confirmEmail(token)).resolves.toEqual({
        status: 'verified',
        userId: user.id,
      });
      expect(user.email_verified_at).toBeInstanceOf(Date);
      expect(db.calls.some((call) => call.includes('email_verified_at IS NULL'))).toBe(true);

      await expect(service.confirmEmail(token)).resolves.toEqual({ status: 'already-verified' });
    });

    it('refuses a second confirmation even when two requests race the same link', async () => {
      const user = activeUser();
      const { service, transport } = setup([user]);
      await service.requestEmailVerification(user.id);
      const token = tokenFrom(transport.sent[0]);
      const results = await Promise.all([service.confirmEmail(token), service.confirmEmail(token)]);
      expect(results.map((result) => result.status).sort()).toEqual([
        'already-verified',
        'verified',
      ]);
    });

    it('reports already-verified when another request confirmed the address first', async () => {
      const user = activeUser();
      const { service, transport, db } = setup([user]);
      await service.requestEmailVerification(user.id);
      const token = tokenFrom(transport.sent[0]);
      db.missVerifyUpdate = true;
      await expect(service.confirmEmail(token)).resolves.toEqual({ status: 'already-verified' });
    });

    it('sends nothing for an address that is already confirmed', async () => {
      const user = activeUser({ email_verified_at: new Date('2026-12-01T10:00:00Z') });
      const { service, transport } = setup([user]);
      await expect(service.requestEmailVerification(user.id)).resolves.toEqual({
        status: 'already-verified',
      });
      expect(transport.sent).toHaveLength(0);
    });

    it('sends nothing for an account that does not exist', async () => {
      const { service, transport } = setup([]);
      await expect(service.requestEmailVerification('missing')).resolves.toEqual({
        status: 'not-found',
      });
      expect(transport.sent).toHaveLength(0);
    });

    it('reports a not-sent result when the provider is not configured', async () => {
      const db = new FakeDb([activeUser()]);
      const service = new EmailService(
        appConfig(),
        db as unknown as Db,
        new UnconfiguredTransport(),
        async () => 'hashed',
      );
      await expect(service.requestEmailVerification('user-1')).resolves.toEqual({
        status: 'not-sent',
        reason: 'EMAIL_PROVIDER is not set',
      });
    });

    it.each([
      ['a token that is not a token', 'nonsense', 'malformed'],
      [
        'a token signed for another purpose',
        signEmailToken(LINK_SECRET, {
          purpose: 'reset-password',
          userId: 'user-1',
          email: 'driver@example.com',
          fingerprint: passwordFingerprint('x'),
          issuedAt: 1,
          expiresAt: Math.floor(Date.now() / 1000) + 600,
        }),
        'wrong-purpose',
      ],
      [
        'a token that has expired',
        signEmailToken(LINK_SECRET, {
          purpose: 'verify-email',
          userId: 'user-1',
          email: 'driver@example.com',
          issuedAt: 1,
          expiresAt: Math.floor(Date.now() / 1000) - 1,
        }),
        'expired',
      ],
    ])('refuses %s', async (_label, token, reason) => {
      const { service } = setup([activeUser()]);
      await expect(service.confirmEmail(token)).resolves.toEqual({ status: 'invalid', reason });
    });

    it('refuses a link issued for an address the account no longer has', async () => {
      const { service } = setup([activeUser({ email: 'new-address@example.com' })]);
      const token = signEmailToken(LINK_SECRET, {
        purpose: 'verify-email',
        userId: 'user-1',
        email: 'driver@example.com',
        issuedAt: 1,
        expiresAt: Math.floor(Date.now() / 1000) + 600,
      });
      await expect(service.confirmEmail(token)).resolves.toEqual({
        status: 'invalid',
        reason: 'email-changed',
      });
    });

    it('refuses a link for an account that has since been removed', async () => {
      const { service } = setup([]);
      const token = signEmailToken(LINK_SECRET, {
        purpose: 'verify-email',
        userId: 'user-1',
        email: 'driver@example.com',
        issuedAt: 1,
        expiresAt: Math.floor(Date.now() / 1000) + 600,
      });
      await expect(service.confirmEmail(token)).resolves.toEqual({
        status: 'invalid',
        reason: 'unknown-user',
      });
    });
  });

  describe('password reset', () => {
    it('answers the same way for an address with no account, and sends nothing', async () => {
      const { service, transport } = setup([]);
      await expect(service.requestPasswordReset('nobody@example.com')).resolves.toEqual({
        status: 'accepted',
      });
      expect(transport.sent).toHaveLength(0);
    });

    it('answers the same way for an account that is not active', async () => {
      const { service, transport } = setup([activeUser({ status: 'suspended' })]);
      await expect(service.requestPasswordReset('driver@example.com')).resolves.toEqual({
        status: 'accepted',
      });
      expect(transport.sent).toHaveLength(0);
    });

    it('sends a reset link and changes the password once, ending every session', async () => {
      const user = activeUser();
      const { service, transport, db, hashPassword } = setup([user], 3);

      await expect(service.requestPasswordReset('Driver@Example.com')).resolves.toEqual({
        status: 'accepted',
      });
      expect(transport.sent).toHaveLength(1);
      expect(transport.sent[0].html).toContain('https://vision.example/ar/reset-password?token=');

      const token = tokenFrom(transport.sent[0]);
      await expect(service.resetPassword(token, 'a-new-password')).resolves.toEqual({
        status: 'reset',
        userId: user.id,
        sessionsRevoked: 3,
      });
      expect(hashPassword).toHaveBeenCalledWith('a-new-password');
      expect(user.password_hash).toBe('hashed:a-new-password');
      expect(db.sessions).toBe(0);
      expect(db.calls.some((call) => call.includes('auth_sessions'))).toBe(true);

      await expect(service.resetPassword(token, 'another-password')).resolves.toEqual({
        status: 'invalid',
        reason: 'token-already-used',
      });
      expect(user.password_hash).toBe('hashed:a-new-password');
    });

    it('refuses a reset whose account disappeared between the read and the write', async () => {
      const user = activeUser();
      const { service, transport, db } = setup([user]);
      await service.requestPasswordReset(user.email);
      const token = tokenFrom(transport.sent[0]);
      db.missResetUpdate = true;
      await expect(service.resetPassword(token, 'whatever')).resolves.toEqual({
        status: 'invalid',
        reason: 'unknown-user',
      });
    });

    it('refuses an expired reset link', async () => {
      const user = activeUser();
      const { service } = setup([user]);
      const token = signEmailToken(LINK_SECRET, {
        purpose: 'reset-password',
        userId: user.id,
        email: user.email,
        fingerprint: passwordFingerprint(user.password_hash),
        issuedAt: 1,
        expiresAt: Math.floor(Date.now() / 1000) - 1,
      });
      await expect(service.resetPassword(token, 'whatever')).resolves.toEqual({
        status: 'invalid',
        reason: 'expired',
      });
    });

    it('refuses a reset link for an account that is no longer active', async () => {
      const user = activeUser({ status: 'suspended' });
      const { service } = setup([user]);
      const token = signEmailToken(LINK_SECRET, {
        purpose: 'reset-password',
        userId: user.id,
        email: user.email,
        fingerprint: passwordFingerprint(user.password_hash),
        issuedAt: 1,
        expiresAt: Math.floor(Date.now() / 1000) + 600,
      });
      await expect(service.resetPassword(token, 'whatever')).resolves.toEqual({
        status: 'invalid',
        reason: 'unknown-user',
      });
    });

    it('refuses a link whose fingerprint belongs to an older password', async () => {
      const user = activeUser();
      const { service } = setup([user]);
      const token = signEmailToken(LINK_SECRET, {
        purpose: 'reset-password',
        userId: user.id,
        email: user.email,
        fingerprint: passwordFingerprint('a-previous-hash'),
        issuedAt: 1,
        expiresAt: Math.floor(Date.now() / 1000) + 600,
      });
      await expect(service.resetPassword(token, 'whatever')).resolves.toEqual({
        status: 'invalid',
        reason: 'token-already-used',
      });
    });
  });

  describe('contact confirmation', () => {
    it('sends the receipt with the message and its reference', async () => {
      const { service, transport } = setup([]);
      const outcome = await service.sendContactConfirmation({
        to: 'visitor@example.com',
        name: 'Visitor',
        reference: 'ref-42',
        subject: 'Missing price',
        message: 'The 2024 model has no price.',
      });
      expect(outcome.status).toBe('sent');
      expect(transport.sent[0].html).toContain('The 2024 model has no price.');
      expect(transport.sent[0].html).toContain('ref-42');
    });
  });

  it('reports whether a send can leave the process at all', () => {
    const configured = setup([activeUser()]);
    expect(configured.service.canSend).toBe(true);
    const unconfigured = new EmailService(
      appConfig(),
      new FakeDb([]) as unknown as Db,
      new UnconfiguredTransport(),
      async () => 'hashed',
    );
    expect(unconfigured.canSend).toBe(false);
  });
});

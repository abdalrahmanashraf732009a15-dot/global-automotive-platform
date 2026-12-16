import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/env';
import { Db } from '../db/db.module';
import {
  EmailTokenRejection,
  passwordFingerprint,
  signEmailToken,
  verifyEmailToken,
} from './email.tokens';
import { EmailTransport, SendOutcome } from './email.transport';
import { renderTemplate } from './templates';
import type { Locale, RenderedEmail, TemplatePurpose } from './templates/types';

export const EMAIL_TRANSPORT = Symbol('EMAIL_TRANSPORT');
export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');

/** Hashes a new password. Injected so a test never needs the native argon2 build. */
export type PasswordHasher = (password: string) => Promise<string>;

/** Where a confirmation link lands. The page reads `?token=` and posts it back. */
export const VERIFY_EMAIL_PATH = 'verify-email';
/** Where a reset link lands. Same contract as the confirmation page. */
export const RESET_PASSWORD_PATH = 'reset-password';

export interface WelcomeInput {
  to: string;
  name?: string;
  locale?: Locale;
}

export interface ContactConfirmationInput {
  to: string;
  name: string;
  reference: string;
  subject?: string;
  message: string;
  locale?: Locale;
}

export type VerificationRequestResult =
  | { status: 'sent' }
  | { status: 'already-verified' }
  | { status: 'not-found' }
  | { status: 'not-sent'; reason: string };

export type ConfirmationResult =
  | { status: 'verified'; userId: string }
  | { status: 'already-verified' }
  | { status: 'invalid'; reason: EmailTokenRejection | 'unknown-user' | 'email-changed' };

export type ResetResult =
  | { status: 'reset'; userId: string; sessionsRevoked: number }
  | { status: 'invalid'; reason: EmailTokenRejection | 'unknown-user' | 'token-already-used' };

interface VerifyRow {
  id: string;
  email: string;
  email_verified_at: Date | null;
  locale_code: string | null;
}

interface ResetRow {
  id: string;
  email: string;
  password_hash: string | null;
  status: string;
  locale_code: string | null;
}

/**
 * The four transactional messages and the two one-time flows behind them.
 *
 * What this service owns: the copy (through `./templates`), the link and its lifetime,
 * and the database change that makes a link single-use. What it does not own: the HTTP
 * routes that call it and the web pages the links land on — those belong to the auth
 * work package, and until they exist a link is signed and delivered but nowhere to go.
 *
 * A send that has no provider configured is reported as `skipped` rather than pretended:
 * nothing is queued, nothing is retried, and the log line says which purpose it was.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly db: Db,
    @Inject(EMAIL_TRANSPORT) private readonly transport: EmailTransport,
    @Inject(PASSWORD_HASHER) private readonly hashPassword: PasswordHasher,
  ) {}

  /** True when a provider is configured, i.e. when a send can leave the process. */
  get canSend(): boolean {
    return this.transport.kind === 'smtp';
  }

  async sendWelcome(input: WelcomeInput): Promise<SendOutcome> {
    const locale = input.locale ?? 'ar';
    const rendered = renderTemplate({
      purpose: 'welcome',
      data: {
        locale,
        name: input.name,
        catalogUrl: `${this.cfg.email.appBaseUrl}/${locale}/cars`,
      },
    });
    return this.deliver('welcome', input.to, rendered);
  }

  /**
   * Issues a confirmation link and sends it. The address comes from the row, never from
   * the caller: a link is only ever for the address the account actually holds.
   */
  async requestEmailVerification(userId: string): Promise<VerificationRequestResult> {
    const rows = await this.db.query<VerifyRow>(
      'SELECT id, email, email_verified_at, locale_code FROM users WHERE id = $1',
      [userId],
    );
    const user = rows[0];
    if (!user) return { status: 'not-found' };
    if (user.email_verified_at) return { status: 'already-verified' };

    const locale = localeOf(user.locale_code);
    const now = Math.floor(Date.now() / 1000);
    const token = signEmailToken(this.cfg.email.linkSecret, {
      purpose: 'verify-email',
      userId: user.id,
      email: user.email,
      issuedAt: now,
      expiresAt: now + this.cfg.email.verifyTtlHours * 3600,
    });
    const rendered = renderTemplate({
      purpose: 'verify-email',
      data: {
        locale,
        email: user.email,
        url: this.link(locale, VERIFY_EMAIL_PATH, token),
        expiresInHours: this.cfg.email.verifyTtlHours,
      },
    });
    const outcome = await this.deliver('verify-email', user.email, rendered);
    return outcome.status === 'sent'
      ? { status: 'sent' }
      : { status: 'not-sent', reason: outcome.reason };
  }

  /**
   * Redeems a confirmation link. The update carries the whole single-use rule: it only
   * matches while `email_verified_at` is still null, so two requests racing on the same
   * link produce exactly one row.
   */
  async confirmEmail(token: string): Promise<ConfirmationResult> {
    const check = verifyEmailToken(this.cfg.email.linkSecret, token, 'verify-email');
    if (!check.ok) return { status: 'invalid', reason: check.reason };

    const rows = await this.db.query<VerifyRow>(
      'SELECT id, email, email_verified_at, locale_code FROM users WHERE id = $1',
      [check.claims.userId],
    );
    const user = rows[0];
    if (!user) return { status: 'invalid', reason: 'unknown-user' };
    if (user.email.toLowerCase() !== check.claims.email.toLowerCase()) {
      return { status: 'invalid', reason: 'email-changed' };
    }
    if (user.email_verified_at) return { status: 'already-verified' };

    const updated = await this.db.query<{ id: string }>(
      `UPDATE users
          SET email_verified_at = now(), updated_at = now()
        WHERE id = $1 AND email_verified_at IS NULL
        RETURNING id`,
      [user.id],
    );
    return updated.length > 0
      ? { status: 'verified', userId: user.id }
      : { status: 'already-verified' };
  }

  /**
   * Starts a reset. The answer is the same whether or not the address has an account,
   * and whether or not a message went out: the caller shows one line to everybody, so
   * this route cannot be used to ask "does this person have an account here".
   */
  async requestPasswordReset(email: string): Promise<{ status: 'accepted' }> {
    const address = email.trim().toLowerCase();
    const rows = await this.db.query<ResetRow>(
      'SELECT id, email, password_hash, status, locale_code FROM users WHERE email = $1',
      [address],
    );
    const user = rows[0];
    if (!user || user.status !== 'active') {
      this.logger.log('event=password_reset_requested outcome=no_delivery');
      return { status: 'accepted' };
    }

    const locale = localeOf(user.locale_code);
    const now = Math.floor(Date.now() / 1000);
    const token = signEmailToken(this.cfg.email.linkSecret, {
      purpose: 'reset-password',
      userId: user.id,
      email: user.email,
      fingerprint: passwordFingerprint(user.password_hash),
      issuedAt: now,
      expiresAt: now + this.cfg.email.resetTtlMinutes * 60,
    });
    const rendered = renderTemplate({
      purpose: 'reset-password',
      data: {
        locale,
        email: user.email,
        url: this.link(locale, RESET_PASSWORD_PATH, token),
        expiresInMinutes: this.cfg.email.resetTtlMinutes,
      },
    });
    await this.deliver('reset-password', user.email, rendered);
    return { status: 'accepted' };
  }

  /**
   * Redeems a reset link and signs the account out everywhere.
   *
   * One statement does both: the password changes and every open session is revoked in
   * the same write, so there is no window in which the new password exists while an old
   * session still works. A link whose fingerprint no longer matches the stored hash is
   * a link that has already been used (or one issued before a password change), and it
   * is refused before anything is written.
   */
  async resetPassword(token: string, newPassword: string): Promise<ResetResult> {
    const check = verifyEmailToken(this.cfg.email.linkSecret, token, 'reset-password');
    if (!check.ok) return { status: 'invalid', reason: check.reason };

    const rows = await this.db.query<ResetRow>(
      'SELECT id, email, password_hash, status, locale_code FROM users WHERE id = $1',
      [check.claims.userId],
    );
    const user = rows[0];
    if (!user) return { status: 'invalid', reason: 'unknown-user' };
    if (user.status !== 'active') return { status: 'invalid', reason: 'unknown-user' };
    if (passwordFingerprint(user.password_hash) !== check.claims.fingerprint) {
      return { status: 'invalid', reason: 'token-already-used' };
    }

    const passwordHash = await this.hashPassword(newPassword);
    const written = await this.db.query<{ users: number; sessions: number }>(
      `WITH updated AS (
         UPDATE users SET password_hash = $2, updated_at = now()
          WHERE id = $1
          RETURNING id
       ), revoked AS (
         UPDATE auth_sessions SET revoked_at = now()
          WHERE user_id = $1 AND revoked_at IS NULL
          RETURNING id
       )
       SELECT (SELECT count(*)::int FROM updated) AS users,
              (SELECT count(*)::int FROM revoked) AS sessions`,
      [user.id, passwordHash],
    );
    const result = written[0];
    if (!result || result.users === 0) return { status: 'invalid', reason: 'unknown-user' };
    return { status: 'reset', userId: user.id, sessionsRevoked: result.sessions };
  }

  /** The receipt for a message sent from the public contact form. */
  async sendContactConfirmation(input: ContactConfirmationInput): Promise<SendOutcome> {
    const locale = input.locale ?? 'ar';
    const rendered = renderTemplate({
      purpose: 'contact-confirm',
      data: {
        locale,
        name: input.name,
        email: input.to,
        reference: input.reference,
        subject: input.subject,
        message: input.message,
      },
    });
    return this.deliver('contact-confirm', input.to, rendered);
  }

  private link(locale: Locale, path: string, token: string): string {
    return `${this.cfg.email.appBaseUrl}/${locale}/${path}?token=${encodeURIComponent(token)}`;
  }

  private async deliver(
    purpose: TemplatePurpose,
    to: string,
    rendered: RenderedEmail,
  ): Promise<SendOutcome> {
    const outcome = await this.transport.send({
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
    if (outcome.status === 'sent') {
      // The address is not logged and neither is the link: a log is not a place a
      // one-time token can be read out of.
      this.logger.log(`event=email_sent purpose=${purpose} message_id=${outcome.messageId}`);
    } else {
      this.logger.warn(`event=email_skipped purpose=${purpose} reason="${outcome.reason}"`);
    }
    return outcome;
  }
}

/** Arabic is the site's default language; an account's own choice wins when it has one. */
function localeOf(localeCode: string | null | undefined): Locale {
  return (localeCode ?? '').toLowerCase().startsWith('en') ? 'en' : 'ar';
}

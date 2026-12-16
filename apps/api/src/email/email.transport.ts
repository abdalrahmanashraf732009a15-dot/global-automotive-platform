import { createTransport, Transporter } from 'nodemailer';
import type { EmailConfig } from '../config/env';

/**
 * The transport is the only place a message leaves the process.
 *
 * There are two of them, and which one exists is decided by configuration, not by the
 * environment's name: with EMAIL_PROVIDER set the API talks SMTP to that provider, and
 * with it unset there is no transport at all and every send reports `skipped`. A test
 * passes its own transport, so no test can reach a network.
 */
export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string | null;
}

export type SendOutcome =
  { status: 'sent'; messageId: string } | { status: 'skipped'; reason: string };

export interface EmailTransport {
  /** `unconfigured` means nothing can leave this process. */
  readonly kind: 'smtp' | 'unconfigured';
  readonly provider: string | null;
  send(email: OutgoingEmail): Promise<SendOutcome>;
  close(): Promise<void>;
}

/** No provider configured: the message is rendered and dropped, and the caller is told. */
export class UnconfiguredTransport implements EmailTransport {
  readonly kind = 'unconfigured';
  readonly provider = null;

  async send(): Promise<SendOutcome> {
    return { status: 'skipped', reason: 'EMAIL_PROVIDER is not set' };
  }

  async close(): Promise<void> {}
}

export class SmtpTransport implements EmailTransport {
  readonly kind = 'smtp';
  private readonly transporter: Transporter;

  constructor(
    readonly provider: string,
    private readonly config: EmailConfig,
  ) {
    this.transporter = createTransport({
      host: config.host ?? '',
      port: config.port,
      secure: config.secure,
      auth:
        config.user && config.password ? { user: config.user, pass: config.password } : undefined,
      // A mail server that stops answering must not hold a request open: every step
      // has its own ceiling, and the socket is closed by nodemailer when it passes.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      // No pooled connections: the volume is a handful of transactional messages, and
      // an idle pool keeps sockets (and a provider's concurrency slot) alive for nothing.
      pool: false,
    });
  }

  async send(email: OutgoingEmail): Promise<SendOutcome> {
    const info = await this.transporter.sendMail({
      from: this.config.from,
      to: email.to,
      subject: email.subject,
      text: email.text,
      html: email.html,
      replyTo: email.replyTo ?? this.config.replyTo ?? undefined,
      // The transactional messages are one-per-event; a provider that groups them by
      // subject would fold a reset link into an older thread.
      headers: { 'X-Entity-Ref-ID': `${Date.now()}` },
    });
    return { status: 'sent', messageId: info.messageId };
  }

  async close(): Promise<void> {
    this.transporter.close();
  }
}

export function createEmailTransport(config: EmailConfig): EmailTransport {
  return config.provider ? new SmtpTransport(config.provider, config) : new UnconfiguredTransport();
}

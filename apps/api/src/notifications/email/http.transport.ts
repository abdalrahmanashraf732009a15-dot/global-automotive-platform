import type { EmailTransport, OutgoingEmail } from './email.types';

export interface HttpEmailConfig {
  url: string;
  apiKey: string;
  from: string;
  timeoutMs: number;
}

/**
 * Posts one message to a provider's JSON API. The body is the shape Resend and several
 * other providers accept ({ from, to, subject, text }); a provider with a different shape
 * gets its own class here, and nothing outside this directory changes.
 *
 * A non-2xx answer throws, so the caller sees a failed send instead of believing it worked.
 */
export class HttpEmailTransport implements EmailTransport {
  readonly kind = 'http' as const;

  constructor(private readonly cfg: HttpEmailConfig) {}

  async send(email: OutgoingEmail): Promise<void> {
    const res = await fetch(this.cfg.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.cfg.apiKey}`,
      },
      body: JSON.stringify({
        from: this.cfg.from,
        to: [email.to],
        subject: email.subject,
        text: email.text,
      }),
      signal: AbortSignal.timeout(this.cfg.timeoutMs),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`email provider answered ${res.status}: ${detail.slice(0, 300)}`);
    }
  }
}

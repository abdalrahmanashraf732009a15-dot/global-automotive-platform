import type { EmailTransport, OutgoingEmail } from './email.types';

export interface HttpEmailConfig {
  url: string;
  apiKey: string;
  from: string;
  timeoutMs: number;
}

/**
 * Posts one message to a provider's JSON API. The body is the shape several providers
 * accept ({ from, to, subject, text }); a provider with a different shape gets its own
 * class in this directory and nothing outside it changes.
 *
 * A non-2xx answer, a timeout or a network error throws, so the caller sees a failed send
 * instead of believing it worked. Nothing is retried here: the request path owns that
 * decision, and a reset link that was not sent is recoverable by asking again.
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

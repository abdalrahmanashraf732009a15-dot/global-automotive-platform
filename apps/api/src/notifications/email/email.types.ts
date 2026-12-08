/** One plain-text account email. There is no HTML body: the reset link travels as text. */
export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
}

/** 'outbox' writes a local file (development and tests). 'http' posts to a real provider. */
export type EmailTransportKind = 'outbox' | 'http';

/**
 * The seam the rest of the API depends on. Swapping the mail provider means writing one
 * class that implements this interface; no auth code changes.
 */
export interface EmailTransport {
  readonly kind: EmailTransportKind;
  send(email: OutgoingEmail): Promise<void>;
}

export const EMAIL_TRANSPORT = Symbol('EMAIL_TRANSPORT');

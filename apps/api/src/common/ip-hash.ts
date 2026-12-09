import { createHash } from 'node:crypto';

/**
 * An IP is kept only as a short hash: enough to correlate two events, not enough to
 * hold the address itself. Used by the audit log of admin actions and of a password reset.
 */
export function ipSha256(ip: string): string {
  return createHash('sha256').update(Buffer.from(ip)).digest('hex').slice(0, 32);
}

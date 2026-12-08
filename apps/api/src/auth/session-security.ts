import type { Pool, PoolClient } from 'pg';

/**
 * Session lifetime rules (owner decision, 2026-12-08, phase 1).
 *
 * - Ordinary sign-out (logout, an expired or rotated refresh token) revokes the refresh session
 *   only. The access token already issued stays valid until it expires, and it expires within
 *   ACCESS_TTL_CEILING_SECONDS, so the trace of an ordinary revocation lasts at most 15 minutes.
 * - A security event ends every session of the user at once: a password change, an admin
 *   revoking a user's sessions, a role change, and a refresh token being presented after it was
 *   already rotated (the sign of a stolen token). The refresh sessions are revoked and
 *   users.session_epoch is raised in the same statement list, and the auth guard refuses any
 *   access token whose epoch no longer matches, so the access tokens die with them.
 */
export const ACCESS_TTL_CEILING_SECONDS = 900;

export type Queryable = Pick<Pool | PoolClient, 'query'>;

/** Revokes every live refresh session of the user and invalidates every access token issued
 *  before now. Run it inside the transaction that made the security change. Returns the number
 *  of refresh sessions it revoked. */
export async function revokeSessionsNow(q: Queryable, userId: string): Promise<number> {
  const revoked = await q.query(
    'UPDATE auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
    [userId],
  );
  await q.query('UPDATE users SET session_epoch = session_epoch + 1 WHERE id = $1', [userId]);
  return revoked.rowCount ?? 0;
}

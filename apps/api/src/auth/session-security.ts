import type { PoolClient } from 'pg';

/** What a revocation did, so the caller can put the numbers in the audit row. */
export interface RevocationResult {
  /** Refresh sessions closed by this call. */
  sessionsRevoked: number;
  /** The account's epoch after the call: every access token below it is now refused. */
  epoch: number;
}

/**
 * Ends every session of one account, in the caller's transaction.
 *
 * Two halves, and both are needed:
 *
 *   * the refresh rows are closed, so no new access token can be minted from a token
 *     that leaked or was already in a browser;
 *   * `users.session_epoch` is raised, and the access token carries the epoch it was
 *     minted under (see auth.service.ts `accessFor`), so a token already issued stops
 *     working at once instead of living out its remaining minutes (jwt-auth.guard.ts
 *     compares the two on every authenticated request).
 *
 * This lives in its own module because a password reset is not the only caller that will
 * want it (a "sign out everywhere" control, an admin suspension). It takes the client
 * rather than the pool so it can run inside the transaction that changes the password:
 * a reset that revoked sessions but failed to change the password, or the reverse, would
 * be worse than either alone.
 */
export async function revokeSessionsNow(
  client: PoolClient,
  userId: string,
): Promise<RevocationResult> {
  const raised = await client.query<{ session_epoch: number }>(
    'UPDATE users SET session_epoch = session_epoch + 1, updated_at = now() WHERE id = $1 RETURNING session_epoch',
    [userId],
  );
  const revoked = await client.query(
    'UPDATE auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
    [userId],
  );
  return {
    sessionsRevoked: revoked.rowCount ?? 0,
    epoch: raised.rows[0]?.session_epoch ?? 0,
  };
}

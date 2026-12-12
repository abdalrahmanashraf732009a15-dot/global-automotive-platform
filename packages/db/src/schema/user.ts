import type { AccountStatus, UserRole } from './verification.js';

/**
 * `users` — the v1 account table, extended by 2026121201_0010 with display_name
 * and role. locale_code stays the locale field; v2 does not add a second one.
 *
 * role is a convenience column for the account type. The authoritative grants
 * are rows in user_roles, which is what the API checks.
 */
export type User = {
  id: string;
  email: string;
  password_hash: string | null;
  status: AccountStatus;
  email_verified_at: Date | null;
  locale_code: string | null;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
  display_name: string | null;
  role: UserRole;
};

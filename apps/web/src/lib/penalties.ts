/**
 * Penalties (user_penalties) as the web sees them.
 *
 * The API owns enforcement (apps/api/src/moderation): warn pre-moderates new
 * content, suspend/ban block posting and offer creation until expiry, a ban
 * may be permanent, and a revoked row stays as history. This module only
 * mirrors the wire shapes and the DTO rules so the admin form and the user's
 * own list can validate and label a penalty the same way the API does —
 * the API stays the authority and its answer is what the UI shows.
 */

export const PENALTY_LEVELS = ['warn', 'suspend', 'ban'] as const;
export type PenaltyLevel = (typeof PENALTY_LEVELS)[number];

/** Days until expiry when the moderator leaves the duration empty (API defaults). */
export const PENALTY_DEFAULT_DAYS: Record<PenaltyLevel, number | null> = {
  warn: 30,
  suspend: 7,
  ban: null,
};

export const PENALTY_STATUSES = ['active', 'expired', 'revoked', 'all'] as const;
export type PenaltyStatusFilter = (typeof PENALTY_STATUSES)[number];

export type PenaltyStatus = 'active' | 'scheduled' | 'expired' | 'revoked';

/** A penalty row from the admin list / issue / revoke endpoints. */
export interface AdminPenalty {
  id: string;
  user_id: string;
  level: PenaltyLevel;
  reason: string;
  issued_by: string;
  starts_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  revoked_by?: string | null;
  revoke_reason?: string | null;
  created_at: string;
  /** Only on the issue response: the escalation hint from the prior count. */
  suggestedLevel?: PenaltyLevel;
}

/** A penalty row from GET /moderation/me/penalties (the user's own list). */
export interface MyPenalty {
  id: string;
  level: PenaltyLevel;
  reason: string;
  starts_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
  created_at: string;
  active: boolean;
}

type PenaltyWindow = Pick<MyPenalty, 'starts_at' | 'expires_at' | 'revoked_at'>;

/** The display status of one penalty, mirroring the API's isPenaltyActive. */
export function penaltyStatus(p: PenaltyWindow, now: Date = new Date()): PenaltyStatus {
  if (p.revoked_at) return 'revoked';
  const t = now.getTime();
  if (new Date(p.starts_at).getTime() > t) return 'scheduled';
  if (p.expires_at !== null && new Date(p.expires_at).getTime() <= t) return 'expired';
  return 'active';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string): boolean => UUID.test(value.trim());

export interface IssuePenaltyForm {
  userId: string;
  level: string;
  reason: string;
  /** Raw field text; empty means the level default. */
  durationDays: string;
}

export interface CreatePenaltyPayload {
  userId: string;
  level: PenaltyLevel;
  reason: string;
  durationDays?: number;
}

export type IssuePenaltyError = 'userId' | 'level' | 'reason' | 'durationDays';

/**
 * Validate the issue form exactly as CreatePenaltyDto does (uuid, level enum,
 * reason 3–500, duration 1–3650 whole days) so a moderator is told before the
 * round trip; the API re-checks everything regardless.
 */
export function buildCreatePenaltyPayload(
  form: IssuePenaltyForm,
): { ok: true; payload: CreatePenaltyPayload } | { ok: false; error: IssuePenaltyError } {
  const userId = form.userId.trim();
  if (!isUuid(userId)) return { ok: false, error: 'userId' };
  if (!(PENALTY_LEVELS as readonly string[]).includes(form.level))
    return { ok: false, error: 'level' };
  const reason = form.reason.trim();
  if (reason.length < 3 || reason.length > 500) return { ok: false, error: 'reason' };
  const payload: CreatePenaltyPayload = { userId, level: form.level as PenaltyLevel, reason };
  const raw = form.durationDays.trim();
  if (raw !== '') {
    const days = Number(raw);
    if (!Number.isInteger(days) || days < 1 || days > 3650)
      return { ok: false, error: 'durationDays' };
    payload.durationDays = days;
  }
  return { ok: true, payload };
}

/**
 * How long an issue payload will actually run, for the confirmation step:
 * the typed duration, else the level default — `null` only for a ban with
 * no duration, which is permanent and must read that way before it is
 * confirmed, never after.
 */
export function penaltyEffectiveDays(payload: CreatePenaltyPayload): number | null {
  return payload.durationDays ?? PENALTY_DEFAULT_DAYS[payload.level];
}

/** A revoke reason follows RevokePenaltyDto: 3–500 characters. */
export const isValidRevokeReason = (reason: string): boolean => {
  const r = reason.trim();
  return r.length >= 3 && r.length <= 500;
};

/**
 * Map an API failure to the message key suffix the penalties UI renders.
 * 401/403 are the forbidden state, never a generic failure.
 */
export function penaltyErrorKey(status: number, code?: string): string {
  if (status === 401 || status === 403) return 'forbidden';
  switch (code) {
    case 'SELF_PENALTY':
      return 'selfPenalty';
    case 'USER_NOT_FOUND':
      return 'userNotFound';
    case 'PENALTY_NOT_FOUND':
      return 'penaltyNotFound';
    case 'INVALID_TRANSITION':
      return 'transition';
    default:
      return 'save';
  }
}

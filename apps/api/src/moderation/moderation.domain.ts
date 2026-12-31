/**
 * Pre-moderation mechanics: spam heuristics and penalty levels.
 *
 * Pure functions only - the service feeds them counts it read from the
 * database (recent posts, duplicates) and stores the verdict. A spam verdict
 * never deletes or rejects content: it holds it for a moderator (`held` for
 * community content, stricter review for offers, which are already reviewed
 * before publishing). Thresholds live here so they are unit-tested, not
 * buried in SQL.
 */

export const PENALTY_LEVELS = ['warn', 'suspend', 'ban'] as const;
export type PenaltyLevel = (typeof PENALTY_LEVELS)[number];

/** warn < suspend < ban; the strongest live penalty is the one enforced. */
/**
 * Report resolution (reviewer DTO decision): the moderator comment is
 * optional. The recorded resolution reason is the decision type itself
 * (`resolved`/`dismissed`); a comment, when written, is stored beside it
 * and shown in admin. Blank input is no comment, never an empty string.
 */
export function normalizeResolutionComment(
  comment?: string | null,
  legacyReason?: string | null,
): string | null {
  const text = (comment ?? legacyReason ?? '').trim();
  return text === '' ? null : text;
}

export const PENALTY_RANK: Record<PenaltyLevel, number> = { warn: 1, suspend: 2, ban: 3 };

export interface PenaltyRow {
  id: string;
  level: PenaltyLevel;
  reason: string;
  starts_at: string | Date;
  expires_at: string | Date | null;
  revoked_at: string | Date | null;
}

const time = (v: string | Date | null): number | null =>
  v === null ? null : new Date(v).getTime();

/** Live = started, not revoked, and not past its expiry (NULL expiry = permanent). */
export function isPenaltyActive(p: PenaltyRow, now: Date = new Date()): boolean {
  const t = now.getTime();
  if (p.revoked_at !== null) return false;
  const starts = time(p.starts_at);
  if (starts !== null && starts > t) return false;
  const expires = time(p.expires_at);
  return expires === null || expires > t;
}

/** The strongest live penalty, or null. Ties break toward the later expiry. */
export function strongestPenalty(
  penalties: PenaltyRow[],
  now: Date = new Date(),
): PenaltyRow | null {
  let best: PenaltyRow | null = null;
  for (const p of penalties) {
    if (!PENALTY_LEVELS.includes(p.level) || !isPenaltyActive(p, now)) continue;
    if (
      !best ||
      PENALTY_RANK[p.level] > PENALTY_RANK[best.level] ||
      (PENALTY_RANK[p.level] === PENALTY_RANK[best.level] &&
        (time(p.expires_at) ?? Infinity) > (time(best.expires_at) ?? Infinity))
    ) {
      best = p;
    }
  }
  return best;
}

/**
 * Default lifetimes when the moderator gives no duration: a warning
 * pre-moderates for 30 days, a suspension blocks for 7, a ban is permanent
 * unless a duration is given. A suspension always expires (schema enforces).
 */
export const PENALTY_DEFAULT_DAYS: Record<PenaltyLevel, number | null> = {
  warn: 30,
  suspend: 7,
  ban: null,
};

export function penaltyExpiry(
  level: PenaltyLevel,
  durationDays: number | undefined,
  now: Date = new Date(),
): Date | null {
  const days = durationDays ?? PENALTY_DEFAULT_DAYS[level];
  if (days === null) return null;
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

/** Escalation hint from prior penalty count: warn first, then suspend, then ban. */
export function suggestedPenaltyLevel(priorPenalties: number): PenaltyLevel {
  if (priorPenalties <= 0) return 'warn';
  if (priorPenalties === 1) return 'suspend';
  return 'ban';
}

// ---------------------------------------------------------------------------
// Spam heuristics
// ---------------------------------------------------------------------------

export type SpamReason =
  | 'many_links'
  | 'links'
  | 'link'
  | 'rapid_posting'
  | 'frequent_posting'
  | 'duplicate_content'
  | 'repeated_text'
  | 'warned_user';

export interface SpamInput {
  text: string;
  /** Items the same user created inside the rate window (posts+comments, or offers). */
  recentCount: number;
  /** Same normalized text already posted by this user inside the duplicate window. */
  duplicateCount: number;
  /** A live warn penalty pre-moderates everything until it expires. */
  warned?: boolean;
}

export interface SpamVerdict {
  score: number;
  reasons: SpamReason[];
  /** score >= SPAM_HOLD_THRESHOLD (or warned): hold for a moderator. */
  held: boolean;
  linkCount: number;
}

export const SPAM_HOLD_THRESHOLD = 50;
/** Rate window the service counts `recentCount` over. */
export const SPAM_RATE_WINDOW_MINUTES = 10;
/** Duplicate window the service counts `duplicateCount` over. */
export const SPAM_DUPLICATE_WINDOW_HOURS = 24;

// http(s)://…, www.… and bare domains with a path or a common TLD. Phone
// numbers and part numbers must not read as links, so a bare domain needs a
// letter TLD from the list (or any TLD when it carries a path).
const LINK_RE =
  /(?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|me|info|biz|shop|store|online|site|eg|sa|ae|kw|qa|ly|sd|tn|ma|dz|jo|lb|iq|ps|ye|om|bh)(?:\/[^\s<>"']*)?/gi;

export function countLinks(text: string): number {
  return text.match(LINK_RE)?.length ?? 0;
}

/**
 * Normal form for duplicate detection: case, Arabic letter variants,
 * diacritics/tatweel, punctuation and whitespace all fold away, so reposting
 * the same text with cosmetic changes still counts as a duplicate.
 */
export function normalizeForDuplicate(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/ـ/g, '')
    .replace(/[إأآا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** One token repeated to fill the text ("بيع بيع بيع …") is filler spam. */
function isRepeatedText(text: string): boolean {
  const tokens = normalizeForDuplicate(text).split(' ').filter(Boolean);
  if (tokens.length < 8) return false;
  const counts = new Map<string, number>();
  for (const t of tokens) counts.set(t, (counts.get(t) ?? 0) + 1);
  const top = Math.max(...counts.values());
  return top / tokens.length >= 0.5;
}

export function assessSpam(input: SpamInput): SpamVerdict {
  const reasons: SpamReason[] = [];
  let score = 0;

  const linkCount = countLinks(input.text);
  if (linkCount >= 3) {
    score += 60;
    reasons.push('many_links');
  } else if (linkCount === 2) {
    score += 40;
    reasons.push('links');
  } else if (linkCount === 1) {
    score += 20;
    reasons.push('link');
  }

  if (input.recentCount >= 5) {
    score += 60;
    reasons.push('rapid_posting');
  } else if (input.recentCount >= 3) {
    score += 35;
    reasons.push('frequent_posting');
  }

  if (input.duplicateCount >= 1) {
    score += 60;
    reasons.push('duplicate_content');
  }

  if (isRepeatedText(input.text)) {
    score += 30;
    reasons.push('repeated_text');
  }

  score = Math.min(score, 100);
  const held = score >= SPAM_HOLD_THRESHOLD || Boolean(input.warned);
  if (input.warned && score < SPAM_HOLD_THRESHOLD) reasons.push('warned_user');
  return { score, reasons, held, linkCount };
}

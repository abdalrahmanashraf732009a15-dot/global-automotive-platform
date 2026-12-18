/**
 * Who is allowed to make a row `verified` (order 073, decisions 2 and 3).
 *
 * `verified` means a person read the row and approved it. The database can prove the
 * approval went through `fn_approve_verified` — a reviewer, a date, a confidence and an
 * audit row — but it cannot tell a person from an inert system account, and that is the
 * question this module answers for the gate.
 *
 * ADR-0022 created one system actor, `system-bootstrap@vision.internal`, because the
 * site had no accounts and a picture cannot be displayed without an approved licence.
 * Order 073 keeps that exception and bounds it: the actor may approve **asset licences
 * and nothing else**. On every other table a row it approved is not verified, whatever
 * the audit row says.
 */

/** The inert bootstrap actor ADR-0022 created, and the only one there is. */
export const SYSTEM_BOOTSTRAP_EMAIL = 'system-bootstrap@vision.internal';

/**
 * The tables the bootstrap actor may approve. `asset_licenses` only: a licence is the
 * owner's own decision about a picture, and the display gate needs it. A catalogue row,
 * a configuration, a product or a fitment is a fact about the world, and a fact needs a
 * person who read the page.
 */
export const BOOTSTRAP_TABLES: readonly string[] = ['asset_licenses'];

export interface Verdict {
  allowed: boolean;
  reason: string;
}

/**
 * Whether a verified row on `table` approved by `reviewerEmail` is allowed to be
 * verified. `null` or empty means the row names no reviewer at all.
 */
export function verificationAllowed(
  table: string,
  reviewerEmail: string | null | undefined,
): Verdict {
  const email = (reviewerEmail ?? '').trim().toLowerCase();
  if (!email) {
    return {
      allowed: false,
      reason: `${table}: a verified row must name its reviewer (verified_by)`,
    };
  }
  if (email !== SYSTEM_BOOTSTRAP_EMAIL) {
    return { allowed: true, reason: `${table}: approved by a person` };
  }
  if (BOOTSTRAP_TABLES.includes(table)) {
    return {
      allowed: true,
      reason: `${table}: approved by the system bootstrap actor — the documented exception (ADR-0022)`,
    };
  }
  return {
    allowed: false,
    reason: `${table}: the system bootstrap actor may approve asset_licenses only (ADR-0022, order 073 decision 3)`,
  };
}

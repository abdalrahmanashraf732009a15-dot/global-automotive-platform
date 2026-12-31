/**
 * Part-offer reports (بلاغات عروض): the shared contract between the buyer
 * report form on a published offer and the admin review queue.
 *
 * The API owns the rules (apps/api moderation): a signed-in buyer reports a
 * published, unexpired offer from an approved dealer, never their own, with
 * one open report per reporter; an admin/moderator closes a report exactly
 * once as resolved or dismissed, optionally suspending the offer in the same
 * transaction when resolving. This module only mirrors the shapes so the two
 * screens cannot drift from each other — categories, reason bounds, error
 * codes and payload building live here and are unit-tested.
 */

/** Report categories, exactly as the API accepts them. */
export const OFFER_REPORT_CATEGORIES = [
  'scam',
  'wrong_part',
  'wrong_price',
  'unavailable',
  'abusive',
  'other',
] as const;
export type OfferReportCategory = (typeof OFFER_REPORT_CATEGORIES)[number];

export function isOfferReportCategory(value: unknown): value is OfferReportCategory {
  return (
    typeof value === 'string' && (OFFER_REPORT_CATEGORIES as readonly string[]).includes(value)
  );
}

/** Queue statuses an admin can filter by; a report starts `open`. */
export const OFFER_REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;
export type OfferReportStatus = (typeof OFFER_REPORT_STATUSES)[number];

/** Buyer reason bounds the API validates (CreateOfferReportDto). */
export const OFFER_REPORT_REASON_MIN = 3;
export const OFFER_REPORT_REASON_MAX = 500;

/** A reason is submittable once its trimmed length is inside the API bounds. */
export function isValidOfferReportReason(reason: string): boolean {
  const length = reason.trim().length;
  return length >= OFFER_REPORT_REASON_MIN && length <= OFFER_REPORT_REASON_MAX;
}

/** POST /part-offers/:id/report body, or null when the form is not submittable. */
export function buildOfferReportPayload(
  category: string,
  reason: string,
): { category: OfferReportCategory; reason: string } | null {
  if (!isOfferReportCategory(category) || !isValidOfferReportReason(reason)) return null;
  return { category, reason: reason.trim() };
}

/**
 * PATCH /admin/moderation/offer-reports/:id body, or null when not
 * submittable. Reviewer decision: the moderator comment is optional — a
 * blank comment sends no `comment` at all, and the recorded resolution
 * reason is the decision type. A written comment rides along trimmed and
 * is stored and shown in admin. `suspendOffer` only ever rides along with
 * `resolved` — the API ignores it on a dismissal, and sending it there
 * would promise an action that does not happen.
 */
export function buildResolveOfferReportPayload(
  action: 'resolved' | 'dismissed',
  comment: string,
  suspendOffer: boolean,
): { action: 'resolved' | 'dismissed'; comment?: string; suspendOffer?: boolean } | null {
  const text = comment.trim();
  if (text.length > OFFER_REPORT_REASON_MAX) return null;
  return {
    action,
    ...(text ? { comment: text } : {}),
    ...(action === 'resolved' && suspendOffer ? { suspendOffer: true } : {}),
  };
}

/**
 * Which buyer-facing message a failed report shows, as a key under
 * `partsMarket.report.errors`. The API distinguishes the cases a buyer can
 * act on: sign in first (401), their own offer (403 OWN_OFFER), an open
 * report already on file (409 OFFER_REPORT_EXISTS), and an offer that left
 * the published set between page load and submit (404). Everything else is
 * the generic retry message.
 */
export type OfferReportErrorKey =
  'login' | 'ownOffer' | 'alreadyReported' | 'offerGone' | 'generic';

export function offerReportErrorKey(status: number, code?: string | null): OfferReportErrorKey {
  if (status === 401) return 'login';
  if (code === 'OWN_OFFER' || status === 403) return 'ownOffer';
  if (code === 'OFFER_REPORT_EXISTS' || status === 409) return 'alreadyReported';
  if (status === 404) return 'offerGone';
  return 'generic';
}

/**
 * Which admin-facing message a failed resolve/dismiss shows, as a key under
 * `admin.moderation.offerReports.errors`. A report another moderator closed
 * first answers INVALID_TRANSITION; that is a refresh, not a failure.
 */
export type ResolveOfferReportErrorKey = 'transition' | 'notFound' | 'generic';

export function resolveOfferReportErrorKey(
  status: number,
  code?: string | null,
): ResolveOfferReportErrorKey {
  if (code === 'INVALID_TRANSITION') return 'transition';
  if (code === 'OFFER_REPORT_NOT_FOUND' || status === 404) return 'notFound';
  return 'generic';
}

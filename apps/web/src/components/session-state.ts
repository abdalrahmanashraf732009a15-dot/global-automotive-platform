'use client';

/**
 * One same-tab signal for "the session is gone", so every account surface
 * that loaded personal data on mount (profile, penalties, garage,
 * community viewer state) clears it the moment sign-out happens or a
 * request comes back 401 — router.refresh() alone never remounts those
 * client components, so without this their state stayed on screen after
 * sign-out.
 *
 * An explicit sign-out also deletes the community draft from
 * localStorage: the draft belongs to the account that wrote it and must
 * not be restored for whoever uses this browser next. A merely expired
 * session (401 on a write) keeps the draft, so signing back in can still
 * publish it.
 */
export const COMMUNITY_DRAFT_KEY = 'vision.community.draft.v1';

const SESSION_LOST_EVENT = 'vision:session-lost';
const SIGNED_OUT_EVENT = 'vision:signed-out';

export function announceSessionLost(): void {
  window.dispatchEvent(new Event(SESSION_LOST_EVENT));
}

export function announceSignedOut(): void {
  try {
    window.localStorage.removeItem(COMMUNITY_DRAFT_KEY);
  } catch {
    /* storage unavailable: nothing persisted to clear */
  }
  window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  announceSessionLost();
}

/** Subscribe to session loss (explicit sign-out included). Returns cleanup. */
export function onSessionLost(handler: () => void): () => void {
  window.addEventListener(SESSION_LOST_EVENT, handler);
  return () => window.removeEventListener(SESSION_LOST_EVENT, handler);
}

/** Subscribe to explicit sign-out only. Returns cleanup. */
export function onSignedOut(handler: () => void): () => void {
  window.addEventListener(SIGNED_OUT_EVENT, handler);
  return () => window.removeEventListener(SIGNED_OUT_EVENT, handler);
}

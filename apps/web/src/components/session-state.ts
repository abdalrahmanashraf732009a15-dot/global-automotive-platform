'use client';

/**
 * One signal for "the session is gone", so every account surface that
 * loaded personal data on mount (profile, penalties, garage, community
 * viewer state, admin queues) clears it the moment sign-out happens or a
 * request comes back 401 — router.refresh() alone never remounts those
 * client components, so without this their state stayed on screen after
 * sign-out.
 *
 * The signal also crosses tabs: a sign-out (or a 401) in one tab clears
 * the personal state still on screen in every other tab of this origin,
 * instead of leaving it visible until that tab happens to refetch.
 * BroadcastChannel carries it where available; a localStorage write (the
 * `storage` event fires in every tab except the writer) is the fallback
 * for browsers without it. Both transports carry the same nonce, so a
 * tab that receives the signal twice acts on it once, and the tab that
 * announced it never re-acts on its own echo.
 *
 * An explicit sign-out also deletes the community draft from
 * localStorage: the draft belongs to the account that wrote it and must
 * not be restored for whoever uses this browser next. A merely expired
 * session (401 on a write) keeps the draft, so signing back in can still
 * publish it. The stored draft is owner-bound (v2: {v, ownerId, text,
 * alt, savedAt} under the same key; a v1 draft with no owner is deleted
 * unread), and the feed only restores it after proving the session
 * belongs to that owner — so a session switch no longer has to delete
 * it blind: proof of a different owner deletes it, proof of the same
 * owner restores it, and no proof leaves it sealed and undisplayed.
 */
export const COMMUNITY_DRAFT_KEY = 'vision.community.draft.v1';

/* One Web Lock serialises every cookie-changing session call across tabs:
   refresh and logout must never race, or a refresh response landing after
   the logout response rewrites the cookies logout just cleared and the
   account reappears signed in after an explicit sign-out. The lock name
   is the one refresh has always used, so tabs on older code still
   serialise against it. Without Web Locks the call simply runs. */
export async function withSessionLock<T>(run: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && 'locks' in navigator) {
    return navigator.locks.request('gap-session-refresh', run) as Promise<T>;
  }
  return run();
}

const SESSION_LOST_EVENT = 'vision:session-lost';
const SIGNED_OUT_EVENT = 'vision:signed-out';
const SESSION_CHANGED_EVENT = 'vision:session-changed';
const CHANNEL_NAME = 'vision:session';
/* Only a type + nonce + timestamp ever lands here — no personal data. */
const STORAGE_SIGNAL_KEY = 'vision:session-signal';

type SignalType = 'session-lost' | 'signed-out' | 'session-changed';
type Signal = { type: SignalType; nonce: string };

let channel: BroadcastChannel | null = null;
let bridgeInstalled = false;
/* Nonces this tab already acted on (its own announcements included), so
   the BroadcastChannel + storage double delivery fires handlers once.
   Bounded: only the most recent few signals can still be in flight. */
const seenNonces: string[] = [];

function rememberNonce(nonce: string): boolean {
  if (seenNonces.includes(nonce)) return false;
  seenNonces.push(nonce);
  if (seenNonces.length > 16) seenNonces.splice(0, seenNonces.length - 16);
  return true;
}

function newNonce(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function isSignal(value: unknown): value is Signal {
  if (!value || typeof value !== 'object') return false;
  const signal = value as Partial<Signal>;
  return (
    (signal.type === 'session-lost' ||
      signal.type === 'signed-out' ||
      signal.type === 'session-changed') &&
    typeof signal.nonce === 'string'
  );
}

/** Fire the same-tab events for a signal, without re-broadcasting it. */
function dispatchLocal(type: SignalType): void {
  if (type === 'signed-out') {
    try {
      window.localStorage.removeItem(COMMUNITY_DRAFT_KEY);
    } catch {
      /* storage unavailable: nothing persisted to clear */
    }
    window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  }
  if (type === 'session-changed') {
    window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
  }
  /* A changed session clears personal surfaces exactly like a lost one:
     whatever account loaded them, it is not necessarily the account the
     session now belongs to, and acting on the old rows would act with
     the new session. */
  window.dispatchEvent(new Event(SESSION_LOST_EVENT));
}

/** Act on a signal that arrived from another tab, at most once. */
function receiveRemote(signal: Signal): void {
  if (!rememberNonce(signal.nonce)) return;
  /* A session switch does not delete the stored community draft here:
     it is owner-bound, and the feed re-proves the session before
     restoring it — a different proven owner deletes it there, the same
     owner gets it back, and until proof it stays sealed. */
  dispatchLocal(signal.type);
}

/**
 * Install the cross-tab listeners once per tab. Called by both the
 * announce and subscribe paths, so a tab that only ever listens (an
 * admin queue left open while sign-out happens elsewhere) still hears
 * it. No-ops during SSR, where there is no window to listen on.
 */
function ensureCrossTabBridge(): void {
  if (bridgeInstalled || typeof window === 'undefined') return;
  bridgeInstalled = true;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent) => {
        if (isSignal(event.data)) receiveRemote(event.data);
      };
    }
  } catch {
    channel = null;
  }
  try {
    window.addEventListener('storage', (event: StorageEvent) => {
      if (event.key !== STORAGE_SIGNAL_KEY || !event.newValue) return;
      try {
        const parsed: unknown = JSON.parse(event.newValue);
        if (isSignal(parsed)) receiveRemote(parsed);
      } catch {
        /* not one of our signals */
      }
    });
  } catch {
    /* storage events unavailable: BroadcastChannel still carries it */
  }
}

function announce(type: SignalType): void {
  if (typeof window === 'undefined') return;
  ensureCrossTabBridge();
  const signal: Signal = { type, nonce: newNonce() };
  /* Mark our own nonce seen first: if another channel object in this
     tab echoes it back, the handlers must not fire twice. */
  rememberNonce(signal.nonce);
  dispatchLocal(type);
  try {
    channel?.postMessage(signal);
  } catch {
    /* channel closed: the storage write below still reaches other tabs */
  }
  try {
    window.localStorage.setItem(STORAGE_SIGNAL_KEY, JSON.stringify({ ...signal, at: Date.now() }));
  } catch {
    /* storage unavailable: BroadcastChannel already carried it */
  }
}

export function announceSessionLost(): void {
  announce('session-lost');
}

export function announceSignedOut(): void {
  announce('signed-out');
}

/** A sign-in (or registration) just landed: every other surface/tab
    must drop the previous account's personal state before acting. */
export function announceSessionChanged(): void {
  announce('session-changed');
}

/** Subscribe to session loss (explicit sign-out included). Returns cleanup. */
export function onSessionLost(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  ensureCrossTabBridge();
  window.addEventListener(SESSION_LOST_EVENT, handler);
  return () => window.removeEventListener(SESSION_LOST_EVENT, handler);
}

/** Subscribe to explicit sign-out only. Returns cleanup. */
export function onSignedOut(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  ensureCrossTabBridge();
  window.addEventListener(SIGNED_OUT_EVENT, handler);
  return () => window.removeEventListener(SIGNED_OUT_EVENT, handler);
}

/** Subscribe to a sign-in landing in any tab. Returns cleanup. */
export function onSessionChanged(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  ensureCrossTabBridge();
  window.addEventListener(SESSION_CHANGED_EVENT, handler);
  return () => window.removeEventListener(SESSION_CHANGED_EVENT, handler);
}

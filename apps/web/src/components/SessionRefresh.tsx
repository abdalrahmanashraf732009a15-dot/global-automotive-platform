'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onSessionChanged, onSignedOut, withSessionLock } from './session-state';

/* Access tokens live 15 minutes and the refresh cookie only travels to
   /api/auth/*, so the browser must ask for renewal explicitly or the
   session silently dies at first expiry. Refresh at most every ten
   minutes per tab, serialised across tabs with a Web Lock so two tabs
   never present the same refresh token at once (reuse revokes the whole
   session family). Anonymous visitors get a cheap 401 and no API call. */
const KEY = 'gap-session-refreshed-at';
const INTERVAL_MS = 10 * 60 * 1000;
let inFlight: Promise<boolean> | null = null;

function refreshOnce(): Promise<boolean> {
  if (inFlight) return inFlight;
  const run = async () => {
    const res = await fetch('/api/auth/refresh', {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      cache: 'no-store',
    }).catch(() => null);
    /* The body is never read for content, but it must be consumed: an unread
       chunked response keeps its connection open indefinitely in Chrome, so
       the page never reaches network idle (which is what timed out every axe
       navigation) and each tab holds a socket for a 12-byte answer. */
    await res?.text().catch(() => '');
    if (res?.ok) {
      try {
        sessionStorage.setItem(KEY, String(Date.now()));
      } catch {
        /* private mode: the interval alone still renews */
      }
      return true;
    }
    return false;
  };
  inFlight = withSessionLock(run).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

function due(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY));
    return !last || Date.now() - last >= INTERVAL_MS;
  } catch {
    return true;
  }
}

export function SessionRefresh() {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    /* An explicit sign-out stops renewal until a sign-in lands: the timer
       must not keep presenting a dead session, and the cleared stamp
       means the next account renews on its own schedule. */
    let stopped = false;
    const offOut = onSignedOut(() => {
      stopped = true;
      try {
        sessionStorage.removeItem(KEY);
      } catch {
        /* private mode: the flag alone stops this tab */
      }
    });
    const offChanged = onSessionChanged(() => {
      stopped = false;
      try {
        sessionStorage.removeItem(KEY);
      } catch {
        /* as above */
      }
    });
    const maybeRefresh = async (rerender: boolean) => {
      if (stopped || !due()) return;
      const ok = await refreshOnce();
      /* A page rendered with an expired access token (admin, garage)
         re-renders once the renewed cookie exists. */
      if (ok && rerender && !cancelled) router.refresh();
    };
    void maybeRefresh(true);
    const timer = setInterval(() => void maybeRefresh(false), INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void maybeRefresh(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      offOut();
      offChanged();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [router]);
  return null;
}

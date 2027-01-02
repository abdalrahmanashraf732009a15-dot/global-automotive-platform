'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  announceSessionLost,
  announceSignedOut,
  onSessionLost,
  withSessionLock,
} from './session-state';

type State = 'loading' | 'signed-out' | 'signed-in' | 'error';

/**
 * The account page's real session actions. Signed-in state is learned from
 * the same same-origin probe the penalties card uses (401 = signed out);
 * signing out posts to the real /api/auth/logout, which clears the session
 * cookies. A failed probe offers a retry instead of guessing either way.
 */
export function AccountSessionActions({
  locale,
  labels,
  registrationOpen = false,
}: {
  locale: string;
  registrationOpen?: boolean;
  labels: {
    loading: string;
    signIn: string;
    signUp: string;
    signOut: string;
    signingOut: string;
    signOutFailed: string;
    myOffers: string;
    loadError: string;
    retry: string;
  };
}) {
  const router = useRouter();
  const [state, setState] = useState<State>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef<State>('loading');
  stateRef.current = state;
  /* Bumped whenever the session is lost (including this component's own
     sign-out): a probe already in flight then was answered for the old
     session, and its signed-in answer must not resurrect that state
     after the sign-out landed. */
  const sessionGen = useRef(0);
  /* Overlapping probes (focus/pageshow bursts) answer in their own
     order: only the newest probe may change state, so a slow old 401
     cannot sign out a session that just signed in. */
  const probeSeq = useRef(0);

  useEffect(
    () =>
      onSessionLost(() => {
        sessionGen.current++;
        setBusy(false);
        setError(null);
        setState('signed-out');
      }),
    [],
  );

  const probe = useCallback(async (quiet = false) => {
    const gen = sessionGen.current;
    const seq = ++probeSeq.current;
    if (!quiet) setState('loading');
    try {
      const res = await fetch('/api/moderation/me/penalties');
      if (gen !== sessionGen.current || seq !== probeSeq.current) return;
      if (res.status === 401) {
        /* A session that was signed in and no longer is: tell the rest
           of the page so profile/penalties clear their personal data.
           A first probe that simply finds nobody signed in announces
           nothing (and keeps any community draft). */
        if (stateRef.current === 'signed-in') announceSessionLost();
        return setState('signed-out');
      }
      /* A quiet recheck that fails to learn anything keeps the state
         it had (and its sign-out button); only a loud probe or a
         confirmed 401 changes it. */
      if (!res.ok && res.status !== 403) return quiet ? undefined : setState('error');
      setState('signed-in');
    } catch {
      if (!quiet && gen === sessionGen.current && seq === probeSeq.current) setState('error');
    }
  }, []);

  useEffect(() => {
    void probe();
  }, [probe]);

  /* Returning to the tab (or a bfcache restore) re-checks the session,
     so a sign-out in another tab or an expiry does not leave personal
     data on screen here. */
  useEffect(() => {
    const recheck = () => void probe(true);
    window.addEventListener('focus', recheck);
    window.addEventListener('pageshow', recheck);
    return () => {
      window.removeEventListener('focus', recheck);
      window.removeEventListener('pageshow', recheck);
    };
  }, [probe]);

  async function signOut() {
    const gen = sessionGen.current;
    /* Any probe still in flight predates this sign-out; invalidate it
       now so its answer cannot flip the state back to signed-in. */
    sessionGen.current++;
    setBusy(true);
    setError(null);
    try {
      /* Under the same lock as refresh: a renewal in another tab either
         lands first (and this logout then revokes its family) or waits
         and finds no session left to renew. */
      const res = await withSessionLock(() =>
        fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        }),
      );
      if (!res.ok) throw new Error('logout');
      setState('signed-out');
      /* Clear personal state everywhere on the page (profile, penalties)
         and delete the community draft; refresh alone remounts nothing. */
      announceSignedOut();
      router.refresh();
    } catch {
      /* Only report the failure if no session-loss clear landed while
         the logout was in flight (that clear already signed us out). */
      if (sessionGen.current === gen + 1) setError(labels.signOutFailed);
    } finally {
      setBusy(false);
    }
  }

  if (state === 'loading') {
    return (
      <p role="status" aria-busy="true">
        {labels.loading}
      </p>
    );
  }
  if (state === 'error') {
    return (
      <p role="alert">
        {labels.loadError}{' '}
        <button type="button" onClick={() => void probe()}>
          {labels.retry}
        </button>
      </p>
    );
  }
  if (state === 'signed-out') {
    return (
      <p>
        <Link className="btn primary" href={`/${locale}/sign-in?next=/${locale}/account`}>
          {labels.signIn}
        </Link>
        {registrationOpen ? (
          <>
            {' '}
            <Link className="btn ghost" href={`/${locale}/sign-up`}>
              {labels.signUp}
            </Link>
          </>
        ) : null}
      </p>
    );
  }
  return (
    <div>
      <p>
        <Link className="btn primary" href={`/${locale}/parts/my-offers`}>
          {labels.myOffers}
        </Link>{' '}
        <button type="button" className="btn ghost" disabled={busy} onClick={() => void signOut()}>
          {busy ? labels.signingOut : labels.signOut}
        </button>
      </p>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}

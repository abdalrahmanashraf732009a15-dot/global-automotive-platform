'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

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

  const probe = useCallback(async () => {
    setState('loading');
    try {
      const res = await fetch('/api/moderation/me/penalties');
      if (res.status === 401) return setState('signed-out');
      if (!res.ok && res.status !== 403) return setState('error');
      setState('signed-in');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => {
    void probe();
  }, [probe]);

  async function signOut() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!res.ok) throw new Error('logout');
      setState('signed-out');
      router.refresh();
    } catch {
      setError(labels.signOutFailed);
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
        <Link className="btn primary" href={`/${locale}/sign-in`}>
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

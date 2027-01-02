'use client';
import { useEffect, useState } from 'react';
import type { BuildComparison } from '@/lib/api';
import BuildCompare, { type BuildCompareLabels } from './BuildCompare';

type State =
  | { status: 'reading' }
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'done'; cmp: BuildComparison | null };

/**
 * Two saved builds side by side, from ?a= and ?b=.
 *
 * The ids are read here rather than on the server so the page prerenders, which is what
 * keeps its <title> and <meta name="description"> in <head> instead of streaming them
 * into <body> (see the comment on the studio page).
 *
 * The state before hydration is deliberately neutral: "reading", never "nothing to
 * compare". A visitor whose query string has not been looked at yet must not be told
 * there is nothing there - the empty state appears only once the query string has
 * actually been read and turned out to be missing a build.
 */
export default function CompareFromParams({
  labels,
}: {
  labels: BuildCompareLabels & { loading: string; loadError: string; retry: string };
}) {
  const [state, setState] = useState<State>({ status: 'reading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const a = params.get('a');
    const b = params.get('b');
    if (!a || !b) {
      setState({ status: 'none' });
      return;
    }
    setState({ status: 'loading' });
    let alive = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10000);
    fetch(`/api/builds/${encodeURIComponent(a)}/compare/${encodeURIComponent(b)}`, {
      signal: controller.signal,
    })
      .then((r) => {
        /* A refused/failed read is not «no differences»: 404 keeps the
           missing state, everything else is an honest error + retry. */
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(`compare ${r.status}`);
        return r.json() as Promise<BuildComparison>;
      })
      .then((cmp) => {
        if (alive) setState({ status: 'done', cmp });
      })
      .catch(() => {
        if (alive) setState({ status: 'error' });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      alive = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [attempt]);

  if (state.status === 'error') {
    return (
      <p className="note" role="alert" data-compare-state="error">
        {labels.loadError}{' '}
        <button type="button" onClick={() => setAttempt((n) => n + 1)}>
          {labels.retry}
        </button>
      </p>
    );
  }
  if (state.status === 'reading' || state.status === 'loading') {
    return (
      <p className="note" role="status" data-compare-state="loading">
        {labels.loading}
      </p>
    );
  }
  if (state.status === 'none') {
    return (
      <p className="note" data-compare-state="none">
        {labels.none}
      </p>
    );
  }
  return <BuildCompare cmp={state.cmp} labels={labels} />;
}

'use client';
import { useEffect, useState } from 'react';
import type { BuildComparison } from '@/lib/api';
import BuildCompare, { type BuildCompareLabels } from './BuildCompare';
import { track } from '@/lib/analytics';

type State =
  | { status: 'reading' }
  | { status: 'none' }
  | { status: 'loading' }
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
  labels: BuildCompareLabels & { loading: string };
}) {
  const [state, setState] = useState<State>({ status: 'reading' });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const a = params.get('a');
    const b = params.get('b');
    if (!a || !b) {
      setState({ status: 'none' });
      return;
    }
    setState({ status: 'loading' });
    // Phase K: a comparison was opened. Two builds, no vehicle id, nothing about who.
    track(
      'compare_started',
      { surface: 'studio_compare', vehicle_count: 2 },
      { once: `cmp:${a}:${b}` },
    );
    let alive = true;
    fetch(`/api/builds/${encodeURIComponent(a)}/compare/${encodeURIComponent(b)}`)
      .then((r) => (r.ok ? (r.json() as Promise<BuildComparison>) : null))
      .then((cmp) => {
        if (alive) setState({ status: 'done', cmp });
      })
      .catch(() => {
        if (alive) setState({ status: 'done', cmp: null });
      });
    return () => {
      alive = false;
    };
  }, []);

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

'use client';

import { useEffect } from 'react';
import { track } from '@/lib/analytics';
import { appliedFilters, searchText } from '@/lib/catalogue-events';

/**
 * Phase K, the catalogue half: one catalogue view per page load, one event per applied
 * filter, and one search event when the URL carries a query.
 *
 * The list is a server component driven by the URL, so this reads the same URL the page
 * was rendered from. It never sends the query text: only how long it was and how many
 * results it produced. Which filters count, and which values are safe to report, is
 * decided in lib/catalogue-events.ts.
 */
export default function TrackCatalogue({ resultCount }: { resultCount: number }) {
  useEffect(() => {
    const search = window.location.search;
    const applied = appliedFilters(search);
    const q = searchText(search);

    track(
      'catalog_view',
      { result_count: resultCount, filtered: q.length > 0 || applied.length > 0 },
      { once: 'catalog' },
    );

    if (q.length > 0) {
      // The text itself never leaves the page.
      track(
        'search_performed',
        { query_length: q.length, result_count: resultCount, surface: 'catalogue' },
        { once: 'search' },
      );
    }

    for (const { filter, value } of applied) {
      track('filter_applied', { filter, value }, { once: `f:${filter}:${value}` });
    }
  }, [resultCount]);

  return null;
}

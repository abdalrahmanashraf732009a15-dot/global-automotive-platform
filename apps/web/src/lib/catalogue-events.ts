/**
 * Phase K, the catalogue half: which filters a catalogue URL is actually carrying.
 *
 * The list page is a server component driven by the URL, so the browser half reads the
 * same URL the page was rendered from. Two rules keep the result honest:
 *
 * 1. Only catalogue vocabulary leaves the page. A value is reported only when it looks
 *    like a slug, so free text that reached a query parameter by hand can never ride
 *    along as a "filter".
 * 2. The form always serializes `sort`, and its default is `relevance`. A page nobody
 *    sorted must not look like the visitor chose a sort, so the default is not reported
 *    and does not count as "filtered".
 *
 * Field names here are the form's own (`bodyStyle`), mapped to the event vocabulary the
 * API accepts (`body_style`), so the two cannot drift apart silently.
 */

export type AppliedFilter = { filter: string; value: string };

/** The form's field name -> the filter name the event vocabulary accepts. */
export const FILTER_PARAMS: Record<string, string> = {
  make: 'make',
  market: 'market',
  fuel: 'fuel',
  transmission: 'transmission',
  bodyStyle: 'body_style',
  year: 'year',
  sort: 'sort',
};

/** The sort the form submits when the visitor has not chosen one. */
export const DEFAULT_SORT = 'relevance';

const SLUG = /^[a-z0-9][a-z0-9._-]{0,23}$/;

/** Every filter the URL carries, in vocabulary order, ready to report. */
export function appliedFilters(search: string): AppliedFilter[] {
  const params = new URLSearchParams(search);
  const out: AppliedFilter[] = [];
  for (const [param, filter] of Object.entries(FILTER_PARAMS)) {
    const raw = params.get(param);
    if (!raw) continue;
    const value = raw.toLowerCase();
    if (!SLUG.test(value)) continue;
    if (filter === 'sort' && value === DEFAULT_SORT) continue;
    out.push({ filter, value });
  }
  return out;
}

/** The search text a visitor typed, or '' when the URL carries none. Never sent as text. */
export function searchText(search: string): string {
  return new URLSearchParams(search).get('q') ?? '';
}

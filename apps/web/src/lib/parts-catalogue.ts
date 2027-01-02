import {
  ApiTimeoutError,
  getPart,
  listPartBrands,
  listPartCategories,
  listParts,
  type PartCategoryOption,
  type PartDetail,
  type PartFilterOption,
  type PartListResult,
} from './api';

/**
 * What the two parts pages read, and what they say when the API cannot answer.
 *
 * The pages are server components, so they ask the API from the server through
 * `./api` — the same client the catalogue pages use, with `apiBase()` carrying
 * the `/api/v1` prefix. There is no web route in between: a proxy added a second
 * place to get the address wrong, and the one that existed asked an unversioned
 * path the API does not serve (META-007 F01). Nothing here caches beyond the
 * page's own `revalidate`, and nothing here decides what a visitor may see: the
 * API carries the publication gate.
 *
 * A failed read is a state, not an exception thrown at the renderer: a page that
 * throws answers 500, and a 500 says nothing about which failure happened. The
 * loader returns `unavailable` with whether the request ran out of time, and the
 * page renders the site's own unavailable block — the same one the catalogue
 * page renders, in the visitor's language.
 */

export type PartsListLoad =
  | {
      state: 'ok';
      parts: PartListResult;
      brands: PartFilterOption[];
      categories: PartCategoryOption[];
    }
  | { state: 'unavailable'; timedOut: boolean };

export type PartLoad =
  | { state: 'ok'; part: PartDetail }
  | { state: 'notfound' }
  | { state: 'unavailable'; timedOut: boolean };

export async function loadParts(
  filters: { brand?: string; category?: string; take?: number; skip?: number } = {},
): Promise<PartsListLoad> {
  try {
    /* The list is the page; the filter facets only narrow it. A facet
       endpoint failing degrades the filters, never the whole list. */
    const [parts, brands, categories] = await Promise.all([
      listParts(filters),
      listPartBrands().catch(() => []),
      listPartCategories().catch(() => []),
    ]);
    return { state: 'ok', parts, brands, categories };
  } catch (error) {
    return { state: 'unavailable', timedOut: error instanceof ApiTimeoutError };
  }
}

export async function loadPart(slug: string): Promise<PartLoad> {
  try {
    const part = await getPart(slug);
    if (!part) return { state: 'notfound' };
    return { state: 'ok', part };
  } catch (error) {
    return { state: 'unavailable', timedOut: error instanceof ApiTimeoutError };
  }
}

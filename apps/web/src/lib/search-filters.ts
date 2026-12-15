/** The advanced search's URL state, as pure functions so it can be tested without
 *  a browser, a server or an API.
 *
 *  The filters live in the query string, which is what makes a search result a
 *  link a visitor can send, reload or bookmark: the page renders from the URL it
 *  was asked for, and every control on it is a plain form field, so the page works
 *  with JavaScript off.
 *
 *  Parsing is strict on purpose. A value that is not a shape the API accepts is
 *  dropped instead of passed on: an unknown order falls back to the catalogue
 *  order, a page below one is page one, and a brand that is not a lowercase slug
 *  is no brand at all. Nothing here invents a value the visitor did not give, and
 *  nothing here fills a gap the record does not carry.
 */

export const SEARCH_SORTS = [
  'make',
  'year-desc',
  'year-asc',
  'price-asc',
  'price-desc',
  'power-desc',
] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export interface SearchFilters {
  q: string;
  make: string;
  model: string;
  year: string;
  body: string;
  fuel: string;
  transmission: string;
  currency: string;
  priceMin: string;
  priceMax: string;
  sort: SearchSort;
  page: number;
}

/** Results per page. The catalogue grid prints six; a search answer is denser. */
export const PAGE_SIZE = 12;

export const EMPTY_SEARCH: SearchFilters = {
  q: '',
  make: '',
  model: '',
  year: '',
  body: '',
  fuel: '',
  transmission: '',
  currency: '',
  priceMin: '',
  priceMax: '',
  sort: 'make',
  page: 1,
};

/** How long a free-text query may be: the API's own limit for `q`. */
export const MAX_QUERY = 64;

const SLUG = /^[a-z0-9-]{1,64}$/;
const YEAR = /^(19|20)\d{2}$/;
const CURRENCY = /^[A-Z]{3}$/;
const AMOUNT = /^\d{1,9}$/;
const MAX_PAGE = 1000;

type Raw = Record<string, string | string[] | undefined>;

function text(value: string | string[] | undefined, max: number): string {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' ? first.trim().slice(0, max) : '';
}

function slug(value: string | string[] | undefined): string {
  const v = text(value, 64).toLowerCase();
  return SLUG.test(v) ? v : '';
}

function matching(value: string | string[] | undefined, pattern: RegExp, max: number): string {
  const v = text(value, max);
  return pattern.test(v) ? v : '';
}

/** The filters a URL asks for, with every unusable value dropped. */
export function parseSearchFilters(raw: Raw): SearchFilters {
  const sort = text(raw.sort, 16);
  const page = Number.parseInt(text(raw.page, 6), 10);
  const currency = matching(raw.currency, CURRENCY, 3);
  /* A price band is a band inside one currency: amounts are per market in their own
     money, so "40,000 to 90,000" means nothing until it says which money. The API
     refuses the band without a currency, and this drops it here for the same
     reason, so a hand-edited URL can never send the page to a 400. */
  const band = currency !== '';
  return {
    q: text(raw.q, MAX_QUERY),
    make: slug(raw.make),
    model: slug(raw.model),
    year: matching(raw.year, YEAR, 4),
    body: slug(raw.body),
    /* Fuel and transmission are free text in the records ("petrol", "manual",
       and for some manufacturers a whole phrase), so they are taken as the API
       takes them: trimmed, lowercased, at the API's own 32-character limit. */
    fuel: text(raw.fuel, 32).toLowerCase(),
    transmission: text(raw.transmission, 32).toLowerCase(),
    currency,
    priceMin: band ? matching(raw.priceMin, AMOUNT, 9) : '',
    priceMax: band ? matching(raw.priceMax, AMOUNT, 9) : '',
    sort: (SEARCH_SORTS as readonly string[]).includes(sort) ? (sort as SearchSort) : 'make',
    page: Number.isFinite(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1,
  };
}

/** The query string for these filters. Defaults are left out, so the plain URL
 *  stays plain and two links to the same answer read the same. */
export function toSearchParams(filters: SearchFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.make) params.set('make', filters.make);
  if (filters.model) params.set('model', filters.model);
  if (filters.year) params.set('year', filters.year);
  if (filters.body) params.set('body', filters.body);
  if (filters.fuel) params.set('fuel', filters.fuel);
  if (filters.transmission) params.set('transmission', filters.transmission);
  if (filters.currency) params.set('currency', filters.currency);
  if (filters.priceMin) params.set('priceMin', filters.priceMin);
  if (filters.priceMax) params.set('priceMax', filters.priceMax);
  if (filters.sort !== 'make') params.set('sort', filters.sort);
  if (filters.page > 1) params.set('page', String(filters.page));
  return params;
}

/** The page this search lives at. */
export function searchHref(locale: string, filters: SearchFilters): string {
  const qs = toSearchParams(filters).toString();
  return `/${locale}/search${qs ? `?${qs}` : ''}`;
}

/** The same search on another page, filters and order kept. */
export function pageHref(locale: string, filters: SearchFilters, page: number): string {
  return searchHref(locale, { ...filters, page });
}

/** True when the visitor asked for something, so an empty result means "nothing
 *  matched" rather than "nothing was asked". */
export function hasActiveFilters(filters: SearchFilters): boolean {
  return Boolean(
    filters.q ||
    filters.make ||
    filters.model ||
    filters.year ||
    filters.body ||
    filters.fuel ||
    filters.transmission ||
    filters.currency ||
    filters.priceMin ||
    filters.priceMax,
  );
}

/** What GET /vehicles is asked for. The page is one-based here and a skip count
 *  there, which is the only translation this layer makes. */
export interface VehicleQuery {
  q?: string;
  make?: string;
  model?: string;
  year?: number;
  body?: string;
  fuel?: string;
  transmission?: string;
  currency?: string;
  priceMin?: number;
  priceMax?: number;
  sort: SearchSort;
  take: number;
  skip: number;
}

export function apiQuery(filters: SearchFilters, take: number = PAGE_SIZE): VehicleQuery {
  const query: VehicleQuery = { sort: filters.sort, take, skip: (filters.page - 1) * take };
  if (filters.q) query.q = filters.q;
  if (filters.make) query.make = filters.make;
  if (filters.model) query.model = filters.model;
  if (filters.year) query.year = Number(filters.year);
  if (filters.body) query.body = filters.body;
  if (filters.fuel) query.fuel = filters.fuel;
  if (filters.transmission) query.transmission = filters.transmission;
  if (filters.currency) query.currency = filters.currency;
  /* The band travels with its currency or not at all: the API refuses it alone. */
  if (filters.currency) {
    if (filters.priceMin) query.priceMin = Number(filters.priceMin);
    if (filters.priceMax) query.priceMax = Number(filters.priceMax);
  }
  return query;
}

/** 1 2 3 4 … 12, with a zero standing for the gap. The catalogue's pager uses the
 *  same window, so both pages read the same way. */
export function pageWindow(current: number, pages: number): number[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const out = new Set<number>([1, pages, current, current - 1, current + 1]);
  const list = [...out].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const window: number[] = [];
  let previous = 0;
  for (const n of list) {
    if (previous && n - previous > 1) window.push(0);
    window.push(n);
    previous = n;
  }
  return window;
}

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
 *
 *  There is no price band, no currency and no price order (order 060 WP55/WP56).
 *  The catalogue publishes one market's records and no amount, so a band would have
 *  nothing to compare, a currency would have nothing to name, and an order by price
 *  would sort a column that is not there. A URL that still carries one of them is
 *  read and dropped here, so the page answers instead of failing.
 */

export const SEARCH_SORTS = ['make', 'year-desc', 'year-asc', 'power-desc', 'weight-asc'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

/** The catalogue page's category tabs, in the order the tabs show them, without
 *  "all": the same six values the API's `category` accepts, so a search link and
 *  a catalogue link name the same category the same way. */
export const SEARCH_CATEGORIES = [
  'sports',
  'suv',
  'electric',
  'luxury',
  'sporty',
  'hybrid',
] as const;
export type SearchCategory = (typeof SEARCH_CATEGORIES)[number];

/** The minimum-power choices the form offers for a catalogue whose strongest
 *  stated power is `maxPower`: every 50 hp up to the catalogue slider's own
 *  700 hp ceiling, and never a threshold no car reaches. No stated power, or a
 *  strongest car under the first step, offers nothing and the control hides. */
export function powerThresholds(maxPower: number | null): number[] {
  if (maxPower === null || !Number.isFinite(maxPower)) return [];
  const ceiling = Math.min(maxPower, 700);
  const thresholds: number[] = [];
  for (let power = 50; power <= ceiling; power += 50) thresholds.push(power);
  return thresholds;
}

export interface SearchFilters {
  q: string;
  make: string;
  model: string;
  /** Model-year window, '' for an open end. The catalogue page has always
   *  offered a range; search offered one exact year, so "2020 or newer" was
   *  unaskable here. A legacy `year=` link reads as both ends at that year. */
  yearFrom: string;
  yearTo: string;
  body: string;
  fuel: string;
  transmission: string;
  /** Drivetrain name as the record states it (FWD/RWD/AWD/4WD), one value like
   *  fuel; the API takes it repeatable as `drivetrainAny`. */
  drivetrain: string;
  /** Minimum seats, 0 for "not asked". A row stating no seats never matches. */
  minSeats: number;
  /** Exact doors, 0 for "not asked". A row stating no doors never matches. */
  doors: number;
  /** Minimum power in hp, 0 for "not asked", as the catalogue slider reads it. */
  minPower: number;
  /** One of the catalogue's category tabs, '' for "not asked". */
  category: SearchCategory | '';
  sort: SearchSort;
  page: number;
}

/** Results per page. The catalogue grid prints six; a search answer is denser. */
export const PAGE_SIZE = 12;

export const EMPTY_SEARCH: SearchFilters = {
  q: '',
  make: '',
  model: '',
  yearFrom: '',
  yearTo: '',
  body: '',
  fuel: '',
  transmission: '',
  drivetrain: '',
  minSeats: 0,
  doors: 0,
  minPower: 0,
  category: '',
  sort: 'make',
  page: 1,
};

/** How long a free-text query may be: the API's own limit for `q`. */
export const MAX_QUERY = 64;

const SLUG = /^[a-z0-9-]{1,64}$/;
const YEAR = /^(19|20)\d{2}$/;
const MAX_PAGE = 1000;

type Raw = Record<string, string | string[] | undefined>;

function text(value: string | string[] | undefined, max: number): string {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' ? first.trim().slice(0, max) : '';
}

function slug(value: string | string[] | undefined, max = 64): string {
  /* The whole value, not a truncated prefix of it: a body slug longer than the
     API's 32-character limit for `body` is dropped, not cut into a different
     slug the API would then refuse (or worse, answer). */
  const first = Array.isArray(value) ? value[0] : value;
  const v = typeof first === 'string' ? first.trim().toLowerCase() : '';
  return v.length <= max && SLUG.test(v) ? v : '';
}

/** A whole number as written, or NaN, matching the catalogue page's reading of
 *  the same fields. `parseInt` on a sliced prefix turned `doors=10` into one
 *  door and `minSeats=7abc` into seven seats. */
function integer(value: string | string[] | undefined): number {
  const first = Array.isArray(value) ? value[0] : value;
  const candidate = typeof first === 'string' ? first.trim() : '';
  return /^\d+$/.test(candidate) ? Number(candidate) : Number.NaN;
}

/** An exact-match value as the record states it, at the API's 32-character
 *  limit. Longer than that it cannot be a value the API can answer, so it is
 *  dropped rather than truncated into a different exact value. */
function exact(value: string | string[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value;
  const v = typeof first === 'string' ? first.trim().toLowerCase() : '';
  return v.length <= 32 ? v : '';
}

function matching(value: string | string[] | undefined, pattern: RegExp): string {
  /* The whole value, not a sliced prefix: `year=20255` used to slice to 2025
     and filter to a year the visitor did not write, matching the catalogue
     page's reading of its year bounds. */
  const first = Array.isArray(value) ? value[0] : value;
  const v = typeof first === 'string' ? first.trim() : '';
  return pattern.test(v) ? v : '';
}

/** A model option in the form carries its brand when the form sends no separate
 *  make: `dacia:duster`. A model slug is unique inside its brand since 0046, so the
 *  slug alone no longer names one model, and a colon cannot appear in a slug. */
export function modelValue(makeSlug: string, modelSlug: string): string {
  return `${makeSlug}:${modelSlug}`;
}

/** The filters a URL asks for, with every unusable value dropped. */
export function parseSearchFilters(raw: Raw): SearchFilters {
  const sort = text(raw.sort, 16);
  const page = integer(raw.page);
  /* `model=dacia:duster` is a model inside a brand; `model=duster` on its own stays
     what it always was, every brand's model with that slug. */
  const rawModel = text(raw.model, 140).toLowerCase();
  const parts = rawModel.includes(':') ? rawModel.split(':') : null;
  /* A pair is exactly two segments. `bmw:x5:extra` used to read as the pair
     `bmw:x5` and silently drop the rest; a value with a segment nobody can
     account for is unreadable, like the shapes below. */
  const pair = parts && parts.length === 2 ? parts : null;
  const unreadablePair = parts !== null && pair === null;
  /* `duster:` and `duster:Bad!` carry no model, so the whole value is dropped rather than
     read as a brand named "duster": the page answers with no model filter at all. That is
     the accepted behaviour — an unreadable value narrows nothing, and the visitor sees the
     full list instead of a wrong one. A brand in the pair that is not a slug is dropped
     too, and the model stays: it is still a lawful cross-brand filter. */
  const pairModel = pair ? (SLUG.test(pair[1] ?? '') ? pair[1] : '') : '';
  const pairMake = pair && pairModel && SLUG.test(pair[0]) ? pair[0] : '';
  const legacyYear = matching(raw.year, YEAR);
  const askedFrom = matching(raw.yearFrom, YEAR);
  const askedTo = matching(raw.yearTo, YEAR);
  /* Explicit bounds win over the legacy exact year; with neither bound, the
     legacy year is the whole window. A reversed window is read as the
     window, the catalogue page's rule for the same fields. */
  const [yearFrom, yearTo] =
    askedFrom || askedTo
      ? askedFrom && askedTo && askedFrom > askedTo
        ? [askedTo, askedFrom]
        : [askedFrom, askedTo]
      : [legacyYear, legacyYear];
  const seats = integer(raw.minSeats);
  const doors = integer(raw.doors);
  const power = integer(raw.minPower);
  const category = text(raw.category, 16);
  return {
    q: text(raw.q, MAX_QUERY),
    make: slug(raw.make) || pairMake,
    model: unreadablePair ? '' : pair ? pairModel : slug(rawModel),
    yearFrom,
    yearTo,
    /* `body` is exact on the API and capped at 32 characters there, unlike the
       64 a make or model slug may carry. */
    body: slug(raw.body, 32),
    /* Fuel and transmission are free text in the records ("petrol", "manual",
       and for some manufacturers a whole phrase), so they are taken as the API
       takes them: trimmed, lowercased, at the API's own 32-character limit. */
    fuel: exact(raw.fuel),
    transmission: exact(raw.transmission),
    drivetrain: exact(raw.drivetrain),
    /* The API's own bounds (minSeats 1-12, doors 1-8): outside them the value is
       dropped or clamped the way the catalogue page reads the same fields, so a
       hand-written link can never send the page to a 400. */
    minSeats: Number.isFinite(seats) && seats >= 1 ? Math.min(seats, 12) : 0,
    doors: Number.isFinite(doors) && doors >= 1 ? Math.min(doors, 8) : 0,
    /* The catalogue page's own reading of the same fields: power clamped to the
       API's 2000 hp bound, a category only when it is one of the six tabs. */
    minPower: Number.isFinite(power) && power > 0 ? Math.min(power, 2000) : 0,
    category: (SEARCH_CATEGORIES as readonly string[]).includes(category)
      ? (category as SearchCategory)
      : '',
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
  /* Equal ends are the old exact-year link, so they keep its spelling. */
  if (filters.yearFrom && filters.yearFrom === filters.yearTo) params.set('year', filters.yearFrom);
  else {
    if (filters.yearFrom) params.set('yearFrom', filters.yearFrom);
    if (filters.yearTo) params.set('yearTo', filters.yearTo);
  }
  if (filters.body) params.set('body', filters.body);
  if (filters.fuel) params.set('fuel', filters.fuel);
  if (filters.transmission) params.set('transmission', filters.transmission);
  if (filters.drivetrain) params.set('drivetrain', filters.drivetrain);
  if (filters.minSeats > 0) params.set('minSeats', String(filters.minSeats));
  if (filters.doors > 0) params.set('doors', String(filters.doors));
  if (filters.minPower > 0) params.set('minPower', String(filters.minPower));
  if (filters.category) params.set('category', filters.category);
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
    filters.yearFrom ||
    filters.yearTo ||
    filters.body ||
    filters.fuel ||
    filters.transmission ||
    filters.drivetrain ||
    filters.minSeats > 0 ||
    filters.doors > 0 ||
    filters.minPower > 0 ||
    filters.category,
  );
}

/** What GET /vehicles is asked for. The page is one-based here and a skip count
 *  there, which is the only translation this layer makes. */
export interface VehicleQuery {
  q?: string;
  make?: string;
  model?: string;
  yearFrom?: number;
  yearTo?: number;
  body?: string;
  fuel?: string;
  transmission?: string;
  drivetrainAny?: string[];
  minSeats?: number;
  doors?: number;
  minPower?: number;
  category?: string;
  sort: SearchSort;
  take: number;
  skip: number;
}

export function apiQuery(filters: SearchFilters, take: number = PAGE_SIZE): VehicleQuery {
  const query: VehicleQuery = { sort: filters.sort, take, skip: (filters.page - 1) * take };
  if (filters.q) query.q = filters.q;
  if (filters.make) query.make = filters.make;
  if (filters.model) query.model = filters.model;
  if (filters.yearFrom) query.yearFrom = Number(filters.yearFrom);
  if (filters.yearTo) query.yearTo = Number(filters.yearTo);
  if (filters.body) query.body = filters.body;
  if (filters.fuel) query.fuel = filters.fuel;
  if (filters.transmission) query.transmission = filters.transmission;
  if (filters.drivetrain) query.drivetrainAny = [filters.drivetrain];
  if (filters.minSeats > 0) query.minSeats = filters.minSeats;
  if (filters.doors > 0) query.doors = filters.doors;
  if (filters.minPower > 0) query.minPower = filters.minPower;
  if (filters.category) query.category = filters.category;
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

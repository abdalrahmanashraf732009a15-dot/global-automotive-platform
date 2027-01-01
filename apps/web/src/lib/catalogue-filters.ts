/**
 * The catalogue page's state, and the only place that reads it.
 *
 * The URL is the state: every filter, the order and the page live in it, so a
 * reload, a share and the Back button all answer the same thing. The page reads it
 * on the server and asks the API for one page; nothing here filters a list.
 *
 * Two things in this file are not obvious and are deliberate:
 *
 * - `body` in the URL is the hero's field, and it has always meant a *partial*
 *   body match. It is translated into the API's `bodyLike`, never into `body`,
 *   which is exact on the API and belongs to older callers.
 * - `make` is a slug, and an old link carries a lowercased display name instead.
 *   A slug that matches literally wins on its own, whatever the brand names are;
 *   with no slug match, exactly one brand may carry the lowercased name. Anything
 *   else answers with no results rather than with a wider catalogue.
 */
export const CATALOGUE_PAGE_SIZE = 6;

/** The highest page the page will ask for. `skip` is `(page - 1) * 6`, so the
 *  largest offset this can produce is 59,994. The API's own `skip` stays
 *  unbounded; the guard is here, on the only caller that multiplies. */
export const MAX_CATALOGUE_PAGE = 10_000;

/** How many values one key may carry. The page never sends more; the API refuses
 *  51. This is a guard against a runaway URL, not a limit on what the controls
 *  offer. */
export const MAX_VALUES_PER_KEY = 50;

const MAX_QUERY = 64;
const YEAR = /^(19|20)\d{2}$/;
const MODEL_SLUG = /^[a-z0-9-]{1,64}$/;

export const CATALOGUE_CATEGORIES = [
  'suv',
  'sports',
  'luxury',
  'electric',
  'sporty',
  'hybrid',
] as const;
export type CatalogueCategory = (typeof CATALOGUE_CATEGORIES)[number];

export const CATALOGUE_SORTS = [
  'make',
  'power-desc',
  'year-desc',
  'year-asc',
  'weight-asc',
] as const;
export type CatalogueSort = (typeof CATALOGUE_SORTS)[number];

/** The labels the control shows, and the order each one asks for. Every order
 *  the URL can carry has its own label: `year-asc` used to share the `year`
 *  label, so the control read "newest first" over a list sorted oldest first,
 *  and choosing that label silently flipped the order. The search page offers
 *  both year orders; the catalogue now names the same two the same way. */
export const CATALOGUE_SORT_LABELS = ['featured', 'power', 'year', 'yearOld', 'lightest'] as const;
export type CatalogueSortLabel = (typeof CATALOGUE_SORT_LABELS)[number];

export const SORT_FOR_LABEL: Record<CatalogueSortLabel, CatalogueSort> = {
  featured: 'make',
  power: 'power-desc',
  year: 'year-desc',
  yearOld: 'year-asc',
  lightest: 'weight-asc',
};

export const LABEL_FOR_SORT: Record<CatalogueSort, CatalogueSortLabel> = {
  make: 'featured',
  'power-desc': 'power',
  'year-desc': 'year',
  'year-asc': 'yearOld',
  'weight-asc': 'lightest',
};

export interface BrandOption {
  slug: string;
  name: string;
}

export interface CatalogueFilters {
  q: string;
  make: string;
  /** Model slug inside the chosen make (design 2.8). A slug is unique only
   *  within its brand since 0046, so this never travels without `make` from
   *  the controls; the API still accepts it alone for older callers. */
  model: string;
  bodyLike: string[];
  fuelAny: string[];
  transmissionAny: string[];
  drivetrainAny: string[];
  minSeats: number;
  doors: number;
  category: CatalogueCategory | '';
  yearFrom: string;
  yearTo: string;
  minPower: number;
  sort: CatalogueSort;
  page: number;
}

export const EMPTY_CATALOGUE_FILTERS: CatalogueFilters = {
  q: '',
  make: '',
  model: '',
  bodyLike: [],
  fuelAny: [],
  transmissionAny: [],
  drivetrainAny: [],
  minSeats: 0,
  doors: 0,
  category: '',
  yearFrom: '',
  yearTo: '',
  minPower: 0,
  sort: 'make',
  page: 1,
};

export type Raw = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

const all = (value: string | string[] | undefined): string[] =>
  Array.isArray(value) ? value : value ? [value] : [];

const text = (value: string | string[] | undefined, max: number): string =>
  first(value).trim().slice(0, max);

const year = (value: string | string[] | undefined): string => {
  /* The whole value, not its first four characters: `yearFrom=20255` used to
     slice to 2025 and filter to a year the visitor did not write, the same
     sliced-prefix reading the integer fields below already refuse. */
  const candidate = first(value).trim();
  return YEAR.test(candidate) ? candidate : '';
};

/** A whole number as written, or NaN. `parseInt` read a prefix, so `doors=10`
 *  sliced to one digit became a one-door filter and `minSeats=7abc` became
 *  seven seats: a value the visitor did not write, narrowing the list. The
 *  whole value must be digits; the caller clamps it to the API's bound, so a
 *  long run of digits clamps instead of truncating into a different number. */
const integer = (value: string | string[] | undefined): number => {
  const candidate = first(value).trim();
  return /^\d+$/.test(candidate) ? Number(candidate) : Number.NaN;
};

/** Trim, drop the empty, drop a duplicate that differs only in case, keep the
 *  order the visitor wrote, and stop at the cap. A value longer than the API's
 *  32-character limit for each of these keys is dropped rather than sent: sent,
 *  it earns a 400 and the page reports the whole catalogue unavailable over one
 *  unusable value in a hand-written link. */
export function valuesOf(raw: string[]): string[] {
  const seen = new Set<string>();
  const answer: string[] = [];
  for (const value of raw) {
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 32) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    answer.push(trimmed);
    if (answer.length === MAX_VALUES_PER_KEY) break;
  }
  return answer;
}

export interface MakeResolution {
  /** The slug to send, or '' when nothing is sent. */
  slug: string;
  /** True when the URL asked for a brand at all. */
  asked: boolean;
  /** False when the URL asked for a brand this catalogue cannot name. */
  resolved: boolean;
}

/** The value names a brand: by its slug, or by the lowercased display name an old
 *  link carries.
 *
 *  A slug that matches literally is the answer on its own. A value that names one
 *  brand exactly is not ambiguous because another brand happens to share its name,
 *  and refusing it would hide a catalogue the visitor asked for by name.
 *
 *  With no slug match, the value is read as an old display name: exactly one brand
 *  may carry it lowercased. Zero matches, or several brands carrying it with no
 *  slug among them, is unresolved: the page answers with no results, sends no
 *  `make`, and leaves the URL alone. */
export function resolveMake(value: string, brands: BrandOption[]): MakeResolution {
  if (!value) return { slug: '', asked: false, resolved: true };
  const slugMatch = brands.find((brand) => brand.slug === value);
  if (slugMatch) return { slug: slugMatch.slug, asked: true, resolved: true };
  const nameMatches = brands.filter((brand) => brand.name.toLowerCase() === value);
  const only = nameMatches.length === 1 ? nameMatches[0] : undefined;
  if (only) return { slug: only.slug, asked: true, resolved: true };
  return { slug: '', asked: true, resolved: false };
}

export interface ParsedCatalogue {
  filters: CatalogueFilters;
  make: MakeResolution;
}

/** Every unusable value is dropped, never guessed at. */
export function parseCatalogueFilters(raw: Raw, brands: BrandOption[]): ParsedCatalogue {
  /* Whole values, never sliced prefixes: a 65-character make used to truncate
     to a 64-character slug and resolve to that brand, and a 65-character model
     truncated into a valid slug the visitor did not write. An over-long make
     now simply names no brand (or, as an old display name, exactly the brand
     it spells), and an over-long model fails the slug shape and is dropped. */
  const makeValue = first(raw.make).trim();
  const make = resolveMake(makeValue, brands);

  /* The hero's `body` is one value and partial, exactly as it always was; the
     chips add to the same list. A repeated `body` still means its first value,
     so an old link cannot widen by accident. */
  const bodies = valuesOf([first(raw.body), ...all(raw.bodyLike)]);

  const modelValue = first(raw.model).trim().toLowerCase();
  const categoryValue = text(raw.category, 16);
  const sortValue = text(raw.sort, 16);
  const power = integer(raw.minPower);
  const seats = integer(raw.minSeats);
  const doors = integer(raw.doors);
  const pageValue = integer(raw.page);

  /* A reversed year range (from after to) is the visitor naming the same
     window backwards, not a request for zero cars: read it as the window. */
  const askedFrom = year(raw.yearFrom);
  const askedTo = year(raw.yearTo);
  const [yearFrom, yearTo] =
    askedFrom && askedTo && askedFrom > askedTo ? [askedTo, askedFrom] : [askedFrom, askedTo];

  return {
    filters: {
      q: text(raw.q, MAX_QUERY),
      make: make.slug,
      model: MODEL_SLUG.test(modelValue) ? modelValue : '',
      bodyLike: bodies,
      fuelAny: valuesOf(all(raw.fuelAny)),
      transmissionAny: valuesOf(all(raw.transmissionAny)),
      drivetrainAny: valuesOf(all(raw.drivetrainAny)),
      minSeats: Number.isFinite(seats) && seats >= 1 ? Math.min(seats, 12) : 0,
      doors: Number.isFinite(doors) && doors >= 1 ? Math.min(doors, 8) : 0,
      category: (CATALOGUE_CATEGORIES as readonly string[]).includes(categoryValue)
        ? (categoryValue as CatalogueCategory)
        : '',
      yearFrom,
      yearTo,
      minPower: Number.isFinite(power) && power > 0 ? Math.min(power, 2000) : 0,
      sort: (CATALOGUE_SORTS as readonly string[]).includes(sortValue)
        ? (sortValue as CatalogueSort)
        : 'make',
      page:
        Number.isFinite(pageValue) && pageValue >= 1 ? Math.min(pageValue, MAX_CATALOGUE_PAGE) : 1,
    },
    make,
  };
}

/** The power slider's ceiling for a chosen minimum: the rail's usual 700 hp,
 *  stretched to the next step when the URL asks for more (the parser accepts
 *  up to the API's 2000). A fixed 700 left a `minPower=1500` link with the
 *  thumb pinned at the end under a "1500+" label, and the first drag silently
 *  rewrote the filter to 700. */
export function powerSliderCeiling(minPower: number, facetMaxPower?: number | null): number {
  /* The catalogue's real maximum power is the ceiling when facets know
     it: a fixed 700 hid stronger cars from the slider and left a dead
     range when the catalogue topped out lower. */
  const facetCeiling =
    facetMaxPower != null && Number.isFinite(facetMaxPower) && facetMaxPower > 0
      ? Math.ceil(facetMaxPower / 10) * 10
      : 700;
  return Math.max(facetCeiling, Math.ceil(minPower / 10) * 10);
}

/** How many gearbox values the rail shows before it is expanded. */
export const GEARBOX_VISIBLE = 4;

/** The gearbox values the rail shows.
 *
 * The facets answer is the whole list, in the order the records give it: it is
 * never sorted, grouped or trimmed here. What this decides is what is *shown*:
 * the first four, plus any value the visitor has already chosen, so a choice can
 * never disappear behind a collapsed list. Expanding shows every value at once.
 * No value appears twice, and the order is always the facets' own.
 */
export function visibleGearboxes(all: string[], selected: string[], open: boolean): string[] {
  if (open || all.length <= GEARBOX_VISIBLE) return all;
  const head = all.slice(0, GEARBOX_VISIBLE);
  const chosen = all.filter((value) => selected.includes(value) && !head.includes(value));
  return [...head, ...chosen];
}

/** How many brands the rail shows before it is expanded. */
export const MAKES_VISIBLE = 6;

/** The brands the rail shows, by the gearbox rule above: the first six, plus
 *  the chosen brand when it sits past them, so a selection made from a shared
 *  link is never hidden behind the collapsed list with nothing on screen
 *  showing it as chosen. Expanding shows every brand; the order never moves. */
export function visibleMakes(all: BrandOption[], selected: string, open: boolean): BrandOption[] {
  if (open || all.length <= MAKES_VISIBLE) return all;
  const head = all.slice(0, MAKES_VISIBLE);
  const chosen = all.filter((brand) => brand.slug === selected && !head.includes(brand));
  return [...head, ...chosen];
}

/** A facet's options plus any chosen value the facet no longer lists, appended
 *  in the order the URL wrote them. The search page keeps an asked-for value
 *  visible as a fallback option; the catalogue rail does the same, so an
 *  active filter always has its control on screen to unchoose it from, even
 *  when the facet behind it comes back empty. A value the facet does list is
 *  never repeated, under whatever spelling the comparison folds. */
export function withSelectedValues<T>(
  options: readonly T[],
  selected: readonly T[],
  same: (a: T, b: T) => boolean = (a, b) => a === b,
): T[] {
  const answer = [...options];
  for (const value of selected) {
    if (!answer.some((option) => same(option, value))) answer.push(value);
  }
  return answer;
}

/** The query string for these filters. Defaults are left out, so two links to the
 *  same answer read the same, and `page` appears only after the first. */
export function toCatalogueParams(filters: CatalogueFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.make) params.set('make', filters.make);
  if (filters.model) params.set('model', filters.model);
  for (const value of filters.bodyLike) params.append('bodyLike', value);
  for (const value of filters.fuelAny) params.append('fuelAny', value);
  for (const value of filters.transmissionAny) params.append('transmissionAny', value);
  for (const value of filters.drivetrainAny) params.append('drivetrainAny', value);
  if (filters.minSeats > 0) params.set('minSeats', String(filters.minSeats));
  if (filters.doors > 0) params.set('doors', String(filters.doors));
  if (filters.category) params.set('category', filters.category);
  if (filters.yearFrom) params.set('yearFrom', filters.yearFrom);
  if (filters.yearTo) params.set('yearTo', filters.yearTo);
  if (filters.minPower > 0) params.set('minPower', String(filters.minPower));
  if (filters.sort !== 'make') params.set('sort', filters.sort);
  if (filters.page > 1) params.set('page', String(filters.page));
  return params;
}

/** The catalogue page this state lives at. */
export function catalogueHref(locale: string, filters: CatalogueFilters): string {
  const qs = toCatalogueParams(filters).toString();
  return `/${locale}/cars${qs ? `?${qs}` : ''}`;
}

/** The same state on another page. */
export function cataloguePageHref(locale: string, filters: CatalogueFilters, page: number): string {
  return catalogueHref(locale, { ...filters, page });
}

/** The catalogue address exactly as it was asked for, for the unavailable
 *  state's retry: the filters could not be parsed against facets that never
 *  arrived, so the raw query is carried over whole — repeated keys included —
 *  instead of retrying into the unfiltered catalogue and losing the visitor's
 *  search, the way the search page's retry already keeps its filters. */
export function catalogueRetryHref(locale: string, raw: Raw): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    for (const entry of Array.isArray(value) ? value : [value]) params.append(name, entry);
  }
  const qs = params.toString();
  return `/${locale}/cars${qs ? `?${qs}` : ''}`;
}

/** A change to one filter always returns to the first page: the previous page
 *  number belongs to a result set that no longer exists. */
export function withFilter(
  filters: CatalogueFilters,
  patch: Partial<Omit<CatalogueFilters, 'page'>>,
): CatalogueFilters {
  return { ...filters, ...patch, page: 1 };
}

/** True when the visitor asked for something, so an empty answer means "nothing
 *  matched" rather than "nothing was asked". */
export function hasActiveFilters(filters: CatalogueFilters): boolean {
  return Boolean(
    filters.q ||
    filters.make ||
    filters.model ||
    filters.bodyLike.length ||
    filters.fuelAny.length ||
    filters.transmissionAny.length ||
    filters.drivetrainAny.length ||
    filters.minSeats > 0 ||
    filters.doors > 0 ||
    filters.category ||
    filters.yearFrom ||
    filters.yearTo ||
    filters.minPower > 0,
  );
}

/** What GET /vehicles is asked for. The page is one-based here and a skip count
 *  there, which is the only translation this layer makes. */
export interface CatalogueQuery {
  q?: string;
  make?: string;
  model?: string;
  bodyLike?: string[];
  fuelAny?: string[];
  transmissionAny?: string[];
  drivetrainAny?: string[];
  minSeats?: number;
  doors?: number;
  category?: string;
  yearFrom?: number;
  yearTo?: number;
  minPower?: number;
  sort: CatalogueSort;
  take: number;
  skip: number;
  stableOrder: true;
}

export function apiQueryFor(
  filters: CatalogueFilters,
  take: number = CATALOGUE_PAGE_SIZE,
): CatalogueQuery {
  const query: CatalogueQuery = {
    sort: filters.sort,
    take,
    skip: (filters.page - 1) * take,
    stableOrder: true,
  };
  if (filters.q) query.q = filters.q;
  if (filters.make) query.make = filters.make;
  if (filters.model) query.model = filters.model;
  if (filters.bodyLike.length) query.bodyLike = filters.bodyLike;
  if (filters.fuelAny.length) query.fuelAny = filters.fuelAny;
  if (filters.transmissionAny.length) query.transmissionAny = filters.transmissionAny;
  if (filters.drivetrainAny.length) query.drivetrainAny = filters.drivetrainAny;
  if (filters.minSeats > 0) query.minSeats = filters.minSeats;
  if (filters.doors > 0) query.doors = filters.doors;
  if (filters.category) query.category = filters.category;
  if (filters.yearFrom) query.yearFrom = Number(filters.yearFrom);
  if (filters.yearTo) query.yearTo = Number(filters.yearTo);
  if (filters.minPower > 0) query.minPower = filters.minPower;
  return query;
}

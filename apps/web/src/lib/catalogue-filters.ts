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

/** The three labels the control shows, and the order each one asks for. */
export const CATALOGUE_SORT_LABELS = ['featured', 'power', 'year', 'lightest'] as const;
export type CatalogueSortLabel = (typeof CATALOGUE_SORT_LABELS)[number];

export const SORT_FOR_LABEL: Record<CatalogueSortLabel, CatalogueSort> = {
  featured: 'make',
  power: 'power-desc',
  year: 'year-desc',
  lightest: 'weight-asc',
};

export const LABEL_FOR_SORT: Record<CatalogueSort, CatalogueSortLabel> = {
  make: 'featured',
  'power-desc': 'power',
  'year-desc': 'year',
  'year-asc': 'year',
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
  const candidate = text(value, 4);
  return YEAR.test(candidate) ? candidate : '';
};

/** Trim, drop the empty, drop a duplicate that differs only in case, keep the
 *  order the visitor wrote, and stop at the cap. */
export function valuesOf(raw: string[]): string[] {
  const seen = new Set<string>();
  const answer: string[] = [];
  for (const value of raw) {
    const trimmed = value.trim();
    if (!trimmed) continue;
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
  const makeValue = text(raw.make, 64);
  const make = resolveMake(makeValue, brands);

  /* The hero's `body` is one value and partial, exactly as it always was; the
     chips add to the same list. A repeated `body` still means its first value,
     so an old link cannot widen by accident. */
  const bodies = valuesOf([first(raw.body), ...all(raw.bodyLike)]);

  const modelValue = text(raw.model, 64).toLowerCase();
  const categoryValue = text(raw.category, 16);
  const sortValue = text(raw.sort, 16);
  const power = Number.parseInt(text(raw.minPower, 5), 10);
  const seats = Number.parseInt(text(raw.minSeats, 2), 10);
  const doors = Number.parseInt(text(raw.doors, 1), 10);
  const pageValue = Number.parseInt(text(raw.page, 6), 10);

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

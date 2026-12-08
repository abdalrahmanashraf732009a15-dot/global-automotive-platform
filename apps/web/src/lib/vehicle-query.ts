/** The catalogue list query in one place: what the URL carries, what the API is sent, and what
 *  a page link looks like.
 *
 *  Every filter here is executed in SQL by the API. Nothing in this file filters a list it has
 *  already fetched: a page is not the catalogue, so a car that sits on page four has to be found
 *  by a query, not by a client-side pass over page one.
 */

export const FUELS = ['petrol', 'diesel', 'hybrid', 'electric'] as const;
export const TRANSMISSIONS = ['manual', 'automatic', 'cvt', 'dct'] as const;
export const SORTS = ['relevance', 'make', 'year_desc', 'year_asc'] as const;

export type Fuel = (typeof FUELS)[number];
export type Transmission = (typeof TRANSMISSIONS)[number];
export type Sort = (typeof SORTS)[number];

/** One page of cards. `take` and `skip` travel to the API so the page boundary is the API's. */
export const PAGE_SIZE = 12;

export type VehicleQuery = {
  q?: string;
  make?: string;
  market?: string;
  bodyStyle?: string;
  fuel?: Fuel;
  transmission?: Transmission;
  year?: number;
  sort?: Sort;
  take?: number;
  skip?: number;
};

type Raw = Record<string, string | string[] | undefined>;

const one = (value: string | string[] | undefined): string | undefined => {
  const text = Array.isArray(value) ? value[0] : value;
  const trimmed = text?.trim();
  return trimmed ? trimmed : undefined;
};

const pick = <T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined =>
  value !== undefined && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;

/**
 * Reads the URL into a query the API will accept. Anything the API would refuse becomes "no
 * filter" here instead of a 400: an unknown fuel, a year that is not four digits, a page that
 * is not a number. `fixed` pins a filter the route owns, so a market page cannot be talked into
 * showing another market's cars by editing the query string.
 */
export function parseVehicleQuery(raw: Raw, fixed: VehicleQuery = {}): VehicleQuery {
  const yearText = one(raw.year);
  const year = yearText !== undefined && /^\d{4}$/.test(yearText) ? Number(yearText) : undefined;
  const pageText = one(raw.page);
  const page = pageText !== undefined && /^\d+$/.test(pageText) ? Number(pageText) : 1;
  const take = fixed.take ?? PAGE_SIZE;
  return {
    q: one(raw.q),
    make: (one(raw.make) ?? fixed.make)?.toLowerCase(),
    market: (fixed.market ?? one(raw.market))?.toUpperCase(),
    bodyStyle: one(raw.bodyStyle) ?? fixed.bodyStyle,
    fuel: pick(one(raw.fuel), FUELS) ?? fixed.fuel,
    transmission: pick(one(raw.transmission), TRANSMISSIONS) ?? fixed.transmission,
    year: year !== undefined && year >= 1900 && year <= 2100 ? year : fixed.year,
    sort: pick(one(raw.sort), SORTS) ?? fixed.sort ?? 'relevance',
    take,
    skip: (Math.max(1, page) - 1) * take || undefined,
  };
}

/** The API's query string. Empty filters are omitted, so a bare list stays a bare list. */
export function buildVehicleSearchParams(query: VehicleQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.make) params.set('make', query.make);
  if (query.market) params.set('market', query.market);
  if (query.bodyStyle) params.set('bodyStyle', query.bodyStyle);
  if (query.fuel) params.set('fuel', query.fuel);
  if (query.transmission) params.set('transmission', query.transmission);
  if (query.year !== undefined) params.set('year', String(query.year));
  params.set('sort', query.sort ?? 'relevance');
  params.set('take', String(query.take ?? PAGE_SIZE));
  if (query.skip) params.set('skip', String(query.skip));
  return params.toString();
}

/** A link back to this list with one or more filters changed. */
export function vehicleHref(
  basePath: string,
  query: VehicleQuery,
  overrides: Partial<VehicleQuery> = {},
): string {
  const next = { ...query, ...overrides };
  const search = buildVehicleSearchParams(next);
  return search ? `${basePath}?${search}` : basePath;
}

export function currentPage(query: VehicleQuery): number {
  const take = query.take ?? PAGE_SIZE;
  return Math.floor((query.skip ?? 0) / take) + 1;
}

export function pageCount(total: number, take: number = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / Math.max(1, take)));
}

/** The same query on another page. Page 1 is written as no skip at all. */
export function withPage(query: VehicleQuery, page: number): VehicleQuery {
  const take = query.take ?? PAGE_SIZE;
  const skip = (Math.max(1, page) - 1) * take;
  return { ...query, skip: skip || undefined };
}

/** One entry of the sort control. `value` is what the form submits: the empty string means "the
 *  API's default order", which is relevance when there is a search and company name otherwise. */
export type SortChoice = { value: '' | Sort; labelKey: string };

/**
 * The sort options the control offers, with no two that lead to the same result.
 *
 * Without a search, relevance and "company A to Z" are the same order (the API ranks by relevance
 * only when there is text to rank), so the control offers company A to Z once and does not offer
 * "most relevant" at all. With a search, "most relevant" is the default and "company A to Z" is a
 * different order, so both are offered. The default option submits an empty value, so typing a
 * search into a form that was rendered without one still gets relevance, not a hard-coded sort.
 */
export function sortChoices(hasSearch: boolean): SortChoice[] {
  return hasSearch
    ? [
        { value: '', labelKey: 'sort_relevance' },
        { value: 'make', labelKey: 'sort_make' },
        { value: 'year_desc', labelKey: 'sort_year_desc' },
        { value: 'year_asc', labelKey: 'sort_year_asc' },
      ]
    : [
        { value: '', labelKey: 'sort_make' },
        { value: 'year_desc', labelKey: 'sort_year_desc' },
        { value: 'year_asc', labelKey: 'sort_year_asc' },
      ];
}

/** The option to show as selected for a query: its own sort when the control offers it, the
 *  default otherwise (sort=relevance on a page with no search is the default order). */
export function selectedSort(query: VehicleQuery): '' | Sort {
  const choices = sortChoices(Boolean(query.q));
  const sort = query.sort ?? 'relevance';
  return choices.some((c) => c.value === sort) && sort !== 'relevance' ? sort : '';
}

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

/** The URL a pager link points at. It carries the page number, which is what parseVehicleQuery
 *  reads back, so following it lands on that page instead of re-rendering page one. */
export function vehiclePageHref(basePath: string, query: VehicleQuery, page: number): string {
  const params = new URLSearchParams(buildVehicleSearchParams({ ...query, skip: undefined }));
  if (page > 1) params.set('page', String(page));
  return `${basePath}?${params.toString()}`;
}

export function currentPage(query: VehicleQuery): number {
  const take = query.take ?? PAGE_SIZE;
  return Math.floor((query.skip ?? 0) / take) + 1;
}

export function pageCount(total: number, take: number = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / Math.max(1, take)));
}

/** A page number past the last real page. The list answers this before it renders: the full
 *  count above an empty grid and a pager reading "Page 99 of 10" is a dead end, not a state of
 *  the catalogue. `total` is the API's total for the same query, so the last page here is the
 *  last page the API will actually fill. */
export function isPastEnd(query: VehicleQuery, total: number): boolean {
  return currentPage(query) > pageCount(total, query.take ?? PAGE_SIZE);
}

/** The sorts this list offers. The recorded decision for the catalogue is one alphabetical order,
 *  with relevance only while a search term is present: with no term the API's relevance order IS
 *  the make order (the same ORDER BY, in vehicles.service.ts), so a list without a query offers
 *  that one order and nothing else. A URL that asks for a year sort without a term keeps its own
 *  option, because dropping it would leave the control describing an order the list is not in. */
export function sortOptionsFor(query: VehicleQuery): readonly Sort[] {
  if (query.q) return SORTS;
  return query.sort === 'year_desc' || query.sort === 'year_asc'
    ? ['relevance', query.sort]
    : ['relevance'];
}

/** The facet value that means what the URL asked for, whatever case it was written in. The API
 *  canonicalises the value it filters on, so "suv" in a URL is the "SUV" option; without this
 *  the select would show no selection and the reader would think the filter had been dropped. */
export function selectedFacetValue(
  values: readonly string[],
  requested: string | undefined,
): string | undefined {
  if (!requested) return undefined;
  return values.find((v) => v.toLowerCase() === requested.toLowerCase()) ?? requested;
}

/** The same query on another page. Page 1 is written as no skip at all. */
export function withPage(query: VehicleQuery, page: number): VehicleQuery {
  const take = query.take ?? PAGE_SIZE;
  const skip = (Math.max(1, page) - 1) * take;
  return { ...query, skip: skip || undefined };
}

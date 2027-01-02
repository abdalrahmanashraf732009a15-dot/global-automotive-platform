import type { ServiceKey } from './workshops';

/**
 * The workshops directory's URL state.
 *
 * Every filter the directory offers — city, brand, search text, service
 * categories and page — lives in the query string, so a filtered view can be
 * shared and the back button returns to the previous filter set instead of
 * leaving the page. The inbound shape is the one the services page already
 * links with (`?service=<key>`); several services repeat the parameter.
 *
 * A value the directory does not know is never dropped silently: it comes
 * back in `invalid`, the browser shows it by name and matches nothing until
 * the visitor resets, instead of quietly presenting the whole directory as
 * if the filter had applied. A known service category that no published row
 * carries yet is a real filter, not an invalid one — it parses into
 * `services` and simply matches zero rows.
 */

export interface WorkshopFilters {
  city: string;
  brand: string;
  query: string;
  services: ServiceKey[];
  page: number;
}

export interface InvalidWorkshopFilter {
  field: 'service' | 'city' | 'brand';
  value: string;
}

export interface ParsedWorkshopFilters {
  filters: WorkshopFilters;
  invalid: InvalidWorkshopFilter[];
}

export const EMPTY_WORKSHOP_FILTERS: WorkshopFilters = {
  city: '',
  brand: '',
  query: '',
  services: [],
  page: 1,
};

const QUERY_MAX = 200;
const PAGE_MAX = 10_000;

function valuesOf(raw: string | string[] | undefined): string[] {
  if (raw === undefined) return [];
  return (Array.isArray(raw) ? raw : [raw])
    .flatMap((value) => value.split(','))
    .map((value) => value.trim())
    .filter(Boolean);
}

function firstOf(raw: string | string[] | undefined): string {
  return valuesOf(raw)[0] ?? '';
}

/**
 * Parse the query string against the values the directory can actually
 * offer: the full service taxonomy (a category with no rows yet still
 * parses, and matches none) and the cities/brands present in the data.
 */
export function parseWorkshopFilters(
  params: Record<string, string | string[] | undefined>,
  valid: {
    services: readonly ServiceKey[];
    cities: readonly string[];
    brands: readonly string[];
  },
): ParsedWorkshopFilters {
  const invalid: InvalidWorkshopFilter[] = [];

  const services: ServiceKey[] = [];
  for (const value of valuesOf(params.service)) {
    if ((valid.services as readonly string[]).includes(value)) {
      if (!services.includes(value as ServiceKey)) services.push(value as ServiceKey);
    } else if (!invalid.some((entry) => entry.field === 'service' && entry.value === value)) {
      invalid.push({ field: 'service', value });
    }
  }

  const city = firstOf(params.city);
  if (city && !valid.cities.includes(city)) invalid.push({ field: 'city', value: city });
  const brand = firstOf(params.brand);
  if (brand && !valid.brands.includes(brand)) invalid.push({ field: 'brand', value: brand });

  const rawPage = firstOf(params.page);
  const page = /^\d+$/.test(rawPage) ? Math.min(Math.max(1, Number(rawPage)), PAGE_MAX) : 1;

  return {
    filters: {
      city: invalid.some((entry) => entry.field === 'city') ? '' : city,
      brand: invalid.some((entry) => entry.field === 'brand') ? '' : brand,
      query: firstOf(params.q).slice(0, QUERY_MAX),
      services,
      page,
    },
    invalid,
  };
}

/**
 * The query string for a filter set, defaults omitted so the plain
 * directory keeps its plain address. Invalid values are written back as
 * they arrived: sharing or going back must reproduce the same notice, not
 * silently heal the link into a different result set.
 */
export function workshopFiltersQuery(
  filters: WorkshopFilters,
  invalid: readonly InvalidWorkshopFilter[] = [],
): string {
  const params = new URLSearchParams();
  const query = filters.query.trim();
  if (query) params.set('q', query);
  if (filters.city) params.set('city', filters.city);
  if (filters.brand) params.set('brand', filters.brand);
  for (const service of filters.services) params.append('service', service);
  for (const entry of invalid) params.append(entry.field, entry.value);
  if (filters.page > 1) params.set('page', String(filters.page));
  return params.toString();
}

/** The same parse, from a live `location.search` (back/forward navigation). */
export function parseWorkshopSearch(
  search: string,
  valid: {
    services: readonly ServiceKey[];
    cities: readonly string[];
    brands: readonly string[];
  },
): ParsedWorkshopFilters {
  const params: Record<string, string[]> = {};
  for (const [key, value] of new URLSearchParams(search)) {
    (params[key] ??= []).push(value);
  }
  return parseWorkshopFilters(params, valid);
}

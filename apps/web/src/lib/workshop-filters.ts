import { foldSearchText } from './search-fold';
import { canonicalCity, placeSearchTerms } from './workshop-place';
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
 *
 * The page parameter has one canonical spelling, the same on the server and
 * in the browser: absent for the first page, otherwise the plain decimal
 * page number with no leading zeros, sign, fraction or repeats, capped at
 * WORKSHOP_PAGE_MAX. Anything else (`page=1`, `page=002`, `page=-3`,
 * `page=2x`, `page=999999`) is rewritten to that spelling —
 * `canonicalWorkshopPageQuery` says how — instead of leaving an address
 * that disagrees with the page actually shown. A well-formed page past the
 * last one is left alone: the browser shows the last page for it, the same
 * recovery the catalogue, search and parts pages make, and the address
 * keeps what the visitor asked for.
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

/** The longest search text the address carries; the input stops there too,
    so a typed search and the shared link it produces read the same. */
export const WORKSHOP_QUERY_MAX = 200;

/** The pager's ceiling: a larger page number is this page, spelled so. */
export const WORKSHOP_PAGE_MAX = 10_000;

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
 * The page a raw `page` value means. Only a plain run of digits is a page:
 * a sign, a fraction, an exponent or a comma-joined pair is junk and means
 * the first page, not a page read part-way (`page=2x` is not page two).
 * Leading zeros read as the number they pad, zero and anything past the
 * ceiling clamp into range. The digit run is measured before it is
 * converted, so a page written with hundreds of digits clamps instead of
 * overflowing to a non-finite number. With the parameter repeated, the
 * first value is the one that counts, as with city and brand.
 */
export function normalizeWorkshopPage(raw: string | string[] | undefined): number {
  const value = (Array.isArray(raw) ? (raw[0] ?? '') : (raw ?? '')).trim();
  if (!/^\d+$/.test(value)) return 1;
  const digits = value.replace(/^0+/, '');
  if (!digits) return 1;
  if (digits.length > String(WORKSHOP_PAGE_MAX).length) return WORKSHOP_PAGE_MAX;
  return Math.min(Math.max(1, Number(digits)), WORKSHOP_PAGE_MAX);
}

/**
 * The query string with its `page` parameter spelled canonically, or null
 * when it already is. Only the page entries are touched: every other
 * parameter — a filter, an unknown value the notice names, a tracking
 * parameter the directory does not own — is carried over as it arrived, so
 * normalizing the address never changes the result set it describes. The
 * server redirects to this spelling and the browser replaces the address
 * with it, so both agree on the one address a view lives at.
 */
export function canonicalWorkshopPageQuery(
  input: string | URLSearchParams | Record<string, string | string[] | undefined>,
): string | null {
  const params =
    input instanceof URLSearchParams
      ? new URLSearchParams(input)
      : typeof input === 'string'
        ? new URLSearchParams(input)
        : (() => {
            const built = new URLSearchParams();
            for (const [key, value] of Object.entries(input)) {
              if (value === undefined) continue;
              for (const entry of Array.isArray(value) ? value : [value]) {
                built.append(key, entry);
              }
            }
            return built;
          })();
  const entries = params.getAll('page');
  if (!entries.length) return null;
  const page = normalizeWorkshopPage(entries);
  /* The first page is spelled by absence, so any entry meaning it — and
     any entry that is not exactly the canonical digits, or a repeat — is
     rewritten. A single entry already spelled so needs nothing, wherever
     in the query string it sits. */
  if (entries.length === 1 && page > 1 && entries[0] === String(page)) return null;
  params.delete('page');
  if (page > 1) params.set('page', String(page));
  return params.toString();
}

/* The brands' Arabic names, for a filter value written the way the
   Arabic page reads. Keyed by the Arabic name to the stored English
   brand, like the place table; a brand with no entry here still
   matches its stored spelling. */
const BRAND_BY_ARABIC_NAME: Record<string, string> = {
  تويوتا: 'Toyota',
  هيونداي: 'Hyundai',
  كيا: 'Kia',
  'إم جي': 'MG',
  ميتسوبيشي: 'Mitsubishi',
  'بي إم دبليو': 'BMW',
  شيفروليه: 'Chevrolet',
  رينو: 'Renault',
  نيسان: 'Nissan',
};

/** Every spelling a stored brand answers to: itself and its Arabic name. */
function brandSearchTerms(brand: string): string[] {
  const arabic = Object.entries(BRAND_BY_ARABIC_NAME)
    .filter(([, stored]) => stored === brand)
    .map(([name]) => name);
  return [brand, ...arabic];
}

/**
 * The directory value a written filter value means, or null when it means
 * none of them. A shared link is written by a person as often as by the
 * page: `city=القاهرة`, `city=cairo`, `city=القاهره`, `brand=toyota` and
 * `brand=تويوتا` all name values the directory offers, so they parse to
 * the stored spelling instead of being reported unknown and matching
 * nothing. Matching folds case and the Arabic letter variants
 * (همزة/ة/ى) the search fold already unifies, and a city also matches
 * through `canonicalCity`, so a locator spelling (`city=Qene`,
 * `city=قنا`) lands on the canonical value the filter groups by. City
 * and governorate stay distinct values throughout: طنطا never resolves
 * to الغربية. An exact stored spelling always wins over a folded one.
 */
function resolveFilterValue(
  written: string,
  valid: readonly string[],
  formsOf: (value: string) => string[],
): string | null {
  if (valid.includes(written)) return written;
  const folded = foldSearchText(written);
  if (!folded) return null;
  for (const value of valid) {
    if (formsOf(value).some((form) => foldSearchText(form) === folded)) return value;
  }
  return null;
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
    /* A category key typed by hand (`AC_COOLING`, `ac-cooling`) is the
       same category: case and the separator are not part of its name. */
    const key = value.toLowerCase().replace(/[\s-]+/g, '_');
    if ((valid.services as readonly string[]).includes(key)) {
      if (!services.includes(key as ServiceKey)) services.push(key as ServiceKey);
    } else if (!invalid.some((entry) => entry.field === 'service' && entry.value === value)) {
      invalid.push({ field: 'service', value });
    }
  }

  const writtenCity = firstOf(params.city);
  const city = writtenCity
    ? (resolveFilterValue(writtenCity, valid.cities, (value) => placeSearchTerms(value)) ??
      resolveFilterValue(canonicalCity(writtenCity) ?? writtenCity, valid.cities, (value) =>
        placeSearchTerms(value),
      ) ??
      '')
    : '';
  if (writtenCity && !city) invalid.push({ field: 'city', value: writtenCity });
  const writtenBrand = firstOf(params.brand);
  const brand = writtenBrand
    ? (resolveFilterValue(writtenBrand, valid.brands, brandSearchTerms) ?? '')
    : '';
  if (writtenBrand && !brand) invalid.push({ field: 'brand', value: writtenBrand });

  return {
    filters: {
      city: invalid.some((entry) => entry.field === 'city') ? '' : city,
      brand: invalid.some((entry) => entry.field === 'brand') ? '' : brand,
      query: firstOf(params.q).slice(0, WORKSHOP_QUERY_MAX),
      services,
      page: normalizeWorkshopPage(params.page),
    },
    invalid,
  };
}

/**
 * The query string for a filter set, defaults omitted so the plain
 * directory keeps its plain address. Invalid values are written back as
 * they arrived: sharing or going back must reproduce the same notice, not
 * silently heal the link into a different result set. The page and the
 * search text are written in the same canonical shape the parser reads,
 * so the address this produces parses back to the state that produced it.
 */
export function workshopFiltersQuery(
  filters: WorkshopFilters,
  invalid: readonly InvalidWorkshopFilter[] = [],
): string {
  const params = new URLSearchParams();
  const query = filters.query.trim().slice(0, WORKSHOP_QUERY_MAX);
  if (query) params.set('q', query);
  if (filters.city) params.set('city', filters.city);
  if (filters.brand) params.set('brand', filters.brand);
  for (const service of filters.services) params.append('service', service);
  for (const entry of invalid) params.append(entry.field, entry.value);
  const page = normalizeWorkshopPage(String(filters.page));
  if (page > 1) params.set('page', String(page));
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

/**
 * The parts page's URL state, parsed strictly like the catalogue's.
 *
 * The page carries two independent sections over one query string: the
 * published-parts catalogue (brand/category/page) and the offer search
 * (q/type/carBrand/carModel/year/city/condition). Every link the page draws
 * must keep both halves: the pager used to pass only `{ page }`, so turning
 * a page silently dropped the brand and category the visitor had chosen,
 * and a hand-written `brand=NGK!` or `page=2x` went to the API as written
 * and came back as the whole catalogue "unavailable" over one bad value.
 *
 * Parsing drops what the API would refuse (its DTOs' own shapes and limits)
 * instead of forwarding it, and reads numbers whole: `page=2x` is page one,
 * not page two.
 */

export interface PartsFilters {
  brand: string;
  category: string;
  page: number;
  q: string;
  type: string;
  carBrand: string;
  carModel: string;
  year: string;
  city: string;
  condition: '' | 'new' | 'used';
  offerPage: number;
}

export const EMPTY_PARTS_FILTERS: PartsFilters = {
  brand: '',
  category: '',
  page: 1,
  q: '',
  type: '',
  carBrand: '',
  carModel: '',
  year: '',
  city: '',
  condition: '',
  offerPage: 1,
};

/** The catalogue pager's ceiling, the same guard the cars catalogue uses. */
export const MAX_PARTS_PAGE = 10_000;

type Raw = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

/** A lowercase slug/code at the API's own limit, or '' — never truncated
 *  into a different slug the visitor did not write. */
function slug(value: string | string[] | undefined, max: number): string {
  const candidate = first(value).trim().toLowerCase();
  return candidate.length <= max && /^[a-z0-9-]+$/.test(candidate) ? candidate : '';
}

/** Free text trimmed to the API's limit for that field. */
function text(value: string | string[] | undefined, max: number): string {
  return first(value).trim().slice(0, max);
}

/** A page parameter read whole, like the workshops directory's: only a
 *  plain run of digits is a page, leading zeros read as the number they
 *  pad, and a digit run past the ceiling clamps instead of overflowing
 *  to a non-finite number that would silently mean page one. */
export function normalizePartsPage(raw: string | string[] | undefined): number {
  const value = first(raw).trim();
  if (!/^\d+$/.test(value)) return 1;
  const digits = value.replace(/^0+/, '');
  if (!digits) return 1;
  if (digits.length > String(MAX_PARTS_PAGE).length) return MAX_PARTS_PAGE;
  return Math.min(Math.max(1, Number(digits)), MAX_PARTS_PAGE);
}

/**
 * The query string with its `page` and `offerPage` parameters spelled
 * canonically, or null when they already are: absent for a first page,
 * otherwise the plain decimal number, no leading zeros, sign, fraction or
 * repeats, capped at MAX_PARTS_PAGE. Only those two entries are touched —
 * every filter and unknown parameter rides over as it arrived — so
 * normalizing the address never changes the result set it describes. The
 * page redirects to this spelling, the same recovery the workshops
 * directory makes, instead of leaving an address (`page=1`, `page=002`,
 * `offerPage=-3`) that disagrees with the page actually shown. A
 * well-formed page past the last one is left alone: the page recovers the
 * last page for it and the address keeps what the visitor asked for.
 */
export function canonicalPartsPageQuery(
  input: Record<string, string | string[] | undefined>,
): string | null {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    for (const entry of Array.isArray(value) ? value : [value]) params.append(key, entry);
  }
  let changed = false;
  for (const key of ['page', 'offerPage'] as const) {
    const entries = params.getAll(key);
    if (!entries.length) continue;
    const page = normalizePartsPage(entries);
    if (entries.length === 1 && page > 1 && entries[0] === String(page)) continue;
    changed = true;
    params.delete(key);
    if (page > 1) params.set(key, String(page));
  }
  return changed ? params.toString() : null;
}

export function parsePartsFilters(raw: Raw): PartsFilters {
  const yearValue = first(raw.year).trim();
  const yearNumber = /^\d+$/.test(yearValue) ? Number(yearValue) : Number.NaN;
  const condition = first(raw.condition).trim();
  return {
    brand: slug(raw.brand, 64),
    category: slug(raw.category, 60),
    page: normalizePartsPage(raw.page),
    q: text(raw.q, 200),
    type: text(raw.type, 60),
    carBrand: text(raw.carBrand, 120),
    carModel: text(raw.carModel, 160),
    /* The offer search's own year bounds (1950-2100), read whole. */
    year:
      Number.isFinite(yearNumber) && yearNumber >= 1950 && yearNumber <= 2100
        ? String(yearNumber)
        : '',
    city: text(raw.city, 120),
    condition: condition === 'new' || condition === 'used' ? condition : '',
    offerPage: normalizePartsPage(raw.offerPage),
  };
}

/** True when the offer search was asked for anything. */
export function hasOfferSearch(filters: PartsFilters): boolean {
  return Boolean(
    filters.q ||
    filters.type ||
    filters.carBrand ||
    filters.carModel ||
    filters.year ||
    filters.city ||
    filters.condition,
  );
}

/** The page's address for this state, with a patch applied. Defaults stay
 *  out, so two links to the same answer read the same; a brand/category
 *  change returns to the first page unless the patch names a page. */
export function partsHref(
  locale: string,
  filters: PartsFilters,
  patch: Partial<PartsFilters> = {},
): string {
  const next: PartsFilters = {
    ...filters,
    ...patch,
    page:
      patch.page ?? (patch.brand !== undefined || patch.category !== undefined ? 1 : filters.page),
    /* Changing any offer-search field returns to its first page. */
    offerPage:
      patch.offerPage ??
      (['q', 'type', 'carBrand', 'carModel', 'year', 'city', 'condition'].some(
        (key) => patch[key as keyof PartsFilters] !== undefined,
      )
        ? 1
        : filters.offerPage),
  };
  const params = new URLSearchParams();
  if (next.q) params.set('q', next.q);
  if (next.type) params.set('type', next.type);
  if (next.carBrand) params.set('carBrand', next.carBrand);
  if (next.carModel) params.set('carModel', next.carModel);
  if (next.year) params.set('year', next.year);
  if (next.city) params.set('city', next.city);
  if (next.condition) params.set('condition', next.condition);
  if (next.brand) params.set('brand', next.brand);
  if (next.category) params.set('category', next.category);
  if (next.page > 1) params.set('page', String(next.page));
  if (next.offerPage > 1) params.set('offerPage', String(next.offerPage));
  const qs = params.toString();
  return `/${locale}/parts${qs ? `?${qs}` : ''}`;
}

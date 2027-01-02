import raw from '@/data/workshops.json';
import { canonicalCity } from './workshop-place';

export { canonicalCity, phoneHref, placeLabel, placeSearchTerms } from './workshop-place';

/**
 * The workshop directory's records, mapped from the collected official locator
 * rows.
 *
 * Every row comes from a brand's own locator and carries the page it came from,
 * so a claim on the card can always be traced. Three things the collection does
 * not have, and the page therefore never draws: a rating, a review count, a
 * distance and a photograph. A workshop with no opening hours draws no hours
 * line, and one with no service function draws no tags rather than a
 * placeholder.
 */

export type ServiceKey =
  | 'mechanical_maintenance'
  | 'electrical_diagnostic'
  | 'performance_tuning'
  | 'exterior_styling'
  | 'tires_wheels_alignment'
  | 'protection_wraps_detailing'
  | 'ac_cooling';

export type Workshop = {
  id: string;
  name: string;
  nameAr: string | null;
  brand: string;
  operator: string | null;
  countryCode: string;
  city: string | null;
  district: string | null;
  street: string | null;
  phone: string | null;
  website: string | null;
  postalCode: string | null;
  lat: number | null;
  lng: number | null;
  services: ServiceKey[];
  /* Dealer functions the locator row itself states (parts counter, new-car
     sales, servicing): real row data, drawn only when stated true. */
  dealerServices: ('parts' | 'new_cars' | 'servicing')[];
  servicesStated: string[];
  hours: string | null;
  sourceUrl: string;
  sourceName: string;
  verifiedAt: string | null;
};

type RawRow = {
  name_en: string | null;
  name_ar: string | null;
  brand: string | null;
  operator: string | null;
  country_code: string | null;
  city: string | null;
  district: string | null;
  street: string | null;
  phone: string | null;
  website: string | null;
  postal_code: string | null;
  lat: number | null;
  lng: number | null;
  services: Record<string, boolean> | null;
  services_stated: string[] | null;
  hours: { summary?: string } | null;
  source_url: string;
  source_name: string;
  verified_at: string | null;
  extra?: { slug?: string; dealer_services?: Record<string, boolean> } | null;
};

/** A stable, readable detail-page slug from the row's own stated identity. */
function slugOf(row: RawRow, i: number): string {
  const base = [row.brand, row.name_en ?? row.name_ar, row.city]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `ws-${i}`;
}

function toWorkshop(row: RawRow, i: number): Workshop {
  const services = Object.entries(row.services ?? {})
    .filter(([, on]) => on)
    .map(([k]) => k as ServiceKey);
  return {
    id: row.extra?.slug ?? slugOf(row, i),
    name: row.name_en ?? row.name_ar ?? '',
    nameAr: row.name_ar,
    brand: row.brand ?? '',
    operator: row.operator,
    countryCode: row.country_code ?? '',
    city: canonicalCity(row.city),
    district: row.district,
    street: row.street,
    phone: row.phone,
    website: row.website,
    postalCode: row.postal_code,
    lat: typeof row.lat === 'number' ? row.lat : null,
    lng: typeof row.lng === 'number' ? row.lng : null,
    services,
    dealerServices: (['parts', 'new_cars', 'servicing'] as const).filter(
      (k) => row.extra?.dealer_services?.[k] === true,
    ),
    servicesStated: row.services_stated ?? [],
    hours: row.hours?.summary ?? null,
    sourceUrl: row.source_url,
    sourceName: row.source_name,
    verifiedAt: row.verified_at,
  };
}

export const WORKSHOPS: Workshop[] = (() => {
  const seen = new Map<string, number>();
  return (raw as unknown as RawRow[])
    .map(toWorkshop)
    .filter((w) => w.name && w.sourceUrl)
    .map((w) => {
      const n = (seen.get(w.id) ?? 0) + 1;
      seen.set(w.id, n);
      return n === 1 ? w : { ...w, id: `${w.id}-${n}` };
    });
})();

export function workshopById(id: string): Workshop | null {
  return WORKSHOPS.find((w) => w.id === id) ?? null;
}

/** Other workshops of the same brand first, then the same city; never itself. */
export function relatedWorkshops(workshop: Workshop, limit = 3): Workshop[] {
  const sameBrand = WORKSHOPS.filter((w) => w.id !== workshop.id && w.brand === workshop.brand);
  const sameCity = WORKSHOPS.filter(
    (w) => w.id !== workshop.id && w.brand !== workshop.brand && w.city && w.city === workshop.city,
  );
  return [...sameBrand, ...sameCity].slice(0, limit);
}

export const SERVICE_CATEGORIES: ServiceKey[] = [
  'mechanical_maintenance',
  'electrical_diagnostic',
  'performance_tuning',
  'exterior_styling',
  'tires_wheels_alignment',
  'protection_wraps_detailing',
  'ac_cooling',
];

/** Only the categories some row actually carries are offered as filters. */
export const PRESENT_SERVICES: ServiceKey[] = SERVICE_CATEGORIES.filter((s) =>
  WORKSHOPS.some((w) => w.services.includes(s)),
);

export const BRANDS: string[] = [...new Set(WORKSHOPS.map((w) => w.brand))].sort();

export function countriesOf(rows: Workshop[]): string[] {
  return [...new Set(rows.map((w) => w.countryCode).filter(Boolean))].sort();
}

export function citiesOf(rows: Workshop[]): string[] {
  return [...new Set(rows.map((w) => w.city).filter((c): c is string => Boolean(c)))].sort();
}

export const PAGE_SIZE = 6;

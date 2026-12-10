import raw from '@/data/workshops.json';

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
  country: string;
  city: string | null;
  district: string | null;
  street: string | null;
  phone: string | null;
  website: string | null;
  services: ServiceKey[];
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
  services: Record<string, boolean> | null;
  services_stated: string[] | null;
  hours: { summary?: string } | null;
  source_url: string;
  source_name: string;
  verified_at: string | null;
  extra?: { slug?: string } | null;
};

const COUNTRY_NAMES: Record<string, string> = { EG: 'Egypt' };

function toWorkshop(row: RawRow, i: number): Workshop {
  const services = Object.entries(row.services ?? {})
    .filter(([, on]) => on)
    .map(([k]) => k as ServiceKey);
  return {
    id: row.extra?.slug ?? `ws-${i}`,
    name: row.name_en ?? row.name_ar ?? '',
    nameAr: row.name_ar,
    brand: row.brand ?? '',
    operator: row.operator,
    countryCode: row.country_code ?? '',
    country: COUNTRY_NAMES[row.country_code ?? ''] ?? row.country_code ?? '',
    city: row.city,
    district: row.district,
    street: row.street,
    phone: row.phone,
    website: row.website,
    services,
    servicesStated: row.services_stated ?? [],
    hours: row.hours?.summary ?? null,
    sourceUrl: row.source_url,
    sourceName: row.source_name,
    verifiedAt: row.verified_at,
  };
}

export const WORKSHOPS: Workshop[] = (raw as RawRow[])
  .map(toWorkshop)
  .filter((w) => w.name && w.sourceUrl);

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
  return [...new Set(rows.map((w) => w.country))].sort();
}

export function citiesOf(rows: Workshop[]): string[] {
  return [...new Set(rows.map((w) => w.city).filter((c): c is string => Boolean(c)))].sort();
}

export const PAGE_SIZE = 6;

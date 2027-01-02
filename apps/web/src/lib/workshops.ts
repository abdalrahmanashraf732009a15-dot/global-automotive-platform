import raw from '@/data/workshops.json';
import { canonicalCity } from './workshop-place';
import { assignWorkshopIds, workshopIdAliases } from './workshop-slug';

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

function toWorkshop(row: RawRow, id: string): Workshop {
  const services = Object.entries(row.services ?? {})
    .filter(([, on]) => on)
    .map(([k]) => k as ServiceKey);
  return {
    id,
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

/* Ids come from the rows' stated identity (Arabic names keep their
   letters, the city is canonicalised, collisions take a hashed
   discriminator — see workshop-slug.ts), assigned over the published
   rows only, exactly the set the directory draws. */
const PUBLISHED_ROWS: { row: RawRow; position: number }[] = (raw as unknown as RawRow[])
  .map((row, position) => ({ row, position }))
  .filter(({ row }) => (row.name_en ?? row.name_ar) && row.source_url);

const WORKSHOP_IDS = assignWorkshopIds(PUBLISHED_ROWS.map(({ row }) => row));

export const WORKSHOPS: Workshop[] = PUBLISHED_ROWS.map(({ row }, i) =>
  toWorkshop(row, WORKSHOP_IDS[i]),
);

/** Ids minted by the previous slug, mapped to the current id of the same
    workshop, so links shared before the Arabic-aware slug still resolve. */
export const WORKSHOP_ID_ALIASES: ReadonlyMap<string, string> = workshopIdAliases(
  PUBLISHED_ROWS.map(({ row }) => row),
  WORKSHOP_IDS,
  PUBLISHED_ROWS.map(({ position }) => position),
);

export function workshopById(id: string): Workshop | null {
  /* An Arabic slug may arrive percent-encoded from a copied link. */
  let wanted = id;
  if (wanted.includes('%')) {
    try {
      wanted = decodeURIComponent(wanted);
    } catch {
      /* A malformed escape is simply an id nothing owns. */
    }
  }
  const current = WORKSHOPS.find((w) => w.id === wanted);
  if (current) return current;
  const aliased = WORKSHOP_ID_ALIASES.get(wanted);
  return aliased ? (WORKSHOPS.find((w) => w.id === aliased) ?? null) : null;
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

/**
 * How many published workshops carry each present category, counted from
 * the same WORKSHOPS/PRESENT_SERVICES the directory filters by — the
 * services page used to recount the raw collection file, which included
 * rows the directory never publishes and category keys outside the
 * taxonomy, so its counts could promise workshops the directory does not
 * show.
 */
export function serviceWorkshopCounts(): { key: ServiceKey; count: number }[] {
  return PRESENT_SERVICES.map((key) => ({
    key,
    count: WORKSHOPS.filter((w) => w.services.includes(key)).length,
  })).sort((a, b) => b.count - a.count);
}

export const BRANDS: string[] = [...new Set(WORKSHOPS.map((w) => w.brand))].sort();

export function countriesOf(rows: Workshop[]): string[] {
  return [...new Set(rows.map((w) => w.countryCode).filter(Boolean))].sort();
}

export function citiesOf(rows: Workshop[]): string[] {
  return [...new Set(rows.map((w) => w.city).filter((c): c is string => Boolean(c)))].sort();
}

export const PAGE_SIZE = 6;

/**
 * The workshop directory's records and the taxonomy its rail filters by.
 *
 * There are no workshop records yet: `WORKSHOPS` is empty on purpose, and the
 * page renders the reference's frame with an honest empty panel inside it
 * rather than a directory of invented names, ratings or distances. The shape
 * below is the one the records land in, so the page fills itself the day they
 * exist with no redesign: every field except the identity and the source is
 * optional, and a missing field is not drawn at all rather than printed as a
 * placeholder.
 *
 * `sourceUrl` and `sourceName` are required on every row: a workshop the site
 * cannot attribute is a workshop the site does not show.
 */

export type Certification =
  'vision_certified_elite' | 'authorized_independent' | 'dealer_affiliated' | 'verified';

export type ServiceCategory =
  | 'mechanical_maintenance'
  | 'electrical_diagnostic'
  | 'performance_tuning'
  | 'exterior_styling'
  | 'tires_wheels_alignment'
  | 'protection_wraps_detailing'
  | 'ac_cooling';

export type Specialty = 'supercars' | 'suvs' | 'ev' | 'classics' | 'all_makes';

export type OpeningHours = Record<string, { open: string; close: string } | null>;

export type Workshop = {
  id: string;
  slug: string;
  name: string;
  certification: Certification;
  services: ServiceCategory[];
  specialties: Specialty[];
  countryCode: string;
  country: string;
  city: string;
  district?: string | null;
  street?: string | null;
  postalCode?: string | null;
  lat?: number | null;
  lng?: number | null;
  phone?: string | null;
  website?: string | null;
  bookableOnline: boolean;
  bookingUrl?: string | null;
  mobileService: boolean;
  hours?: OpeningHours | null;
  /** Null when the source does not carry them: the card then shows no rating row. */
  rating?: number | null;
  reviewCount?: number | null;
  distanceKm?: number | null;
  nextSlot?: string | null;
  photoPath?: string | null;
  sourceUrl: string;
  sourceName: string;
  verifiedAt?: string | null;
};

/** The records. Empty until the official locators are collected. */
export const WORKSHOPS: Workshop[] = [];

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  'mechanical_maintenance',
  'electrical_diagnostic',
  'performance_tuning',
  'exterior_styling',
  'tires_wheels_alignment',
  'protection_wraps_detailing',
  'ac_cooling',
];

export const SPECIALTIES: Specialty[] = ['supercars', 'suvs', 'ev', 'classics', 'all_makes'];

export const CERTIFICATIONS: Certification[] = [
  'vision_certified_elite',
  'authorized_independent',
  'dealer_affiliated',
];

export const RADII_KM = [5, 15, 25, 50] as const;

export const PAGE_SIZE = 6;

export function countriesOf(rows: Workshop[]): string[] {
  return [...new Set(rows.map((w) => w.country))].sort();
}

export function citiesOf(rows: Workshop[], country: string): string[] {
  const scope = country ? rows.filter((w) => w.country === country) : rows;
  return [...new Set(scope.map((w) => w.city))].sort();
}

/**
 * Dealer types and pure approval helpers safe for client components.
 *
 * The collected dealers.json rows live in dealers.ts (server-side data);
 * importing that module from a client component would bundle every
 * unapproved row into the browser even though none may render or count.
 */
export type DealerKind = 'dealer' | 'service_centre' | 'both';
export type DealerService =
  'new_cars' | 'used_cars' | 'servicing' | 'parts' | 'test_drive' | 'finance';

export type Dealer = {
  id: string;
  name: string;
  nameAr: string | null;
  brand: string;
  group: string | null;
  kind: DealerKind;
  countryCode: string;
  city: string | null;
  district: string | null;
  street: string | null;
  phone: string | null;
  hours: string | null;
  services: DealerService[];
  brandsCarried: string[];
  sourceUrl: string;
  sourceName: string;
  verifiedAt: string | null;
  /** Explicit reviewer approval; absent/false means collected-only, unpublished. */
  approved: boolean;
};

/** The only rows the directory may render or count. Empty until approved. */
export function approvedDealers(dealers: Dealer[]): Dealer[] {
  return dealers.filter((d) => d.approved);
}

export const DEALER_KINDS: DealerKind[] = ['dealer', 'service_centre', 'both'];
export const DEALER_SERVICES: DealerService[] = [
  'new_cars',
  'used_cars',
  'servicing',
  'parts',
  'test_drive',
  'finance',
];
export const PAGE_SIZE = 6;

export function dealerBrands(dealers: Dealer[]): string[] {
  return [...new Set(approvedDealers(dealers).map((d) => d.brand))].sort();
}

export function dealerCities(dealers: Dealer[]): string[] {
  return [
    ...new Set(
      approvedDealers(dealers)
        .map((d) => d.city)
        .filter((c): c is string => Boolean(c)),
    ),
  ].sort();
}

import raw from '@/data/dealers.json';

/**
 * The dealer directory's records, mapped from the collected official locator
 * rows.
 *
 * Every row carries the page it came from. The collection has no rating, no
 * review count, no distance and no photograph, so the card draws none of them.
 * `phone` is the dealer's own number: where a row carries only a brand hotline
 * it sits in `extra.phone_published` and is deliberately not shown as the
 * dealer's phone.
 *
 * Approval gate (reviewer batch 2026-12-31): collected rows are NOT approved
 * dealers. `verified_at` only says the row was read from an official locator;
 * it is not an approval. A row becomes publishable only when a reviewer marks
 * it explicitly (`extra.approved: true` in dealers.json). Until then it must
 * neither render nor be counted, so flipping FEATURES.DEALERS on can never
 * re-publish an unapproved count such as «339 معرض في الدليل».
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
  /** The ISO code the row carries. The name a visitor reads comes from the
   *  message files (country.<code>), so an Arabic page is not given the English
   *  word for a country. */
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

type RawRow = {
  name_en: string | null;
  name_ar: string | null;
  brand: string | null;
  dealer_group: string | null;
  kind: string | null;
  country_code: string | null;
  city: string | null;
  district: string | null;
  street: string | null;
  phone: string | null;
  hours: { summary?: string } | null;
  services: Record<string, boolean> | null;
  brands_carried: string[] | null;
  source_url: string;
  source_name: string;
  verified_at: string | null;
  extra?: { slug?: string; approved?: boolean } | null;
};

const KINDS: DealerKind[] = ['dealer', 'service_centre', 'both'];

export const DEALERS: Dealer[] = (raw as RawRow[])
  .map((row, i) => ({
    id: row.extra?.slug ?? `dl-${i}`,
    name: row.name_en ?? row.name_ar ?? '',
    nameAr: row.name_ar,
    brand: row.brand ?? '',
    group: row.dealer_group,
    kind: (KINDS.includes(row.kind as DealerKind) ? row.kind : 'dealer') as DealerKind,
    countryCode: row.country_code ?? '',
    city: row.city,
    district: row.district,
    street: row.street,
    phone: row.phone,
    hours: row.hours?.summary ?? null,
    services: Object.entries(row.services ?? {})
      .filter(([, on]) => on)
      .map(([k]) => k as DealerService),
    brandsCarried: row.brands_carried ?? [],
    sourceUrl: row.source_url,
    sourceName: row.source_name,
    verifiedAt: row.verified_at,
    approved: row.extra?.approved === true,
  }))
  .filter((d) => d.name && d.sourceUrl);

/** The only rows the directory may render or count. Empty until approved. */
export function approvedDealers(dealers: Dealer[]): Dealer[] {
  return dealers.filter((d) => d.approved);
}

export const APPROVED_DEALERS: Dealer[] = approvedDealers(DEALERS);

export const DEALER_KINDS: DealerKind[] = ['dealer', 'service_centre', 'both'];
export const DEALER_BRANDS: string[] = [...new Set(APPROVED_DEALERS.map((d) => d.brand))].sort();
export const DEALER_SERVICES: DealerService[] = [
  'new_cars',
  'used_cars',
  'servicing',
  'parts',
  'test_drive',
  'finance',
];

export function dealerCities(): string[] {
  return [
    ...new Set(APPROVED_DEALERS.map((d) => d.city).filter((c): c is string => Boolean(c))),
  ].sort();
}

export const PAGE_SIZE = 6;

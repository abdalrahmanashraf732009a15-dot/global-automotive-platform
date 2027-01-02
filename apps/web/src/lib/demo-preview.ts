import { isProductionDeployment, type FlagEnv } from './surface-flags';

/**
 * Demo preview mode (owner direction, 2027-01-02): the dealer, market
 * and notification interfaces ready to judge before real dealers or
 * events exist, filled with a labelled sample — ten different sample
 * parts for every basic part type, filters working on the sample.
 *
 * Isolation, by construction:
 *   - Off by default. It opens only where the deployment explicitly
 *     sets VISION_DEMO_PREVIEW=open, and never on a production
 *     deployment, whatever the variable says — a copied variable
 *     cannot publish the sample.
 *   - The sample lives in this file only. Nothing is written to the
 *     database, the API is never called for it, and no real offer,
 *     dealer or notification is mixed into it: while the mode is on,
 *     the parts market reads the sample instead of the API, so a
 *     sample row can never sit beside a real one unlabelled.
 *   - Every surface that shows it carries the demo badge/banner, and
 *     sample rows carry no price, no phone and no trust claim.
 *   - Removing it is deleting this file and its call sites; turning
 *     it off is unsetting one variable. Nothing else depends on it.
 */
export function demoPreviewEnabled(env: FlagEnv = process.env): boolean {
  if ((env.VISION_DEMO_PREVIEW ?? '').trim().toLowerCase() !== 'open') return false;
  return !isProductionDeployment(env);
}

/** The 26 basic part types, mirroring the API's PART_TYPES codes. */
export const DEMO_PART_TYPE_CODES = [
  'spark-plug',
  'brake-pad',
  'brake-disc',
  'brake-shoe',
  'oil-filter',
  'air-filter',
  'cabin-filter',
  'fuel-filter',
  'shock-absorber',
  'battery',
  'alternator',
  'starter-motor',
  'water-pump',
  'fuel-pump',
  'timing-belt-kit',
  'clutch-kit',
  'radiator',
  'control-arm',
  'tie-rod-end',
  'wheel-bearing',
  'cv-joint',
  'ignition-coil',
  'lambda-sensor',
  'headlamp',
  'wiper-blade',
  'ac-compressor',
] as const;

export const DEMO_CITY_KEYS = [
  'demoCityCairo',
  'demoCityAlexandria',
  'demoCityGiza',
  'demoCityMansoura',
  'demoCityTanta',
] as const;

const DEMO_CARS: [string, string][] = [
  ['Toyota', 'Corolla'],
  ['Hyundai', 'Elantra'],
  ['Kia', 'Cerato'],
  ['Nissan', 'Sunny'],
  ['Chevrolet', 'Optra'],
  ['Mitsubishi', 'Lancer'],
  ['Renault', 'Logan'],
  ['MG', 'ZS'],
  ['BMW', '320i'],
  ['Skoda', 'Octavia'],
];

export interface DemoOffer {
  id: string;
  typeCode: string;
  /** 1..10 within its type. */
  variant: number;
  condition: 'new' | 'used';
  quantity: number;
  cityKey: (typeof DEMO_CITY_KEYS)[number];
  carBrand: string;
  carModel: string;
  yearFrom: number;
  yearTo: number;
  dealerIndex: number;
  delivery: boolean;
  pickup: boolean;
}

/** Ten different sample parts for every basic type: 26 × 10 = 260. */
export const DEMO_OFFERS: DemoOffer[] = DEMO_PART_TYPE_CODES.flatMap((typeCode, t) =>
  Array.from({ length: 10 }, (_, i) => {
    const [carBrand, carModel] = DEMO_CARS[(t + i) % DEMO_CARS.length];
    return {
      id: `demo-${typeCode}-${i + 1}`,
      typeCode,
      variant: i + 1,
      condition: i % 3 === 2 ? ('used' as const) : ('new' as const),
      quantity: (i % 5) + 1,
      cityKey: DEMO_CITY_KEYS[(t + i) % DEMO_CITY_KEYS.length],
      carBrand,
      carModel,
      yearFrom: 2012 + ((t + i) % 8),
      yearTo: 2019 + ((t + i) % 8),
      dealerIndex: ((t + i) % 6) + 1,
      delivery: i % 2 === 0,
      pickup: i % 2 === 1,
    };
  }),
);

export const DEMO_DEALER_COUNT = 6;

export interface DemoFilters {
  q?: string;
  type?: string;
  carBrand?: string;
  carModel?: string;
  year?: number;
  city?: string;
  condition?: string;
}

/**
 * The market filters, run over the sample exactly as the page asks:
 * type, condition, city (by its displayed name), car brand/model and
 * year range, and a free-text query matched against the type names
 * the caller passes in (both locales, so either spelling finds it).
 */
export function filterDemoOffers(
  filters: DemoFilters,
  typeNames: Record<string, string[]>,
  cityNames: Record<string, string>,
): DemoOffer[] {
  const fold = (s: string) => s.trim().toLowerCase();
  const q = fold(filters.q ?? '');
  return DEMO_OFFERS.filter((offer) => {
    if (filters.type && offer.typeCode !== filters.type) return false;
    if (filters.condition && offer.condition !== filters.condition) return false;
    if (filters.city && fold(cityNames[offer.cityKey] ?? '') !== fold(filters.city)) return false;
    if (filters.carBrand && fold(offer.carBrand) !== fold(filters.carBrand)) return false;
    if (filters.carModel && fold(offer.carModel) !== fold(filters.carModel)) return false;
    if (filters.year && (filters.year < offer.yearFrom || filters.year > offer.yearTo))
      return false;
    if (q) {
      const haystack = [
        ...(typeNames[offer.typeCode] ?? []),
        offer.carBrand,
        offer.carModel,
        cityNames[offer.cityKey] ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function demoOfferById(id: string): DemoOffer | null {
  return DEMO_OFFERS.find((offer) => offer.id === id) ?? null;
}

export function demoDealerOffers(dealerIndex: number): DemoOffer[] {
  return DEMO_OFFERS.filter((offer) => offer.dealerIndex === dealerIndex);
}

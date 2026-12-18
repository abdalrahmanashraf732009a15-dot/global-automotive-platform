/**
 * The Egyptian market's brand list, and the page each brand's models are read from.
 *
 * This is the order's 50-brand list (order 060, WP58.2) with one Egyptian source per brand:
 * the dealer or the manufacturer's Egyptian distributor, not an aggregator and not a
 * foreign configurator. A brand whose Egyptian presence has no official page is kept in the
 * list with `url: null` and a `note`, so the report can say brand by brand what could not be
 * sourced and why, instead of quietly shrinking the list.
 *
 * `url` is the page the model names are read from. Where a brand's range page lists the
 * models as headings it is the range page; where the range page is client-rendered and the
 * names only exist on per-model pages, `modelPages` lists those pages instead and the
 * scraper reads them one by one.
 *
 * `blocked` records a page this pipeline could not read and why. It is written by hand from
 * the run's own result, never assumed: an entry here means the fetch was tried and refused.
 */

export interface BrandSource {
  /** The brand as the order names it. */
  brand: string;
  /** The manufacturer the brand belongs to, for `manufacturers`/`brands`. */
  manufacturer: string;
  /** Where the brand is sold from; Egypt is the only market this catalogue covers. */
  market: 'EG';
  /** The range page the models are read from, or null when there is no official page. */
  url: string | null;
  /** Per-model pages, for sites whose range page does not print the model names. */
  modelPages?: string[];
  /** Why this brand has no readable page, when it has none. */
  note?: string;
}

export const EGYPT_BRANDS: BrandSource[] = [
  // Japanese (8)
  {
    brand: 'Toyota',
    manufacturer: 'Toyota',
    market: 'EG',
    url: 'https://toyota.com.eg/en/',
    // The range page is client-rendered; the model pages are enumerated from the site's own
    // sitemap (toyota.com.eg/sitemap), which is where these twelve urls come from.
    modelPages: [
      'https://toyota.com.eg/en/models/corolla',
      'https://toyota.com.eg/en/models/toyota-corolla-hybrid',
      'https://toyota.com.eg/en/models/toyota-camry',
      'https://toyota.com.eg/en/models/toyota-rav4',
      'https://toyota.com.eg/en/models/toyota-landcruiser-prado',
      'https://toyota.com.eg/en/models/toyota-fortuner',
      'https://toyota.com.eg/en/models/urban-cruiser',
      'https://toyota.com.eg/en/models/toyota-hilux',
      'https://toyota.com.eg/en/models/toyota-hiace',
      'https://toyota.com.eg/en/models/toyota-ace',
      'https://toyota.com.eg/en/models/toyota-coaster',
      'https://toyota.com.eg/en/models/toyota-b-z-4-x',
    ],
  },
  {
    brand: 'Honda',
    manufacturer: 'Honda',
    market: 'EG',
    url: 'https://hondaegypt.com.eg/',
    modelPages: [
      'https://hondaegypt.com.eg/cars/zr-v/23',
      'https://hondaegypt.com.eg/cars/crv/4',
      'https://hondaegypt.com.eg/cars/accord/28',
    ],
  },
  {
    brand: 'Nissan',
    manufacturer: 'Nissan',
    market: 'EG',
    url: 'https://en.nissan.com.eg/vehicles/new.html',
  },
  {
    brand: 'Mitsubishi',
    manufacturer: 'Mitsubishi',
    market: 'EG',
    url: 'https://www.mitsubishimotors-eg.com/en/cars',
  },
  {
    brand: 'Mazda',
    manufacturer: 'Mazda',
    market: 'EG',
    url: null,
    note: 'no Egyptian distributor page found: the only Mazda Egypt sites the search returned are used-car listings',
  },
  {
    brand: 'Suzuki',
    manufacturer: 'Suzuki',
    market: 'EG',
    url: 'https://suzukiegypt.net/passenger/',
  },
  { brand: 'Lexus', manufacturer: 'Toyota', market: 'EG', url: 'https://www.lexus.com.eg/en' },
  {
    brand: 'Infiniti',
    manufacturer: 'Nissan',
    market: 'EG',
    url: null,
    note: 'Infiniti publishes a Middle East site (infiniti-me.com) with no Egypt section; no Egyptian distributor page found',
  },

  // Korean (3)
  {
    brand: 'Hyundai',
    manufacturer: 'Hyundai',
    market: 'EG',
    url: 'https://hyundai-egypt.net/hyundai-models/',
  },
  { brand: 'Kia', manufacturer: 'Kia', market: 'EG', url: 'https://www.kia.com.eg/' },
  {
    brand: 'Genesis',
    manufacturer: 'Hyundai',
    market: 'EG',
    url: 'https://www.genesis.com/eg/en/main.html',
  },

  // European (15)
  {
    brand: 'BMW',
    manufacturer: 'BMW',
    market: 'EG',
    url: 'https://www.bmw-egypt.com/en/all-models.html',
  },
  {
    brand: 'Mercedes-Benz',
    manufacturer: 'Mercedes-Benz',
    market: 'EG',
    url: 'https://www.mercedes-benz.com.eg/en/passengercars/models.html',
    // The overview page is client-rendered; the body-type pages print the model names.
    modelPages: [
      'https://www.mercedes-benz.com.eg/en/passengercars/models/suv.html',
      'https://www.mercedes-benz.com.eg/en/passengercars/models/saloon.html',
    ],
  },
  {
    brand: 'Audi',
    manufacturer: 'Volkswagen Group',
    market: 'EG',
    url: 'https://www.audi-eg.com/en/models/',
  },
  {
    brand: 'Volkswagen',
    manufacturer: 'Volkswagen Group',
    market: 'EG',
    url: 'https://www.vw-eg.com/Volkswage-car-models/',
  },
  {
    brand: 'Porsche',
    manufacturer: 'Volkswagen Group',
    market: 'EG',
    url: 'https://www.porsche.com/middle-east/_egypt_/models/',
  },
  {
    brand: 'Peugeot',
    manufacturer: 'Stellantis',
    market: 'EG',
    url: 'https://www.peugeot-eg.com/en/help-me-choose/peugeot-range.html',
  },
  {
    brand: 'Renault',
    manufacturer: 'Renault Group',
    market: 'EG',
    url: 'https://www.renault.com.eg/',
  },
  {
    brand: 'Citroen',
    manufacturer: 'Stellantis',
    market: 'EG',
    url: 'https://www.citroen-eg.com/',
  },
  { brand: 'Fiat', manufacturer: 'Stellantis', market: 'EG', url: 'https://www.fiat.com.eg/en/' },
  {
    brand: 'Alfa Romeo',
    manufacturer: 'Stellantis',
    market: 'EG',
    url: 'https://www.alfaromeo.com.eg/',
  },
  {
    brand: 'Skoda',
    manufacturer: 'Volkswagen Group',
    market: 'EG',
    url: 'https://www.skoda-egypt.com/',
  },
  {
    brand: 'Seat',
    manufacturer: 'Volkswagen Group',
    market: 'EG',
    url: 'https://www.seat.eg/seat-cars/new-cars-vehicles',
  },
  {
    brand: 'Volvo',
    manufacturer: 'Geely Holding',
    market: 'EG',
    url: 'https://www.volvocars.com/en-eg/',
  },
  {
    brand: 'Jaguar',
    manufacturer: 'JLR',
    market: 'EG',
    url: 'https://www.jaguar-egypt.com/en/jaguar-range/overview',
  },
  {
    brand: 'Land Rover',
    manufacturer: 'JLR',
    market: 'EG',
    url: 'https://www.landrover-egypt.com/en/our-vehicles',
  },

  // American (8)
  {
    brand: 'Chevrolet',
    manufacturer: 'General Motors',
    market: 'EG',
    url: 'https://www.chevroletarabia.com/eg-en/cars.html',
  },
  { brand: 'Ford', manufacturer: 'Ford', market: 'EG', url: 'https://www.fordegypt.com/' },
  {
    brand: 'Cadillac',
    manufacturer: 'General Motors',
    market: 'EG',
    url: 'https://www.cadillacarabia.com/eg-en/',
  },
  { brand: 'Jeep', manufacturer: 'Stellantis', market: 'EG', url: 'https://www.jeep.com/eg/en/' },
  {
    brand: 'Dodge',
    manufacturer: 'Stellantis',
    market: 'EG',
    url: null,
    note: 'dodge.com.eg returned a stub with no model names; no Stellantis page lists a Dodge range for Egypt',
  },
  {
    brand: 'Chrysler',
    manufacturer: 'Stellantis',
    market: 'EG',
    url: null,
    note: 'the Chrysler Egypt page returned a stub with no model names; no Stellantis page lists a Chrysler range for Egypt',
  },
  {
    brand: 'GMC',
    manufacturer: 'General Motors',
    market: 'EG',
    url: null,
    note: 'gmc-eg.com is a mining company, not the vehicle brand; no GM page lists a GMC range for Egypt',
  },
  {
    brand: 'Tesla',
    manufacturer: 'Tesla',
    market: 'EG',
    url: null,
    note: 'Tesla publishes no Egyptian retail page; tesla-egypt.com is a third-party site, not the manufacturer',
  },

  // Chinese (16)
  {
    brand: 'Chery',
    manufacturer: 'Chery',
    market: 'EG',
    url: 'https://www.chery-eg.com/en/',
    modelPages: [
      'https://www.chery-eg.com/en/car/arrizo-5',
      'https://www.chery-eg.com/en/car/arrizo-6-gt',
      'https://www.chery-eg.com/en/car/arrizo-8',
      'https://www.chery-eg.com/en/car/tiggo-4-pro',
      'https://www.chery-eg.com/en/car/tiggo-7-pro-max',
      'https://www.chery-eg.com/en/car/tiggo-8',
    ],
  },
  { brand: 'Geely', manufacturer: 'Geely', market: 'EG', url: 'https://www.geely.com.eg/' },
  {
    brand: 'MG',
    manufacturer: 'SAIC',
    market: 'EG',
    url: 'https://www.mgmotor.com.eg/buying-guide/',
  },
  { brand: 'BYD', manufacturer: 'BYD', market: 'EG', url: 'https://www.byd-egypt.com/' },
  {
    brand: 'Great Wall',
    manufacturer: 'Great Wall Motor',
    market: 'EG',
    url: null,
    note: 'GB Auto publishes the Haval range at greatwall.eg and prints no separate Great Wall (GWM/Tank/Poer) range for Egypt',
  },
  {
    brand: 'Changan',
    manufacturer: 'Changan',
    market: 'EG',
    url: 'https://changan.com.eg/en/landing/',
  },
  {
    brand: 'GAC',
    manufacturer: 'GAC',
    market: 'EG',
    url: 'https://gacmotoreg.com/',
    modelPages: [
      'https://gacmotoreg.com/models/gs4-max',
      'https://gacmotoreg.com/models/emzoom',
      'https://gacmotoreg.com/models/empow',
    ],
  },
  { brand: 'JAC', manufacturer: 'JAC', market: 'EG', url: 'https://jac-egypt.com/' },
  { brand: 'Dongfeng', manufacturer: 'Dongfeng', market: 'EG', url: 'https://dongfeng-egypt.com/' },
  {
    brand: 'Haval',
    manufacturer: 'Great Wall Motor',
    market: 'EG',
    url: 'https://greatwall.eg/en/',
  },
  { brand: 'ZEEKR', manufacturer: 'Geely', market: 'EG', url: 'https://www.zeekrlife.com/en-eg/' },
  {
    brand: 'SOUEAST',
    manufacturer: 'Soueast',
    market: 'EG',
    url: 'https://www.soueast-egypt.com/',
  },
  { brand: 'OMODA', manufacturer: 'Chery', market: 'EG', url: 'https://omodajaecooeg.com/' },
  { brand: 'JAECOO', manufacturer: 'Chery', market: 'EG', url: 'https://omodajaecooeg.com/' },
  { brand: 'Exeed', manufacturer: 'Chery', market: 'EG', url: 'https://digital.exeedegypt.com/' },
  { brand: 'Hongqi', manufacturer: 'FAW', market: 'EG', url: 'https://hongqi-eg.com/en/home/' },
];

/** Brands the run reads beyond the order's 50, kept separate so the counts can say which is which. */
export const EXTRA_BRANDS: BrandSource[] = [
  { brand: 'KGM', manufacturer: 'KG Mobility', market: 'EG', url: 'https://www.kgmegypt.com/' },
  {
    brand: 'Jetour',
    manufacturer: 'Chery',
    market: 'EG',
    url: 'https://www.jetouregypt.com/',
    modelPages: [
      'https://jetouregypt.com/models/dashing/',
      'https://jetouregypt.com/models/x70/',
      'https://jetouregypt.com/models/x70plus/',
      'https://jetouregypt.com/models/x90plus/',
    ],
  },
  { brand: 'Forthing', manufacturer: 'Dongfeng', market: 'EG', url: 'https://forthing-egypt.com/' },
  { brand: 'Bestune', manufacturer: 'FAW', market: 'EG', url: 'https://www.bestune-egypt.com/' },
  { brand: 'BAIC', manufacturer: 'BAIC', market: 'EG', url: 'https://www.baic-egypt.com/' },
  {
    brand: 'SWM',
    manufacturer: 'Shineray',
    market: 'EG',
    url: 'https://shinerayegypt.com/?lang=en',
  },
  { brand: 'DFSK', manufacturer: 'Seres', market: 'EG', url: 'https://www.dfskegypt.com/models' },
  { brand: 'Kaiyi', manufacturer: 'Kaiyi', market: 'EG', url: 'https://kaiyimotorsegypt.com/' },
  { brand: 'XPeng', manufacturer: 'XPeng', market: 'EG', url: 'https://www.xpeng.com/region/eg' },
];

export const ALL_BRANDS: BrandSource[] = [...EGYPT_BRANDS, ...EXTRA_BRANDS];

export function sourceIdOf(brand: string): string {
  return `${brand
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}-eg`;
}

export function slugOf(value: string): string {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

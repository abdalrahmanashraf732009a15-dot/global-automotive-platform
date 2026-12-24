/** Egypt service catalog. These are sourced inputs in review, not reviewer-approved DB records. */
import {
  WP45B_BASELINE,
  WP45B_CITY_AR,
  WP45B_NAME_AR,
  WP45B_NAME_AR_REVIEW,
  WP45B_NEW,
  WP45B_OMITTED,
  WP45B_SOURCES,
} from './wp45b-data.js';

export type SourceType =
  'official_dealer' | 'operator_site' | 'google_maps' | 'official_facebook' | 'city_reference';
export interface CenterSource {
  title: string;
  url: string;
  type: SourceType;
  locatorUrl?: string;
}

export interface FieldEvidence {
  sourceKey: string;
  fetchedAt: string;
  quote: string;
}

export type MissingField = 'address' | 'phone' | 'city' | 'openingHours';
export type EvidenceField = keyof PageStatements;
export type HoursScope = 'service' | 'branch';

export interface CenterInput {
  sourceKey: string;
  name: string;
  nameAr: string | null;
  brand: string;
  market: string;
  city: string | null;
  /** The city as an Arabic page prints it. NULL when the page is in another language: a
   *  translation is not a reading, so this is never filled from `city`. */
  cityAr?: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  /** The day this row's page was read, when it is not the package's `SOURCE_FETCHED_AT`.
   *  WP45b read four more pages on 17 Dec 2026 and left the 16 Dec rows dated as they were. */
  fetchedAt?: string;
  note: string;
  /** What the cited page said for each field this row fills, in the page's own words.
   *  Null where the page says nothing, and then the row's field is null too. */
  pageStates: PageStatements;
  openingHours?: string | null;
  openingHoursScope?: HoursScope | null;
  brandEvidence?: Readonly<Record<string, FieldEvidence>>;
  fieldSources?: Readonly<Partial<Record<EvidenceField, FieldEvidence>>>;
  unavailable?: Readonly<Partial<Record<MissingField, string>>>;
  serviceEvidence?: FieldEvidence;
  support?: readonly FieldEvidence[];
}

/** One sentence per field, quoted from the page. A value with no sentence here is refused. */
export interface PageStatements {
  name: string;
  /** The Arabic name or city, when an Arabic-language page states it. */
  nameAr?: string | null;
  cityAr?: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  openingHours?: string | null;
}

export interface VerifiedCenter extends CenterInput {
  fetchedAt: string;
  openingHours: string | null;
  openingHoursScope: HoursScope | null;
  brandEvidence: Readonly<Record<string, FieldEvidence>>;
  brands: readonly string[];
  unavailable: Readonly<Partial<Record<MissingField, string>>>;
}

export interface CenterOverride extends Partial<
  Pick<
    CenterInput,
    | 'address'
    | 'city'
    | 'phone'
    | 'openingHours'
    | 'openingHoursScope'
    | 'note'
    | 'fieldSources'
    | 'brandEvidence'
    | 'unavailable'
  >
> {
  quotes?: Partial<PageStatements>;
  extraBrands?: Readonly<Record<string, FieldEvidence>>;
}

/** Retrieval date for the original citations on the inherited rows. */
export const SOURCE_FETCHED_AT = '2026-12-16';
export const EXPECTED_CENTERS = 100;

export const LEGACY_SOURCES: Readonly<Record<string, CenterSource>> = {
  'toyota-eg-locations': {
    title: 'Toyota Egypt locations',
    url: 'https://toyota.com.eg/en/locations',
    type: 'official_dealer',
  },
  'kia-eg-dealers': {
    title: 'Kia Egypt dealer locator',
    url: 'https://www.kia.com.eg/dealers',
    type: 'official_dealer',
  },
  'bmw-eg-dealer-locator': {
    title: 'BMW Egypt dealer locator',
    url: 'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
    type: 'official_dealer',
  },
  'mitsubishi-eg-dealer-locator': {
    title: 'Mitsubishi Egypt dealer locator',
    url: 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
    type: 'official_dealer',
  },
  'chery-eg-find-us': {
    title: 'Chery Egypt dealer locator',
    url: 'https://www.chery-eg.com/en/find_us',
    type: 'official_dealer',
  },
};

export const CENTER_SOURCES: Readonly<Record<string, CenterSource>> = {
  ...LEGACY_SOURCES,
  ...WP45B_SOURCES,
};
export const SOURCE_URLS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(CENTER_SOURCES).map(([key, source]) => [key, source.url]),
);

const TOYOTA_PAGE = SOURCE_URLS['toyota-eg-locations']!;
const KIA_PAGE = SOURCE_URLS['kia-eg-dealers']!;
const BMW_PAGE = SOURCE_URLS['bmw-eg-dealer-locator']!;
const MITSUBISHI_PAGE = SOURCE_URLS['mitsubishi-eg-dealer-locator']!;

const LEGACY_CENTERS: readonly CenterInput[] = [
  {
    sourceKey: 'toyota-eg-locations',
    name: 'Toyota Egypt Care Center - El Abaseya',
    nameAr: 'مركز خدمة تويوتا مصر - العباسية',
    brand: 'Toyota',
    market: 'EG',
    city: 'Cairo',
    address: '10 Greek Hospital St, As Sarayat, Al Waili, Cairo Governorate, Egypt',
    phone: '16550',
    website: TOYOTA_PAGE,
    note:
      "The locations page names this branch 'Toyota Egypt - El-Abaseya' (its picture is captioned " +
      "'Toyota care center - Al Abbasiya branch') and its branch detail gives the address, hotline " +
      '16550, governorate Cairo and a Service Center open 08:00-17:00.',
    pageStates: {
      name: 'Toyota Egypt - El-Abaseya (picture caption: Toyota care center - Al Abbasiya branch)',
      city: 'Governorate: Cairo',
      address: '10 greek hospital st, as sarayat, al waili, cairo governorate, egypt',
      phone: 'Hotline: 16550',
      website: TOYOTA_PAGE,
    },
  },
  {
    sourceKey: 'toyota-eg-locations',
    name: 'Toyota Egypt Care Center - Sheikh Zayed',
    nameAr: 'مركز خدمة تويوتا مصر - الشيخ زايد',
    brand: 'Toyota',
    market: 'EG',
    city: 'Giza',
    address: 'محطه بنزين (chill out) امام مدخل الشيخ زايد 2 , محور 26 يوليو',
    phone: '16550',
    website: TOYOTA_PAGE,
    note:
      "The locations page names this branch 'Toyota Egypt - Sheikh Zayed' (its picture is captioned " +
      "'Toyota care center - El Sheikh Zayed branch'). Its branch detail gives the address in Arabic, " +
      'hotline 16550, governorate Giza and a Service Center open 08:00-17:00.',
    pageStates: {
      name: 'Toyota Egypt - Sheikh Zayed (picture caption: Toyota care center - El Sheikh Zayed branch)',
      city: 'Governorate: Giza',
      address: 'محطه بنزين (chill out) امام مدخل الشيخ زايد 2 , محور 26 يوليو',
      phone: 'Hotline: 16550',
      website: TOYOTA_PAGE,
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - Roxy Heliopolis',
    nameAr: 'مركز خدمة كيا - روكسي مصر الجديدة',
    brand: 'Kia',
    market: 'EG',
    city: 'Cairo',
    address: '3 Roxy Square - Heliopolis',
    phone: '19542',
    website: KIA_PAGE,
    note:
      "The dealer page's service-centre table lists 'Cairo - 3 Roxy Square - Heliopolis' with address " +
      '3 Roxy Square - Heliopolis, hotline 19542, hours 8 am to 8 pm Saturday to Thursday, category ' +
      'EIT Service Centers.',
    pageStates: {
      name: 'Cairo - 3 Roxy Square - Heliopolis (category: EIT Service Centers)',
      city: 'Name column: Cairo - 3 Roxy Square - Heliopolis',
      address: 'Heliopolis Address: 3 Roxy Square - Heliopolis',
      phone: 'Hotline: 19542',
      website: KIA_PAGE,
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - Kattameya',
    nameAr: 'مركز خدمة كيا - القطامية',
    brand: 'Kia',
    market: 'EG',
    city: 'Cairo',
    address:
      'Al-Marwaha Square, the beginning of Ain Sokhna Road - behind the Mohamed Zaki Katameya Showroom',
    phone: '19542',
    website: KIA_PAGE,
    note:
      "The dealer page's service-centre table lists 'Cairo - Kattameya' with address Al-Marwaha Square, " +
      'the beginning of Ain Sokhna Road - behind the Mohamed Zaki Katameya Showroom, hotline 19542, ' +
      'hours 8 am to 4:30 pm Saturday to Thursday, category EIT Service Centers.',
    pageStates: {
      name: 'Cairo - Kattameya Al-Marwaha Square, the beginning of Ain Sokhna Road - behind the Mohamed Zaki Katameya Showroom (category: EIT Service Centers)',
      city: 'Name column: Cairo - Kattameya Al-Marwaha Square',
      address:
        'Kattameya Address: Al-Marwaha Square, the beginning of Ain Sokhna Road - behind the Mohamed Zaki Katameya Showroom',
      phone: 'Hotline: 19542',
      website: KIA_PAGE,
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - Sheikh Zayed',
    nameAr: 'مركز خدمة كيا - الشيخ زايد',
    brand: 'Kia',
    market: 'EG',
    city: 'Giza',
    address: 'July 26 axis, Chill Out gas station, Al Khamayel city - Sheikh Zayed',
    phone: '19542',
    website: KIA_PAGE,
    note:
      "The dealer page's service-centre table lists 'Giza - July 26 axis' with address July 26 axis, " +
      'Chill Out gas station, Al Khamayel city - Sheikh Zayed, hotline 19542, hours 9 am to 9 pm, ' +
      'category EIT Service Centers.',
    pageStates: {
      name: 'Giza - July 26 axis, Chill Out gas station, Al Khamayel city - Sheikh Zayed (category: EIT Service Centers)',
      city: 'Name column: Giza - July 26 axis',
      address:
        'Sheikh Zayed Address: July 26 axis, Chill Out gas station, Al Khamayel city - Sheikh Zayed',
      phone: 'Hotline: 19542',
      website: KIA_PAGE,
    },
  },
  {
    sourceKey: 'bmw-eg-dealer-locator',
    name: 'BMW Center Kattameya',
    nameAr: 'مركز بي إم دبليو - القطامية',
    brand: 'BMW',
    market: 'EG',
    city: null,
    address: 'Area 10A, Ring Rd, Maadi, Egypt',
    phone: null,
    website: BMW_PAGE,
    note:
      "The dealer locator lists 'BMW Center Kattameya' with address Area 10A, Ring Rd, Maadi, Egypt, and " +
      'a Service Center open Sunday to Thursday 9 am to 6 pm. The page names no city for the centre and ' +
      'publishes only the network hotline 19269, so the city and the phone stay null: 19269 is not this ' +
      "centre's number.",
    pageStates: {
      name: 'BMW Center Kattameya.',
      city: null,
      address: 'Area 10A, Ring Rd, Maadi, Egypt',
      phone: null,
      website: BMW_PAGE,
    },
  },
  {
    sourceKey: 'bmw-eg-dealer-locator',
    name: 'BMW Center Almaza',
    nameAr: 'مركز بي إم دبليو - الماظة',
    brand: 'BMW',
    market: 'EG',
    city: null,
    address: '258 Al-Moltaqa Al-Arabi District, Al-Nasr Road, Almaza',
    phone: null,
    website: BMW_PAGE,
    note:
      "The dealer locator lists 'BMW Center Almaza' with address 258 Al-Moltaqa Al-Arabi District, " +
      'Al-Nasr Road, Almaza, and a Service Center open Sunday to Thursday 9 am to 6 pm. The page names ' +
      'no city for the centre and publishes only the network hotline 19269, so the city and the phone ' +
      'stay null.',
    pageStates: {
      name: 'BMW Center Almaza.',
      city: null,
      address: '258 Al-Moltaqa Al-Arabi District, Al-Nasr Road, Almaza',
      phone: null,
      website: BMW_PAGE,
    },
  },
  {
    sourceKey: 'bmw-eg-dealer-locator',
    name: 'BMW Center Abo Rawash',
    nameAr: 'مركز بي إم دبليو - أبو رواش',
    brand: 'BMW',
    market: 'EG',
    city: null,
    address: 'Area 31, Industrial Zone, Abo Rawash',
    phone: null,
    website: BMW_PAGE,
    note:
      "The dealer locator lists 'BMW Center Abo Rawash' with address Area 31, Industrial Zone, Abo Rawash, " +
      'and a Service Center open Saturday to Wednesday 8 am to 5 pm. The page names no city for the ' +
      'centre and publishes only the network hotline 19269, so the city and the phone stay null.',
    pageStates: {
      name: 'BMW Center Abo Rawash.',
      city: null,
      address: 'Area 31, Industrial Zone, Abo Rawash',
      phone: null,
      website: BMW_PAGE,
    },
  },
  {
    sourceKey: 'mitsubishi-eg-dealer-locator',
    name: 'Diamond Motors Abo Rawash (Mitsubishi)',
    nameAr: 'دياموند موتورز أبو رواش - ميتسوبيشي',
    brand: 'Mitsubishi',
    market: 'EG',
    city: 'Giza',
    address: 'Km 28 Cairo - Alexandria Desert Rd, Al Giza Desert',
    phone: '16606',
    website: MITSUBISHI_PAGE,
    note:
      'The dealer table lists Giza / Diamond Motors Abo Rawash offering Sales, Spare Parts and Service at ' +
      'Km 28 Cairo - Alexandria Desert Rd, Al Giza Desert, contacts 16606, hours 8:30 am to 9 pm.',
    pageStates: {
      name: 'Diamond Motors Abo Rawash (services: Sales, Spare Parts, Service)',
      city: 'Location column: Giza',
      address: 'Km 28 Cairo - Alexandria Desert Rd, Al Giza Desert,',
      phone: 'Contacts: 16606',
      website: MITSUBISHI_PAGE,
    },
  },
  {
    sourceKey: 'mitsubishi-eg-dealer-locator',
    name: 'Diamond Motors Maadi (Mitsubishi)',
    nameAr: 'دياموند موتورز المعادي - ميتسوبيشي',
    brand: 'Mitsubishi',
    market: 'EG',
    city: 'Cairo',
    address: 'El-Nasr Rd, Mansheya El-Masry, Tura',
    phone: '16606',
    website: MITSUBISHI_PAGE,
    note:
      'The dealer table lists Cairo / Diamond Motors Maadi offering Sales, Service and Spare Part at ' +
      'El-Nasr Rd, Mansheya El-Masry, Tura, contacts 16606, hours 8:30 am to 5:30 pm.',
    pageStates: {
      name: 'Diamond Motors Maadi (services: Sales, Service, Spare Part)',
      city: 'Location column: Cairo',
      address: 'El-Nasr Rd, Mansheya El-Masry, Tura',
      phone: 'Contacts: 16606',
      website: MITSUBISHI_PAGE,
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - Mokattam',
    nameAr: 'القاهرة - مركز خدمة كيا المقطم',
    brand: 'Kia',
    market: 'EG',
    city: 'Cairo',
    address:
      'Autostrad Road - the beginning of the ascending road to Mokattam - in front of El Kalaa',
    phone: '19542',
    website: 'https://www.kia.com.eg/dealers',
    fetchedAt: '2026-12-17',
    note: "The dealer page's service-centre table lists 'Cairo - Mokattam Autostrad Road - the beginning of the ascending road to Mokattam - in front of El Kalaa' with address Autostrad Road - the beginning of the ascending road to Mokattam - in front of El Kalaa, hotline 19542, hours 8 am to 4:30 pm Saturday to Thursday, category EIT Service Centers.",
    pageStates: {
      name: 'Cairo - Mokattam Autostrad Road - the beginning of the ascending road to Mokattam - in front of El Kalaa (category: EIT Service Centers)',
      city: 'Name column: Cairo - Mokattam Autostrad Road - the beginning of the ascending road to Mokattam - in front of El Kalaa',
      address:
        'Autostrad Road - the beginning of the ascending road to Mokattam - in front of El Kalaa',
      phone: 'Hotline: 19542',
      website: 'https://www.kia.com.eg/dealers',
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - New Cairo (Fifth Settlement)',
    nameAr: 'القاهرة الجديدة - مركز خدمة كيا - التجمع الخامس',
    brand: 'Kia',
    market: 'EG',
    city: 'New Cairo',
    address: 'Inside Mobil Gas Station, Fifth Settlement - Akhenaton Mall, next to Al-Hamad Mosque',
    phone: '19542',
    website: 'https://www.kia.com.eg/dealers',
    fetchedAt: '2026-12-17',
    note: "The dealer page's service-centre table lists 'New Cairo' with address Inside Mobil Gas Station, Fifth Settlement - Akhenaton Mall, next to Al-Hamad Mosque, hotline 19542, hours 10 am to 8 pm Saturday to Thursday, category EIT Service Centers.",
    pageStates: {
      name: 'New Cairo (category: EIT Service Centers)',
      city: 'Name column: New Cairo',
      address:
        'Inside Mobil Gas Station, Fifth Settlement - Akhenaton Mall, next to Al-Hamad Mosque',
      phone: 'Hotline: 19542',
      website: 'https://www.kia.com.eg/dealers',
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - Abu Rawash',
    nameAr: 'الجيزة - مركز خدمة كيا أبو رواش',
    brand: 'Kia',
    market: 'EG',
    city: 'Giza',
    address: 'Km 28 Cairo-Alexandria Desert Road, ketaa 99 - behind the Smart Village - Abu Rawash',
    phone: '19542',
    website: 'https://www.kia.com.eg/dealers',
    fetchedAt: '2026-12-17',
    note: "The dealer page's service-centre table lists 'Giza - Km 28 Cairo-Alexandria Desert Road, ketaa 99 - behind the Smart Village - Abu Rawash' with address Km 28 Cairo-Alexandria Desert Road, ketaa 99 - behind the Smart Village - Abu Rawash, hotline 19542, hours 8 am to 4:30 pm Saturday to Thursday, category EIT Service Centers.",
    pageStates: {
      name: 'Giza - Km 28 Cairo-Alexandria Desert Road, ketaa 99 - behind the Smart Village - Abu Rawash (category: EIT Service Centers)',
      city: 'Name column: Giza - Km 28 Cairo-Alexandria Desert Road, ketaa 99 - behind the Smart Village - Abu Rawash',
      address:
        'Km 28 Cairo-Alexandria Desert Road, ketaa 99 - behind the Smart Village - Abu Rawash',
      phone: 'Hotline: 19542',
      website: 'https://www.kia.com.eg/dealers',
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - El-Amereya',
    nameAr: 'الإسكندرية - مركز خدمة كيا العامرية',
    brand: 'Kia',
    market: 'EG',
    city: 'Alexandria',
    address: 'Km 24 Alexandria Cairo Desert Road, next to the Pepsi factory - ElAmereya',
    phone: '19542',
    website: 'https://www.kia.com.eg/dealers',
    fetchedAt: '2026-12-17',
    note: "The dealer page's service-centre table lists 'Alexandria - Km 24 Alexandria Cairo Desert Road, next to the Pepsi factory - ElAmereya' with address Km 24 Alexandria Cairo Desert Road, next to the Pepsi factory - ElAmereya, hotline 19542, hours 8 am to 4:30 pm Saturday to Thursday, category EIT Service Centers.",
    pageStates: {
      name: 'Alexandria - Km 24 Alexandria Cairo Desert Road, next to the Pepsi factory - ElAmereya (category: EIT Service Centers)',
      city: 'Name column: Alexandria - Km 24 Alexandria Cairo Desert Road, next to the Pepsi factory - ElAmereya',
      address: 'Km 24 Alexandria Cairo Desert Road, next to the Pepsi factory - ElAmereya',
      phone: 'Hotline: 19542',
      website: 'https://www.kia.com.eg/dealers',
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - Smouha',
    nameAr: 'الإسكندرية - مركز خدمة كيا سموحة',
    brand: 'Kia',
    market: 'EG',
    city: 'Alexandria',
    address: 'Canal El Mahmodia st Tribal Side, Smoha',
    phone: '19542',
    website: 'https://www.kia.com.eg/dealers',
    fetchedAt: '2026-12-17',
    note: "The dealer page's service-centre table lists 'Alexandria - Canal El Mahmodia st Tribal Side, Smoha' with address Canal El Mahmodia st Tribal Side, Smoha, hotline 19542, hours 8 am to 6 pm Saturday to Thursday, category EIT Service Centers.",
    pageStates: {
      name: 'Alexandria - Canal El Mahmodia st Tribal Side, Smoha (category: EIT Service Centers)',
      city: 'Name column: Alexandria - Canal El Mahmodia st Tribal Side, Smoha',
      address: 'Canal El Mahmodia st Tribal Side, Smoha',
      phone: 'Hotline: 19542',
      website: 'https://www.kia.com.eg/dealers',
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - Asyut',
    nameAr: 'أسيوط - مركز خدمة كيا أسيوط',
    brand: 'Kia',
    market: 'EG',
    city: 'Asyut',
    address: '55 Hilali Street',
    phone: '19542',
    website: 'https://www.kia.com.eg/dealers',
    fetchedAt: '2026-12-17',
    note: "The dealer page's service-centre table lists 'Asyut - 55 Hilali Street' with address 55 Hilali Street, hotline 19542, hours 8 am to 4:30 pm(Saturday OFF) Saturday to Thursday, category EIT Service Centers.",
    pageStates: {
      name: 'Asyut - 55 Hilali Street (category: EIT Service Centers)',
      city: 'Name column: Asyut - 55 Hilali Street',
      address: '55 Hilali Street',
      phone: 'Hotline: 19542',
      website: 'https://www.kia.com.eg/dealers',
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - Sheraton',
    nameAr: 'القاهرة - مركز خدمة كيا شيراتون',
    brand: 'Kia',
    market: 'EG',
    city: 'Cairo',
    address: 'Inside Mobil Gas Station, El Nasr Road, Sheraton - Behind El Nozha Traffic Unit',
    phone: '19542',
    website: 'https://www.kia.com.eg/dealers',
    fetchedAt: '2026-12-17',
    note: "The dealer page's service-centre table lists 'Cairo - Sheraton Inside Mobil Gas Station, El Nasr Road, Sheraton - Behind El Nozha Traffic Unit' with address Inside Mobil Gas Station, El Nasr Road, Sheraton - Behind El Nozha Traffic Unit, hotline 19542, hours 10 am to 8 pm Saturday to Thursday, category EIT Service Centers.",
    pageStates: {
      name: 'Cairo - Sheraton Inside Mobil Gas Station, El Nasr Road, Sheraton - Behind El Nozha Traffic Unit (category: EIT Service Centers)',
      city: 'Name column: Cairo - Sheraton Inside Mobil Gas Station, El Nasr Road, Sheraton - Behind El Nozha Traffic Unit',
      address: 'Inside Mobil Gas Station, El Nasr Road, Sheraton - Behind El Nozha Traffic Unit',
      phone: 'Hotline: 19542',
      website: 'https://www.kia.com.eg/dealers',
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - New Cairo (Ring Road)',
    nameAr: 'القاهرة - مركز خدمة كيا - القاهرة الجديدة (الطريق الدائري)',
    brand: 'Kia',
    market: 'EG',
    city: 'Cairo',
    address: 'Inside Chill out Gas Station, Ring Road, In front of Cairo Festival City Mall',
    phone: '19542',
    website: 'https://www.kia.com.eg/dealers',
    fetchedAt: '2026-12-17',
    note: "The dealer page's service-centre table lists 'Cairo - New Cairo Inside Chill out Gas Station' with address Inside Chill out Gas Station, Ring Road, In front of Cairo Festival City Mall, hotline 19542, hours 9 AM to 9 PM Saturday to Thursday, category EIT Service Centers.",
    pageStates: {
      name: 'Cairo - New Cairo Inside Chill out Gas Station (category: EIT Service Centers)',
      city: 'Name column: Cairo - New Cairo Inside Chill out Gas Station',
      address: 'Inside Chill out Gas Station, Ring Road, In front of Cairo Festival City Mall',
      phone: 'Hotline: 19542',
      website: 'https://www.kia.com.eg/dealers',
    },
  },
  {
    sourceKey: 'kia-eg-dealers',
    name: 'Kia Service Center - Madinaty',
    nameAr: 'القاهرة - مركز خدمة كيا - مدينتي',
    brand: 'Kia',
    market: 'EG',
    city: 'Cairo',
    address: 'Inside Chillout Gas Station Madinaty',
    phone: '19542',
    website: 'https://www.kia.com.eg/dealers',
    fetchedAt: '2026-12-17',
    note: "The dealer page's service-centre table lists 'Cairo - New Cairo - Madinaty' with address Inside Chillout Gas Station Madinaty, hotline 19542, hours 9 am to 9 pm Saturday to Thursday, category EIT Service Centers.",
    pageStates: {
      name: 'Cairo - New Cairo - Madinaty (category: EIT Service Centers)',
      city: 'Name column: Cairo - New Cairo - Madinaty',
      address: 'Inside Chillout Gas Station Madinaty',
      phone: 'Hotline: 19542',
      website: 'https://www.kia.com.eg/dealers',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Abo Rawash',
    nameAr: 'مركز خدمة شيري - أبو رواش',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'KM 28 Cairo Alex desert road - Abou Rawash',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Abo Rawash SC' as a service centre (marked SC) with address KM 28 Cairo Alex desert road - Abou Rawash, phone 16661.",
    pageStates: {
      name: 'GB-Abo Rawash SC',
      city: null,
      address: 'KM 28 Cairo Alex desert road - Abou Rawash',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Amriya',
    nameAr: 'مركز خدمة شيري - العامرية',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'KM 29 Alex Cairo desert road Amreya',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Amriya SC' as a service centre (marked SC) with address KM 29 Alex Cairo desert road Amreya, phone 16661.",
    pageStates: {
      name: 'GB-Amriya SC',
      city: null,
      address: 'KM 29 Alex Cairo desert road Amreya',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Assiut',
    nameAr: 'مركز خدمة شيري - أسيوط',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'Intersection of Assuit and Bany Ghaleb - beside Assuit cement club',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Assiut SC' as a service centre (marked SC) with address Intersection of Assuit and Bany Ghaleb - beside Assuit cement club, phone 16661.",
    pageStates: {
      name: 'GB-Assiut SC',
      city: null,
      address: 'Intersection of Assuit and Bany Ghaleb - beside Assuit cement club',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Hurghada',
    nameAr: 'مركز خدمة شيري - الغردقة',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'Industrial zone behind Hurghada international airport',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Hurghada SC' as a service centre (marked SC) with address Industrial zone behind Hurghada international airport, phone 16661.",
    pageStates: {
      name: 'GB-Hurghada SC',
      city: null,
      address: 'Industrial zone behind Hurghada international airport',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Kaloiub',
    nameAr: 'مركز خدمة شيري - القليوبية',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'KM 7 Cairo Alex agricultural road next to the Ring road',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Kaloiub SC' as a service centre (marked SC) with address KM 7 Cairo Alex agricultural road next to the Ring road, phone 16661.",
    pageStates: {
      name: 'GB-Kaloiub SC',
      city: null,
      address: 'KM 7 Cairo Alex agricultural road next to the Ring road',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Katameya',
    nameAr: 'مركز خدمة شيري - القطامية',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address:
      'The ring road - District 3 New cairo after the exit of Ein El Sokhna & before 3 Km of the 5th',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Katameya SC' as a service centre (marked SC) with address The ring road - District 3 New cairo after the exit of Ein El Sokhna & before 3 Km of the 5th, phone 16661.",
    pageStates: {
      name: 'GB-Katameya SC',
      city: null,
      address:
        'The ring road - District 3 New cairo after the exit of Ein El Sokhna & before 3 Km of the 5th',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Menya',
    nameAr: 'مركز خدمة شيري - المنيا',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'Part of block 24/25 industrial zone in El Metahra - East Nile - Naew Menia',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Menya SC' as a service centre (marked SC) with address Part of block 24/25 industrial zone in El Metahra - East Nile - Naew Menia, phone 16661.",
    pageStates: {
      name: 'GB-Menya SC',
      city: null,
      address: 'Part of block 24/25 industrial zone in El Metahra - East Nile - Naew Menia',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Obour',
    nameAr: 'مركز خدمة شيري - العبور',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'Cairo Ismailia Desert Rd. Kilo 21 In Front Of Nozha Language Schools,',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Obour SC' as a service centre (marked SC) with address Cairo Ismailia Desert Rd. Kilo 21 In Front Of Nozha Language Schools,, phone 16661.",
    pageStates: {
      name: 'GB-Obour SC',
      city: null,
      address: 'Cairo Ismailia Desert Rd. Kilo 21 In Front Of Nozha Language Schools,',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Sharm El-Sheikh',
    nameAr: 'مركز خدمة شيري - شرم الشيخ',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'Plot 53 El Nour district - beside mobile gas station - Sharm el Sheikh',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Sharm El-Sheikh SC' as a service centre (marked SC) with address Plot 53 El Nour district - beside mobile gas station - Sharm el Sheikh, phone 16661.",
    pageStates: {
      name: 'GB-Sharm El-Sheikh SC',
      city: null,
      address: 'Plot 53 El Nour district - beside mobile gas station - Sharm el Sheikh',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Sohag',
    nameAr: 'مركز خدمة شيري - سوهاج',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'KM 94 Sohag-Assuit agricultural road near El Sharaana bridge',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Sohag SC' as a service centre (marked SC) with address KM 94 Sohag-Assuit agricultural road near El Sharaana bridge, phone 16661.",
    pageStates: {
      name: 'GB-Sohag SC',
      city: null,
      address: 'KM 94 Sohag-Assuit agricultural road near El Sharaana bridge',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Suez',
    nameAr: 'مركز خدمة شيري - السويس',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'Suez - ELein ELSokhna road in front of the canal company for electricity',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Suez SC' as a service centre (marked SC) with address Suez - ELein ELSokhna road in front of the canal company for electricity, phone 16661.",
    pageStates: {
      name: 'GB-Suez SC',
      city: null,
      address: 'Suez - ELein ELSokhna road in front of the canal company for electricity',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Service Center - GB-Tanta',
    nameAr: 'مركز خدمة شيري - طنطا',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address:
      'Plot D10 Commercial area -Sebrbay tanta- Tanat -kafr El Shiekh road -Gharbia governorate',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'GB-Tanta SC' as a service centre (marked SC) with address Plot D10 Commercial area -Sebrbay tanta- Tanat -kafr El Shiekh road -Gharbia governorate, phone 16661.",
    pageStates: {
      name: 'GB-Tanta SC',
      city: null,
      address:
        'Plot D10 Commercial area -Sebrbay tanta- Tanat -kafr El Shiekh road -Gharbia governorate',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Authorized Service Center - Abo Al Fotouh K28',
    nameAr: 'مركز خدمة شيري المعتمد - أبو الفتوح، كيلو ٢٨',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'Abu Rawash Kilo 28 Egypt Alexandria Desert',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'Abo Al Fotouh K28 (Authorized Service Center)' as a authorized service centre with address Abu Rawash Kilo 28 Egypt Alexandria Desert, phone 16661.",
    pageStates: {
      name: 'Abo Al Fotouh K28 (Authorized Service Center)',
      city: null,
      address: 'Abu Rawash Kilo 28 Egypt Alexandria Desert',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Authorized Service Center - Aboul Fotouh',
    nameAr: 'مركز خدمة شيري المعتمد - أبو الفتوح، العمرانية',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: '77 El Shaab St. - Nasr El Din Station - El Omrania',
    phone: null,
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'Aboul Fotouh (Authorized Service Center)' as a authorized service centre with address 77 El Shaab St. - Nasr El Din Station - El Omrania, no phone on the page.",
    pageStates: {
      name: 'Aboul Fotouh (Authorized Service Center)',
      city: null,
      address: '77 El Shaab St. - Nasr El Din Station - El Omrania',
      phone: null,
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Authorized Service Center - Delta',
    nameAr: 'مركز خدمة شيري المعتمد - دلتا، طلخا',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'New Mansoura Damietta Road - In Front of Talkha Bus Stop',
    phone: null,
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'Delta (Authorized Service Center)' as a authorized service centre with address New Mansoura Damietta Road - In Front of Talkha Bus Stop, no phone on the page.",
    pageStates: {
      name: 'Delta (Authorized Service Center)',
      city: null,
      address: 'New Mansoura Damietta Road - In Front of Talkha Bus Stop',
      phone: null,
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Authorized Service Center - El Beshlawy',
    nameAr: 'مركز خدمة شيري المعتمد - البشلاوي، دمنهور',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'Agricultural road next to the Civil Defense - Damanhour City - Beheira',
    phone: null,
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'El Beshlawy (Authorized Service Center)' as a authorized service centre with address Agricultural road next to the Civil Defense - Damanhour City - Beheira, no phone on the page.",
    pageStates: {
      name: 'El Beshlawy (Authorized Service Center)',
      city: null,
      address: 'Agricultural road next to the Civil Defense - Damanhour City - Beheira',
      phone: null,
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Authorized Service Center - Elite Auto',
    nameAr: 'مركز خدمة شيري المعتمد - إيليت أوتو، قويسنا',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'Intersection of Al-Horreya Road (Cihan) with Mahmoud Sibawayh Street - Quesna',
    phone: null,
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'Elite Auto (Authorized Service Center)' as a authorized service centre with address Intersection of Al-Horreya Road (Cihan) with Mahmoud Sibawayh Street - Quesna, no phone on the page.",
    pageStates: {
      name: 'Elite Auto (Authorized Service Center)',
      city: null,
      address: 'Intersection of Al-Horreya Road (Cihan) with Mahmoud Sibawayh Street - Quesna',
      phone: null,
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'chery-eg-find-us',
    name: 'Chery Authorized Service Center - New Car service',
    nameAr: 'مركز خدمة شيري المعتمد - نيو كار',
    brand: 'Chery',
    market: 'EG',
    city: null,
    address: 'Nafesha Al Bahriya - next to the cooling plant in Queen - Ismailia Center',
    phone: '16661',
    website: 'https://www.chery-eg.com/en/find_us',
    fetchedAt: '2026-12-17',
    note: "The Chery Egypt 'Find us' page lists 'New Car service (Authorized Service Center)' as a authorized service centre with address Nafesha Al Bahriya - next to the cooling plant in Queen - Ismailia Center, phone 16661.",
    pageStates: {
      name: 'New Car service (Authorized Service Center)',
      city: null,
      address: 'Nafesha Al Bahriya - next to the cooling plant in Queen - Ismailia Center',
      phone: 'Phone: 16661',
      website: 'https://www.chery-eg.com/en/find_us',
    },
  },
  {
    sourceKey: 'mitsubishi-eg-dealer-locator',
    name: 'Mitsubishi Service Center - Diamond Motors Point Avenue',
    nameAr: 'القاهرة - مركز خدمة ميتسوبيشي - داياموند موتورز، بوينت أفينيو',
    brand: 'Mitsubishi',
    market: 'EG',
    city: 'Cairo',
    address: 'Point Avenue Mall, Elsokhna Rd, New Cairo',
    phone: '16606',
    website: 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
    fetchedAt: '2026-12-17',
    note: "The dealer locator's table lists 'Diamond Motors Mall Point Avenue, New Cairo - Fuji' under Cairo with services 'Sales Service Spare Part', address Point Avenue Mall, Elsokhna Rd, New Cairo and phone 16606.",
    pageStates: {
      name: 'Diamond Motors Mall Point Avenue, New Cairo - Fuji (Sales Service Spare Part)',
      city: 'Cairo',
      address: 'Point Avenue Mall, Elsokhna Rd, New Cairo',
      phone: 'Contacts: 16606',
      website: 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
    },
  },
  {
    sourceKey: 'mitsubishi-eg-dealer-locator',
    name: 'Mitsubishi Service Center - CIG',
    nameAr: 'القاهرة - مركز خدمة ميتسوبيشي - المجموعة الصناعية التجارية',
    brand: 'Mitsubishi',
    market: 'EG',
    city: 'Cairo',
    address: 'Km.21 Cairo - Ismailia Road',
    phone: '16512',
    website: 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
    fetchedAt: '2026-12-17',
    note: "The dealer locator's table lists 'COMMERCIAL INDUSTRIAL GROUP CIG' under Cairo with services 'Sales Spare Parts Service', address Km.21 Cairo - Ismailia Road and phone 16512.",
    pageStates: {
      name: 'COMMERCIAL INDUSTRIAL GROUP CIG (Sales Spare Parts Service)',
      city: 'Cairo',
      address: 'Km.21 Cairo - Ismailia Road',
      phone: 'Contacts: 16512',
      website: 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
    },
  },
  {
    sourceKey: 'bmw-eg-dealer-locator',
    name: 'BMW Center Motor City',
    nameAr: 'مركز بي إم دبليو - موتور سيتي',
    brand: 'BMW',
    market: 'EG',
    city: null,
    address: 'Ring Road, Motor City, Kattameya',
    phone: null,
    website: 'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
    fetchedAt: '2026-12-17',
    note: "The dealer locator lists 'BMW Center Motor City' with address Ring Road, Motor City, Kattameya and a Service Center section; it publishes no phone for a single centre, only the network hotline 19269.",
    pageStates: {
      name: 'BMW Center Motor City',
      city: null,
      address: 'Ring Road, Motor City, Kattameya',
      phone: null,
      website: 'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
    },
  },
  {
    sourceKey: 'bmw-eg-dealer-locator',
    name: 'BMW Center Glory Square',
    nameAr: 'مركز بي إم دبليو - جلوري سكوير',
    brand: 'BMW',
    market: 'EG',
    city: null,
    address: 'No. 25, Glory Square, Kattameya',
    phone: null,
    website: 'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
    fetchedAt: '2026-12-17',
    note: "The dealer locator lists 'BMW Center Glory Square' with address No. 25, Glory Square, Kattameya and a Service Center section; it publishes no phone for a single centre, only the network hotline 19269.",
    pageStates: {
      name: 'BMW Center Glory Square',
      city: null,
      address: 'No. 25, Glory Square, Kattameya',
      phone: null,
      website: 'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
    },
  },
  {
    sourceKey: 'bmw-eg-dealer-locator',
    name: 'BMW Center Alexandria',
    nameAr: 'مركز بي إم دبليو - الإسكندرية',
    brand: 'BMW',
    market: 'EG',
    city: 'Alexandria',
    address: 'Al-Qabari, Al-Basal Port',
    phone: null,
    website: 'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
    fetchedAt: '2026-12-17',
    note: "The dealer locator lists 'BMW Center Alexandria' with address Al-Qabari, Al-Basal Port and a Service Center section; it publishes no phone for a single centre, only the network hotline 19269.",
    pageStates: {
      name: 'BMW Center Alexandria',
      city: 'BMW Center Alexandria',
      address: 'Al-Qabari, Al-Basal Port',
      phone: null,
      website: 'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
    },
  },
  {
    sourceKey: 'bmw-eg-dealer-locator',
    name: 'BMW Center North Coast',
    nameAr: 'مركز بي إم دبليو - الساحل الشمالي',
    brand: 'BMW',
    market: 'EG',
    city: null,
    address: 'Sidi AbdelRahman, KM 140 North Coast Road',
    phone: null,
    website: 'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
    fetchedAt: '2026-12-17',
    note: "The dealer locator lists 'BMW Center North Coast' with address Sidi AbdelRahman, KM 140 North Coast Road and a Service Center section; it publishes no phone for a single centre, only the network hotline 19269.",
    pageStates: {
      name: 'BMW Center North Coast',
      city: null,
      address: 'Sidi AbdelRahman, KM 140 North Coast Road',
      phone: null,
      website: 'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
    },
  },
];

function assemble(row: CenterInput, override: CenterOverride = {}): VerifiedCenter {
  const { quotes, extraBrands, ...updated } = override;
  const fetchedAt = row.fetchedAt ?? SOURCE_FETCHED_AT;
  const brandEvidence = updated.brandEvidence ??
    row.brandEvidence ?? {
      [row.brand]: {
        sourceKey: row.sourceKey,
        fetchedAt,
        quote: CENTER_SOURCES[row.sourceKey]?.title ?? '',
      },
    };
  const pageStates = { ...row.pageStates, ...quotes };
  // A newer reading of the location name supersedes the older label in the evidence,
  // while the existing catalog name is kept stable for the seeder's upsert key.
  if (updated.fieldSources?.name) pageStates.name = updated.fieldSources.name.quote;
  // The Arabic city comes from the row's own city value through one table, so a city is
  // spelled the same way everywhere and every value points at the Arabic page that names it.
  const cityValue = updated.city ?? row.city;
  const cityArEntry = cityValue ? WP45B_CITY_AR[cityValue] : undefined;
  // The Arabic name is only ever read from the brand's own Arabic page; where there is none the
  // row says so in its note instead of carrying a transliteration.
  const nameArEntry = WP45B_NAME_AR[row.name];
  const nameArReview = WP45B_NAME_AR_REVIEW[row.name];
  const cityAr = cityArEntry?.cityAr ?? row.cityAr ?? null;
  const cityArSource = cityArEntry
    ? {
        cityAr: cityArEntry.cityAr,
        fieldSources: {
          cityAr: {
            sourceKey: cityArEntry.sourceKey,
            fetchedAt: CITY_AR_FETCHED_AT,
            quote: cityArEntry.cityAr,
          },
        },
      }
    : {};
  return {
    ...row,
    ...cityArSource,
    ...updated,
    cityAr,
    nameAr: nameArEntry?.nameAr ?? row.nameAr ?? null,
    note: nameArReview && !row.nameAr ? `${row.note} ${nameArReview}` : row.note,
    fieldSources: {
      ...row.fieldSources,
      ...cityArSource.fieldSources,
      ...(nameArEntry
        ? {
            nameAr: {
              sourceKey: nameArEntry.sourceKey,
              fetchedAt: CITY_AR_FETCHED_AT,
              quote: nameArEntry.nameAr,
            },
          }
        : {}),
      ...updated.fieldSources,
    },
    openingHours:
      updated.openingHours === undefined ? (row.openingHours ?? null) : updated.openingHours,
    openingHoursScope: updated.openingHoursScope ?? row.openingHoursScope ?? null,
    fetchedAt,
    brandEvidence: { ...brandEvidence, ...extraBrands },
    brands: Object.keys({ ...brandEvidence, ...extraBrands }),
    pageStates,
    unavailable: { ...row.unavailable, ...updated.unavailable },
  };
}

const CITY_AR_FETCHED_AT = '2026-12-19';

export const VERIFIED_CENTERS: readonly VerifiedCenter[] = [
  ...LEGACY_CENTERS.filter((row) => !WP45B_OMITTED.has(row.name)).map((row) =>
    assemble(row, WP45B_BASELINE[row.name]),
  ),
  ...WP45B_NEW.map((row) => assemble(row)),
];

/** Per-field source, rather than one row date assigned to fields refreshed on different days. */
export function evidenceFor(row: VerifiedCenter, field: EvidenceField): FieldEvidence | null {
  const specific = row.fieldSources?.[field];
  if (specific) return specific;
  const quote = row.pageStates[field];
  return quote ? { sourceKey: row.sourceKey, fetchedAt: row.fetchedAt, quote } : null;
}

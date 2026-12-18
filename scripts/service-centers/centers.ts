/**
 * The 10 service centres, every one read from a brand's own page.
 *
 * This file used to carry 90 layout placeholders as well. The supervisor removed them
 * (16 Dec 2026, on PR #231): an entry that is not a business does not belong in the
 * catalogue even when it is labelled as one. The schema still has `is_placeholder` and
 * the check that keeps a placeholder free of contact data; nothing produces such a row.
 *
 * Every field a row carries was read on the brand's own page on SOURCE_FETCHED_AT and is
 * quoted back in `pageStates`: the city, address, phone and website each name the sentence
 * the page used. A field the page does not state stays null, because a number, a street or
 * a URL with nothing behind it is the fake data the orders forbid. The rows are written
 * `in_review`, never `verified`: reading a page is not a reviewer's sign-off, and promotion
 * is `approveCenters`, which goes through `fn_approve_verified`.
 *
 * The order that asked for this list (order 056, WP45) carried sample rows whose phone
 * numbers and URLs were to be checked, not copied. They were checked: 16550 and 19542 are
 * on the Toyota Egypt and Kia Egypt pages, and the Toyota branch address, which the list
 * page does not carry, is on the branch detail that page opens. What no page states for a
 * BMW centre - its city, and a number of its own rather than the network hotline - is left
 * null instead of being filled in.
 */
export interface VerifiedCenter {
  sourceKey: string;
  name: string;
  nameAr: string;
  brand: string;
  market: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  note: string;
  /** What the cited page said for each field this row fills, in the page's own words.
   *  Null where the page says nothing, and then the row's field is null too. */
  pageStates: PageStatements;
}

/** One sentence per field, quoted from the page. A value with no sentence here is refused. */
export interface PageStatements {
  name: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
}

/** The day every row below was read. A row says when, because "verified" has a date. */
export const SOURCE_FETCHED_AT = '2026-12-16';
export const EXPECTED_CENTERS = 10;

/** The page each row was read from, keyed by source key. A centre's website is on this page's host. */
export const SOURCE_URLS: Readonly<Record<string, string>> = {
  'toyota-eg-locations': 'https://toyota.com.eg/en/locations',
  'kia-eg-dealers': 'https://www.kia.com.eg/dealers',
  'bmw-eg-dealer-locator':
    'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
  'mitsubishi-eg-dealer-locator': 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
};

const TOYOTA_PAGE = SOURCE_URLS['toyota-eg-locations']!;
const KIA_PAGE = SOURCE_URLS['kia-eg-dealers']!;
const BMW_PAGE = SOURCE_URLS['bmw-eg-dealer-locator']!;
const MITSUBISHI_PAGE = SOURCE_URLS['mitsubishi-eg-dealer-locator']!;

export const VERIFIED_CENTERS: readonly VerifiedCenter[] = [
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
];

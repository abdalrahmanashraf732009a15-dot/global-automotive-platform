/**
 * The 100 service centres: 10 read from a brand's own page, 90 labelled placeholders.
 *
 * The 10 are real workshops, and every field they carry was read on the brand's own
 * page on SOURCE_FETCHED_AT and is quoted back in `pageStates`: the row's city, address,
 * phone and website each name the sentence the page used. A field the page does not
 * state stays null, and `pageStates` says why, because a number or a URL with nothing
 * behind it is the fake data the orders forbid. The rows are written `in_review`, never
 * `verified`: reading a page is not a reviewer's sign-off, and promotion is
 * `approveCenters`, which goes through `fn_approve_verified`.
 *
 * The order that asked for this list (order 056, WP45) carried sample rows whose phone
 * numbers and URLs were to be checked, not copied. They were checked: 16550 and 19542
 * are on the Toyota Egypt and Kia Egypt pages, and the Toyota branch address, which the
 * list page does not carry, is on the branch detail that page opens. What no page states
 * for a BMW centre - its city, and a number of its own rather than the network hotline -
 * is left null instead of being filled in.
 *
 * The 90 are not businesses. They carry a market and a city and nothing else - no
 * address, no phone, no coordinates - and `is_placeholder` is true, which the table's
 * check turns into a promise: a placeholder can never be verified and never holds
 * contact data. They exist so the map and the list have something to lay out before the
 * outreach work in a later package fills them.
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

export interface PlaceholderCenter {
  code: string;
  name: string;
  nameAr: string;
  market: string;
  city: string;
}

/** The day every row below was read. A row says when, because "verified" has a date. */
export const SOURCE_FETCHED_AT = '2026-12-16';
export const EXPECTED_CENTERS = 100;
export const EXPECTED_VERIFIED = 10;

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

export const PLACEHOLDERS: readonly PlaceholderCenter[] = [
  {
    code: 'placeholder-01',
    name: 'Placeholder service center 01 (Cairo)',
    nameAr: 'عنصر نائب لمركز خدمة 01 (القاهرة)',
    market: 'EG',
    city: 'Cairo',
  },
  {
    code: 'placeholder-02',
    name: 'Placeholder service center 02 (Alexandria)',
    nameAr: 'عنصر نائب لمركز خدمة 02 (الإسكندرية)',
    market: 'EG',
    city: 'Alexandria',
  },
  {
    code: 'placeholder-03',
    name: 'Placeholder service center 03 (Giza)',
    nameAr: 'عنصر نائب لمركز خدمة 03 (الجيزة)',
    market: 'EG',
    city: 'Giza',
  },
  {
    code: 'placeholder-04',
    name: 'Placeholder service center 04 (Mansoura)',
    nameAr: 'عنصر نائب لمركز خدمة 04 (المنصورة)',
    market: 'EG',
    city: 'Mansoura',
  },
  {
    code: 'placeholder-05',
    name: 'Placeholder service center 05 (Tanta)',
    nameAr: 'عنصر نائب لمركز خدمة 05 (طنطا)',
    market: 'EG',
    city: 'Tanta',
  },
  {
    code: 'placeholder-06',
    name: 'Placeholder service center 06 (Dubai)',
    nameAr: 'عنصر نائب لمركز خدمة 06 (دبي)',
    market: 'AE',
    city: 'Dubai',
  },
  {
    code: 'placeholder-07',
    name: 'Placeholder service center 07 (Abu Dhabi)',
    nameAr: 'عنصر نائب لمركز خدمة 07 (أبو ظبي)',
    market: 'AE',
    city: 'Abu Dhabi',
  },
  {
    code: 'placeholder-08',
    name: 'Placeholder service center 08 (Sharjah)',
    nameAr: 'عنصر نائب لمركز خدمة 08 (الشارقة)',
    market: 'AE',
    city: 'Sharjah',
  },
  {
    code: 'placeholder-09',
    name: 'Placeholder service center 09 (Riyadh)',
    nameAr: 'عنصر نائب لمركز خدمة 09 (الرياض)',
    market: 'SA',
    city: 'Riyadh',
  },
  {
    code: 'placeholder-10',
    name: 'Placeholder service center 10 (Jeddah)',
    nameAr: 'عنصر نائب لمركز خدمة 10 (جدة)',
    market: 'SA',
    city: 'Jeddah',
  },
  {
    code: 'placeholder-11',
    name: 'Placeholder service center 11 (Dammam)',
    nameAr: 'عنصر نائب لمركز خدمة 11 (الدمام)',
    market: 'SA',
    city: 'Dammam',
  },
  {
    code: 'placeholder-12',
    name: 'Placeholder service center 12 (Cairo)',
    nameAr: 'عنصر نائب لمركز خدمة 12 (القاهرة)',
    market: 'EG',
    city: 'Cairo',
  },
  {
    code: 'placeholder-13',
    name: 'Placeholder service center 13 (Alexandria)',
    nameAr: 'عنصر نائب لمركز خدمة 13 (الإسكندرية)',
    market: 'EG',
    city: 'Alexandria',
  },
  {
    code: 'placeholder-14',
    name: 'Placeholder service center 14 (Giza)',
    nameAr: 'عنصر نائب لمركز خدمة 14 (الجيزة)',
    market: 'EG',
    city: 'Giza',
  },
  {
    code: 'placeholder-15',
    name: 'Placeholder service center 15 (Mansoura)',
    nameAr: 'عنصر نائب لمركز خدمة 15 (المنصورة)',
    market: 'EG',
    city: 'Mansoura',
  },
  {
    code: 'placeholder-16',
    name: 'Placeholder service center 16 (Tanta)',
    nameAr: 'عنصر نائب لمركز خدمة 16 (طنطا)',
    market: 'EG',
    city: 'Tanta',
  },
  {
    code: 'placeholder-17',
    name: 'Placeholder service center 17 (Dubai)',
    nameAr: 'عنصر نائب لمركز خدمة 17 (دبي)',
    market: 'AE',
    city: 'Dubai',
  },
  {
    code: 'placeholder-18',
    name: 'Placeholder service center 18 (Abu Dhabi)',
    nameAr: 'عنصر نائب لمركز خدمة 18 (أبو ظبي)',
    market: 'AE',
    city: 'Abu Dhabi',
  },
  {
    code: 'placeholder-19',
    name: 'Placeholder service center 19 (Sharjah)',
    nameAr: 'عنصر نائب لمركز خدمة 19 (الشارقة)',
    market: 'AE',
    city: 'Sharjah',
  },
  {
    code: 'placeholder-20',
    name: 'Placeholder service center 20 (Riyadh)',
    nameAr: 'عنصر نائب لمركز خدمة 20 (الرياض)',
    market: 'SA',
    city: 'Riyadh',
  },
  {
    code: 'placeholder-21',
    name: 'Placeholder service center 21 (Jeddah)',
    nameAr: 'عنصر نائب لمركز خدمة 21 (جدة)',
    market: 'SA',
    city: 'Jeddah',
  },
  {
    code: 'placeholder-22',
    name: 'Placeholder service center 22 (Dammam)',
    nameAr: 'عنصر نائب لمركز خدمة 22 (الدمام)',
    market: 'SA',
    city: 'Dammam',
  },
  {
    code: 'placeholder-23',
    name: 'Placeholder service center 23 (Cairo)',
    nameAr: 'عنصر نائب لمركز خدمة 23 (القاهرة)',
    market: 'EG',
    city: 'Cairo',
  },
  {
    code: 'placeholder-24',
    name: 'Placeholder service center 24 (Alexandria)',
    nameAr: 'عنصر نائب لمركز خدمة 24 (الإسكندرية)',
    market: 'EG',
    city: 'Alexandria',
  },
  {
    code: 'placeholder-25',
    name: 'Placeholder service center 25 (Giza)',
    nameAr: 'عنصر نائب لمركز خدمة 25 (الجيزة)',
    market: 'EG',
    city: 'Giza',
  },
  {
    code: 'placeholder-26',
    name: 'Placeholder service center 26 (Mansoura)',
    nameAr: 'عنصر نائب لمركز خدمة 26 (المنصورة)',
    market: 'EG',
    city: 'Mansoura',
  },
  {
    code: 'placeholder-27',
    name: 'Placeholder service center 27 (Tanta)',
    nameAr: 'عنصر نائب لمركز خدمة 27 (طنطا)',
    market: 'EG',
    city: 'Tanta',
  },
  {
    code: 'placeholder-28',
    name: 'Placeholder service center 28 (Dubai)',
    nameAr: 'عنصر نائب لمركز خدمة 28 (دبي)',
    market: 'AE',
    city: 'Dubai',
  },
  {
    code: 'placeholder-29',
    name: 'Placeholder service center 29 (Abu Dhabi)',
    nameAr: 'عنصر نائب لمركز خدمة 29 (أبو ظبي)',
    market: 'AE',
    city: 'Abu Dhabi',
  },
  {
    code: 'placeholder-30',
    name: 'Placeholder service center 30 (Sharjah)',
    nameAr: 'عنصر نائب لمركز خدمة 30 (الشارقة)',
    market: 'AE',
    city: 'Sharjah',
  },
  {
    code: 'placeholder-31',
    name: 'Placeholder service center 31 (Riyadh)',
    nameAr: 'عنصر نائب لمركز خدمة 31 (الرياض)',
    market: 'SA',
    city: 'Riyadh',
  },
  {
    code: 'placeholder-32',
    name: 'Placeholder service center 32 (Jeddah)',
    nameAr: 'عنصر نائب لمركز خدمة 32 (جدة)',
    market: 'SA',
    city: 'Jeddah',
  },
  {
    code: 'placeholder-33',
    name: 'Placeholder service center 33 (Dammam)',
    nameAr: 'عنصر نائب لمركز خدمة 33 (الدمام)',
    market: 'SA',
    city: 'Dammam',
  },
  {
    code: 'placeholder-34',
    name: 'Placeholder service center 34 (Cairo)',
    nameAr: 'عنصر نائب لمركز خدمة 34 (القاهرة)',
    market: 'EG',
    city: 'Cairo',
  },
  {
    code: 'placeholder-35',
    name: 'Placeholder service center 35 (Alexandria)',
    nameAr: 'عنصر نائب لمركز خدمة 35 (الإسكندرية)',
    market: 'EG',
    city: 'Alexandria',
  },
  {
    code: 'placeholder-36',
    name: 'Placeholder service center 36 (Giza)',
    nameAr: 'عنصر نائب لمركز خدمة 36 (الجيزة)',
    market: 'EG',
    city: 'Giza',
  },
  {
    code: 'placeholder-37',
    name: 'Placeholder service center 37 (Mansoura)',
    nameAr: 'عنصر نائب لمركز خدمة 37 (المنصورة)',
    market: 'EG',
    city: 'Mansoura',
  },
  {
    code: 'placeholder-38',
    name: 'Placeholder service center 38 (Tanta)',
    nameAr: 'عنصر نائب لمركز خدمة 38 (طنطا)',
    market: 'EG',
    city: 'Tanta',
  },
  {
    code: 'placeholder-39',
    name: 'Placeholder service center 39 (Dubai)',
    nameAr: 'عنصر نائب لمركز خدمة 39 (دبي)',
    market: 'AE',
    city: 'Dubai',
  },
  {
    code: 'placeholder-40',
    name: 'Placeholder service center 40 (Abu Dhabi)',
    nameAr: 'عنصر نائب لمركز خدمة 40 (أبو ظبي)',
    market: 'AE',
    city: 'Abu Dhabi',
  },
  {
    code: 'placeholder-41',
    name: 'Placeholder service center 41 (Sharjah)',
    nameAr: 'عنصر نائب لمركز خدمة 41 (الشارقة)',
    market: 'AE',
    city: 'Sharjah',
  },
  {
    code: 'placeholder-42',
    name: 'Placeholder service center 42 (Riyadh)',
    nameAr: 'عنصر نائب لمركز خدمة 42 (الرياض)',
    market: 'SA',
    city: 'Riyadh',
  },
  {
    code: 'placeholder-43',
    name: 'Placeholder service center 43 (Jeddah)',
    nameAr: 'عنصر نائب لمركز خدمة 43 (جدة)',
    market: 'SA',
    city: 'Jeddah',
  },
  {
    code: 'placeholder-44',
    name: 'Placeholder service center 44 (Dammam)',
    nameAr: 'عنصر نائب لمركز خدمة 44 (الدمام)',
    market: 'SA',
    city: 'Dammam',
  },
  {
    code: 'placeholder-45',
    name: 'Placeholder service center 45 (Cairo)',
    nameAr: 'عنصر نائب لمركز خدمة 45 (القاهرة)',
    market: 'EG',
    city: 'Cairo',
  },
  {
    code: 'placeholder-46',
    name: 'Placeholder service center 46 (Alexandria)',
    nameAr: 'عنصر نائب لمركز خدمة 46 (الإسكندرية)',
    market: 'EG',
    city: 'Alexandria',
  },
  {
    code: 'placeholder-47',
    name: 'Placeholder service center 47 (Giza)',
    nameAr: 'عنصر نائب لمركز خدمة 47 (الجيزة)',
    market: 'EG',
    city: 'Giza',
  },
  {
    code: 'placeholder-48',
    name: 'Placeholder service center 48 (Mansoura)',
    nameAr: 'عنصر نائب لمركز خدمة 48 (المنصورة)',
    market: 'EG',
    city: 'Mansoura',
  },
  {
    code: 'placeholder-49',
    name: 'Placeholder service center 49 (Tanta)',
    nameAr: 'عنصر نائب لمركز خدمة 49 (طنطا)',
    market: 'EG',
    city: 'Tanta',
  },
  {
    code: 'placeholder-50',
    name: 'Placeholder service center 50 (Dubai)',
    nameAr: 'عنصر نائب لمركز خدمة 50 (دبي)',
    market: 'AE',
    city: 'Dubai',
  },
  {
    code: 'placeholder-51',
    name: 'Placeholder service center 51 (Abu Dhabi)',
    nameAr: 'عنصر نائب لمركز خدمة 51 (أبو ظبي)',
    market: 'AE',
    city: 'Abu Dhabi',
  },
  {
    code: 'placeholder-52',
    name: 'Placeholder service center 52 (Sharjah)',
    nameAr: 'عنصر نائب لمركز خدمة 52 (الشارقة)',
    market: 'AE',
    city: 'Sharjah',
  },
  {
    code: 'placeholder-53',
    name: 'Placeholder service center 53 (Riyadh)',
    nameAr: 'عنصر نائب لمركز خدمة 53 (الرياض)',
    market: 'SA',
    city: 'Riyadh',
  },
  {
    code: 'placeholder-54',
    name: 'Placeholder service center 54 (Jeddah)',
    nameAr: 'عنصر نائب لمركز خدمة 54 (جدة)',
    market: 'SA',
    city: 'Jeddah',
  },
  {
    code: 'placeholder-55',
    name: 'Placeholder service center 55 (Dammam)',
    nameAr: 'عنصر نائب لمركز خدمة 55 (الدمام)',
    market: 'SA',
    city: 'Dammam',
  },
  {
    code: 'placeholder-56',
    name: 'Placeholder service center 56 (Cairo)',
    nameAr: 'عنصر نائب لمركز خدمة 56 (القاهرة)',
    market: 'EG',
    city: 'Cairo',
  },
  {
    code: 'placeholder-57',
    name: 'Placeholder service center 57 (Alexandria)',
    nameAr: 'عنصر نائب لمركز خدمة 57 (الإسكندرية)',
    market: 'EG',
    city: 'Alexandria',
  },
  {
    code: 'placeholder-58',
    name: 'Placeholder service center 58 (Giza)',
    nameAr: 'عنصر نائب لمركز خدمة 58 (الجيزة)',
    market: 'EG',
    city: 'Giza',
  },
  {
    code: 'placeholder-59',
    name: 'Placeholder service center 59 (Mansoura)',
    nameAr: 'عنصر نائب لمركز خدمة 59 (المنصورة)',
    market: 'EG',
    city: 'Mansoura',
  },
  {
    code: 'placeholder-60',
    name: 'Placeholder service center 60 (Tanta)',
    nameAr: 'عنصر نائب لمركز خدمة 60 (طنطا)',
    market: 'EG',
    city: 'Tanta',
  },
  {
    code: 'placeholder-61',
    name: 'Placeholder service center 61 (Dubai)',
    nameAr: 'عنصر نائب لمركز خدمة 61 (دبي)',
    market: 'AE',
    city: 'Dubai',
  },
  {
    code: 'placeholder-62',
    name: 'Placeholder service center 62 (Abu Dhabi)',
    nameAr: 'عنصر نائب لمركز خدمة 62 (أبو ظبي)',
    market: 'AE',
    city: 'Abu Dhabi',
  },
  {
    code: 'placeholder-63',
    name: 'Placeholder service center 63 (Sharjah)',
    nameAr: 'عنصر نائب لمركز خدمة 63 (الشارقة)',
    market: 'AE',
    city: 'Sharjah',
  },
  {
    code: 'placeholder-64',
    name: 'Placeholder service center 64 (Riyadh)',
    nameAr: 'عنصر نائب لمركز خدمة 64 (الرياض)',
    market: 'SA',
    city: 'Riyadh',
  },
  {
    code: 'placeholder-65',
    name: 'Placeholder service center 65 (Jeddah)',
    nameAr: 'عنصر نائب لمركز خدمة 65 (جدة)',
    market: 'SA',
    city: 'Jeddah',
  },
  {
    code: 'placeholder-66',
    name: 'Placeholder service center 66 (Dammam)',
    nameAr: 'عنصر نائب لمركز خدمة 66 (الدمام)',
    market: 'SA',
    city: 'Dammam',
  },
  {
    code: 'placeholder-67',
    name: 'Placeholder service center 67 (Cairo)',
    nameAr: 'عنصر نائب لمركز خدمة 67 (القاهرة)',
    market: 'EG',
    city: 'Cairo',
  },
  {
    code: 'placeholder-68',
    name: 'Placeholder service center 68 (Alexandria)',
    nameAr: 'عنصر نائب لمركز خدمة 68 (الإسكندرية)',
    market: 'EG',
    city: 'Alexandria',
  },
  {
    code: 'placeholder-69',
    name: 'Placeholder service center 69 (Giza)',
    nameAr: 'عنصر نائب لمركز خدمة 69 (الجيزة)',
    market: 'EG',
    city: 'Giza',
  },
  {
    code: 'placeholder-70',
    name: 'Placeholder service center 70 (Mansoura)',
    nameAr: 'عنصر نائب لمركز خدمة 70 (المنصورة)',
    market: 'EG',
    city: 'Mansoura',
  },
  {
    code: 'placeholder-71',
    name: 'Placeholder service center 71 (Tanta)',
    nameAr: 'عنصر نائب لمركز خدمة 71 (طنطا)',
    market: 'EG',
    city: 'Tanta',
  },
  {
    code: 'placeholder-72',
    name: 'Placeholder service center 72 (Dubai)',
    nameAr: 'عنصر نائب لمركز خدمة 72 (دبي)',
    market: 'AE',
    city: 'Dubai',
  },
  {
    code: 'placeholder-73',
    name: 'Placeholder service center 73 (Abu Dhabi)',
    nameAr: 'عنصر نائب لمركز خدمة 73 (أبو ظبي)',
    market: 'AE',
    city: 'Abu Dhabi',
  },
  {
    code: 'placeholder-74',
    name: 'Placeholder service center 74 (Sharjah)',
    nameAr: 'عنصر نائب لمركز خدمة 74 (الشارقة)',
    market: 'AE',
    city: 'Sharjah',
  },
  {
    code: 'placeholder-75',
    name: 'Placeholder service center 75 (Riyadh)',
    nameAr: 'عنصر نائب لمركز خدمة 75 (الرياض)',
    market: 'SA',
    city: 'Riyadh',
  },
  {
    code: 'placeholder-76',
    name: 'Placeholder service center 76 (Jeddah)',
    nameAr: 'عنصر نائب لمركز خدمة 76 (جدة)',
    market: 'SA',
    city: 'Jeddah',
  },
  {
    code: 'placeholder-77',
    name: 'Placeholder service center 77 (Dammam)',
    nameAr: 'عنصر نائب لمركز خدمة 77 (الدمام)',
    market: 'SA',
    city: 'Dammam',
  },
  {
    code: 'placeholder-78',
    name: 'Placeholder service center 78 (Cairo)',
    nameAr: 'عنصر نائب لمركز خدمة 78 (القاهرة)',
    market: 'EG',
    city: 'Cairo',
  },
  {
    code: 'placeholder-79',
    name: 'Placeholder service center 79 (Alexandria)',
    nameAr: 'عنصر نائب لمركز خدمة 79 (الإسكندرية)',
    market: 'EG',
    city: 'Alexandria',
  },
  {
    code: 'placeholder-80',
    name: 'Placeholder service center 80 (Giza)',
    nameAr: 'عنصر نائب لمركز خدمة 80 (الجيزة)',
    market: 'EG',
    city: 'Giza',
  },
  {
    code: 'placeholder-81',
    name: 'Placeholder service center 81 (Mansoura)',
    nameAr: 'عنصر نائب لمركز خدمة 81 (المنصورة)',
    market: 'EG',
    city: 'Mansoura',
  },
  {
    code: 'placeholder-82',
    name: 'Placeholder service center 82 (Tanta)',
    nameAr: 'عنصر نائب لمركز خدمة 82 (طنطا)',
    market: 'EG',
    city: 'Tanta',
  },
  {
    code: 'placeholder-83',
    name: 'Placeholder service center 83 (Dubai)',
    nameAr: 'عنصر نائب لمركز خدمة 83 (دبي)',
    market: 'AE',
    city: 'Dubai',
  },
  {
    code: 'placeholder-84',
    name: 'Placeholder service center 84 (Abu Dhabi)',
    nameAr: 'عنصر نائب لمركز خدمة 84 (أبو ظبي)',
    market: 'AE',
    city: 'Abu Dhabi',
  },
  {
    code: 'placeholder-85',
    name: 'Placeholder service center 85 (Sharjah)',
    nameAr: 'عنصر نائب لمركز خدمة 85 (الشارقة)',
    market: 'AE',
    city: 'Sharjah',
  },
  {
    code: 'placeholder-86',
    name: 'Placeholder service center 86 (Riyadh)',
    nameAr: 'عنصر نائب لمركز خدمة 86 (الرياض)',
    market: 'SA',
    city: 'Riyadh',
  },
  {
    code: 'placeholder-87',
    name: 'Placeholder service center 87 (Jeddah)',
    nameAr: 'عنصر نائب لمركز خدمة 87 (جدة)',
    market: 'SA',
    city: 'Jeddah',
  },
  {
    code: 'placeholder-88',
    name: 'Placeholder service center 88 (Dammam)',
    nameAr: 'عنصر نائب لمركز خدمة 88 (الدمام)',
    market: 'SA',
    city: 'Dammam',
  },
  {
    code: 'placeholder-89',
    name: 'Placeholder service center 89 (Cairo)',
    nameAr: 'عنصر نائب لمركز خدمة 89 (القاهرة)',
    market: 'EG',
    city: 'Cairo',
  },
  {
    code: 'placeholder-90',
    name: 'Placeholder service center 90 (Alexandria)',
    nameAr: 'عنصر نائب لمركز خدمة 90 (الإسكندرية)',
    market: 'EG',
    city: 'Alexandria',
  },
];

export const PLACEHOLDER_SOURCE_KEY = 'vision-placeholder-registry';

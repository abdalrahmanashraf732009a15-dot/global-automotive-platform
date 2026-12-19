/** Data in this file is reviewed against exact source pages; see README.md. */
import type { CenterInput, CenterOverride, CenterSource } from './centers.js';

export const WP45B_CITY_AR_SOURCES = {
  'ar-wiki-cities-eg': {
    title: 'قائمة مدن مصر (Arabic Wikipedia)',
    url: 'https://ar.wikipedia.org/wiki/%D9%82%D8%A7%D8%A6%D9%85%D8%A9_%D9%85%D8%AF%D9%86_%D9%85%D8%B5%D8%B1',
    type: 'city_reference',
  },
  'ar-wiki-abu-rawash': {
    title: 'أبو رواش (Arabic Wikipedia)',
    url: 'https://ar.wikipedia.org/wiki/%D8%A3%D8%A8%D9%88_%D8%B1%D9%88%D8%A7%D8%B4',
    type: 'city_reference',
  },
  'ar-wiki-qatameya': {
    title: 'القطامية (Arabic Wikipedia)',
    url: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D9%82%D8%B7%D8%A7%D9%85%D9%8A%D8%A9',
    type: 'city_reference',
  },
  'ar-wiki-manial': {
    title: 'المنيل (Arabic Wikipedia)',
    url: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D9%85%D9%86%D9%8A%D9%84',
    type: 'city_reference',
  },
  'ar-wiki-bani-ghalib': {
    title: 'بني غالب (Arabic Wikipedia)',
    url: 'https://ar.wikipedia.org/wiki/%D8%A8%D9%86%D9%8A_%D8%BA%D8%A7%D9%84%D8%A8',
    type: 'city_reference',
  },
  'ar-wiki-moharam-bek': {
    title: 'محرم بك (الإسكندرية) (Arabic Wikipedia)',
    url: 'https://ar.wikipedia.org/wiki/%D9%85%D8%AD%D8%B1%D9%85_%D8%A8%D9%83_%D8%A7%D9%84%D8%A5%D8%B3%D9%83%D9%86%D8%AF%D8%B1%D9%8A%D8%A9',
    type: 'city_reference',
  },
  'ar-wiki-rehab': {
    title: 'الرحاب (القاهرة) (Arabic Wikipedia)',
    url: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D8%B1%D8%AD%D8%A7%D8%A8_%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9',
    type: 'city_reference',
  },
  'toyota-eg-feed-ar': {
    title: 'Toyota Egypt locator feed (Arabic)',
    url: 'https://toyota.com.eg/ar/api/v1/locations/?per_page=-1',
    type: 'official_dealer',
  },
  'mitsubishi-eg-dealer-locator-ar': {
    title: 'Mitsubishi Egypt dealer locator (Arabic)',
    url: 'https://www.mitsubishimotors-eg.com/ar/buy/dealer-locator',
    type: 'official_dealer',
  },
} as const;

export const WP45B_SOURCES = {
  ...WP45B_CITY_AR_SOURCES,
  'toyota-eg-feed': {
    title: 'Toyota Egypt locator feed',
    url: 'https://toyota.com.eg/en/api/v1/locations/?per_page=-1',
    type: 'official_dealer',
    locatorUrl: 'https://toyota.com.eg/en/locations',
  },
  'renault-eg-feed': {
    title: 'Renault Egypt EIM public locator feed',
    url: 'https://rsidealerlocator.makolab.pl/service/dealers.svc/dealers/eg',
    type: 'official_dealer',
    locatorUrl: 'https://www.renault.com.eg/RenaultNetwork.html',
  },
  'renault-eg-services': {
    title: 'Renault Egypt EIM locator service definitions',
    url: 'https://rsidealerlocator.makolab.pl/service/dealers.svc/services/eg',
    type: 'official_dealer',
    locatorUrl: 'https://www.renault.com.eg/RenaultNetwork.html',
  },
  'ford-eg-branches': {
    title: 'Ford Egypt / Auto Jameel branches',
    url: 'https://www.fordegypt.com/branches',
    type: 'official_dealer',
  },
  'opel-eg-branches': {
    title: 'Opel Egypt dealer locator',
    url: 'https://www.opelegypt.net/en/tools/opel-locate-dealer.html',
    type: 'official_dealer',
  },
  'opel-eg-contact': {
    title: 'Opel Egypt contact',
    url: 'https://www.opelegypt.net/en/tools/contact.html',
    type: 'official_dealer',
  },
  'honda-eg-locations': {
    title: 'Honda Egypt locations',
    url: 'https://hondaegypt.com.eg/locations',
    type: 'official_dealer',
  },
  'kia-eg-service-1': {
    title: 'Kia Egypt service locator page 1',
    url: 'https://www.kia.com.eg/dealers?category=3',
    type: 'official_dealer',
  },
  'kia-eg-service-2': {
    title: 'Kia Egypt service locator page 2',
    url: 'https://www.kia.com.eg/dealers?category=3&page=2',
    type: 'official_dealer',
  },
  'kia-eg-service-3': {
    title: 'Kia Egypt service locator page 3',
    url: 'https://www.kia.com.eg/dealers?category=3&page=3',
    type: 'official_dealer',
  },
  'kia-eg-service-ar-1': {
    title: 'Kia Egypt service locator page 1 (Arabic)',
    url: 'https://www.kia.com.eg/ar/dealers?category=3',
    type: 'official_dealer',
  },
  'gb-auto-service': {
    title: 'GB Auto passenger cars after-sales locator',
    url: 'https://www.gb-auto.com/en/after_sales/',
    type: 'official_dealer',
  },
  'french-motors-service': {
    title: 'French Motors Service branch hours',
    url: 'https://www.frenchmotors.org/',
    type: 'operator_site',
  },
  'kia-eg-sheraton-map': {
    title: 'Kia Egypt’s linked Sheraton Google Maps listing',
    url: 'https://maps.app.goo.gl/jA6qR9X5YoMaRwDr7?g_st=iw',
    type: 'google_maps',
  },
  'kia-eg-madinaty-map': {
    title: 'Kia Egypt’s linked Madinaty Google Maps listing',
    url: 'https://maps.app.goo.gl/bDAxmzKx1mw2xzaKA?g_st=iw',
    type: 'google_maps',
  },
  'kia-eg-mokattam-map': {
    title: 'Kia Egypt’s linked Mokattam Google Maps listing',
    url: 'https://maps.app.goo.gl/ZQtJDstjQZrFxJAf9?g_st=ic',
    type: 'google_maps',
  },
  'toyota-eg-alamein-season': {
    title: 'Toyota Egypt Alamein seasonal service notice (2024)',
    url: 'https://toyota.com.eg/en/newsroom/single/your-service-in-sahel-by-toyota-egypt-in-chillout-station-in-alamein',
    type: 'official_dealer',
  },
} as const satisfies Readonly<Record<string, CenterSource>>;

export const WP45B_NEW: readonly CenterInput[] = [
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Egypt - El Alamein',
    nameAr: 'تويوتا مصر - العلمين',
    brand: 'Toyota',
    market: 'EG',
    city: 'El Alamein City',
    address: 'North Coast - El Alamein City Chill Out Gas Station',
    phone: '01203004904',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt lists this branch for vehicle maintenance and describes it as seasonal; confirm dates before travelling.',
    pageStates: {
      name: 'Toyota Egypt - El Alamein | Service',
      address: 'North Coast - El Alamein City Chill Out Gas Station',
      city: 'North Coast - El Alamein City Chill Out Gas Station',
      phone: '01203004904',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Toyota Egypt - El Alamein | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
    support: [
      {
        sourceKey: 'toyota-eg-alamein-season',
        fetchedAt: '2026-12-18',
        quote: 'the seasonal service center offers:',
      },
    ],
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Egypt - Abu Rawash',
    nameAr: null,
    brand: 'Toyota',
    market: 'EG',
    city: 'Abou Rawash',
    address: '28, Ring Road, Al Kom Al Akhdar, Abou Rawash,',
    phone: '16550',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Toyota Egypt - Abu Rawash | Service',
      address: '28, Ring Road, Al Kom Al Akhdar, Abou Rawash,',
      city: '28, Ring Road, Al Kom Al Akhdar, Abou Rawash,',
      phone: '16550',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Toyota Egypt - Abu Rawash | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Egypt - Moharam Beik',
    nameAr: 'تويوتا مصر - محرم بك',
    brand: 'Toyota',
    market: 'EG',
    city: 'Moharem Bek',
    address: 'El Manshia El Gedida Industrial Zone -Moharem Bek',
    phone: '16550',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Toyota Egypt - Moharam Beik | Service',
      address: 'El Manshia El Gedida Industrial Zone -Moharem Bek',
      city: 'El Manshia El Gedida Industrial Zone -Moharem Bek',
      phone: '16550',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Toyota Egypt - Moharam Beik | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Egypt - Sharm El Sheikh',
    nameAr: 'تويوتا مصر - شرم الشيخ',
    brand: 'Toyota',
    market: 'EG',
    city: 'Sharm El Sheikh',
    address: null,
    phone: '16550',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Toyota Egypt - Sharm El Sheikh | Service',
      address: null,
      city: 'Toyota Egypt - Sharm El Sheikh',
      phone: '16550',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Toyota Egypt - Sharm El Sheikh | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
      address:
        'The official locator identifies only the Sharm El Sheikh district and governorate, not the workshop address.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Egypt - Ismailia',
    nameAr: 'تويوتا مصر - الإسماعيلية',
    brand: 'Toyota',
    market: 'EG',
    city: 'Ismailia',
    address: 'Ismailia - el-zakazik rd, al ismailia, ismailia',
    phone: '16550',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Toyota Egypt - Ismailia | Service',
      address: 'Ismailia - el-zakazik rd, al ismailia, ismailia',
      city: 'Ismailia - el-zakazik rd, al ismailia, ismailia',
      phone: '16550',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Toyota Egypt - Ismailia | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Egypt - Sadat',
    nameAr: 'تويوتا مصر - السادات',
    brand: 'Toyota',
    market: 'EG',
    city: 'el sadat city',
    address: 'el sadat city desert, el beheira governorate, egypt',
    phone: '16550',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Toyota Egypt - Sadat | Service',
      address: 'el sadat city desert, el beheira governorate, egypt',
      city: 'el sadat city desert, el beheira governorate, egypt',
      phone: '16550',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Toyota Egypt - Sadat | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Egypt - Mansoura',
    nameAr: 'تويوتا مصر - المنصورة',
    brand: 'Toyota',
    market: 'EG',
    city: 'Mansoura',
    address: 'Wataneya Station - Mohamed Shahin st., Mansoura',
    phone: '16550',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Toyota Egypt - Mansoura | Service',
      address: 'Wataneya Station - Mohamed Shahin st., Mansoura',
      city: 'Wataneya Station - Mohamed Shahin st., Mansoura',
      phone: '16550',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Toyota Egypt - Mansoura | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Service - Abo Samra For Cars (Al-Arish)',
    nameAr: null,
    brand: 'Toyota',
    market: 'EG',
    city: 'Al-Arish',
    address: 'First of 20th Street - Al-Zikhri - Al-Arish - North Sinai',
    phone: '01099470016',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Abo Samra For Cars | Service',
      address: 'First of 20th Street - Al-Zikhri - Al-Arish - North Sinai',
      city: 'First of 20th Street - Al-Zikhri - Al-Arish - North Sinai',
      phone: '01099470016',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Abo Samra For Cars | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Service - UNITED AUTOMOTIVE CO.FOR CAR (Tanta)',
    nameAr: null,
    brand: 'Toyota',
    market: 'EG',
    city: 'Tanta',
    address: '112 Kilo Agriculture Alexandria Cairo Road - Kafr El Sheikh Entrance - Tanta',
    phone: '16745',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'UNITED AUTOMOTIVE CO.FOR CAR | Service',
      address: '112 Kilo Agriculture Alexandria Cairo Road - Kafr El Sheikh Entrance - Tanta',
      city: '112 Kilo Agriculture Alexandria Cairo Road - Kafr El Sheikh Entrance - Tanta',
      phone: '16745',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | UNITED AUTOMOTIVE CO.FOR CAR | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Service - Professional Auto (Suez)',
    nameAr: null,
    brand: 'Toyota',
    market: 'EG',
    city: 'Suez',
    address: 'Old Industrial Zone, Ismalia-Suez Road',
    phone: '01001616340',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Professional Auto | Service',
      address: 'Old Industrial Zone, Ismalia-Suez Road',
      city: 'Old Industrial Zone, Ismalia-Suez Road',
      phone: '01001616340',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Professional Auto | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Service - Abou Heta for I&E. & T. Cars (Hurgada)',
    nameAr: null,
    brand: 'Toyota',
    market: 'EG',
    city: 'Hurgada',
    address: 'Juhaina Sq., Ring Road, Hurgada',
    phone: '01122228177',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Abou Heta for I&E. & T. Cars | Service',
      address: 'Juhaina Sq., Ring Road, Hurgada',
      city: 'Juhaina Sq., Ring Road, Hurgada',
      phone: '01122228177',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Abou Heta for I&E. & T. Cars | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Service - Abou Heta for I&E. & T. Cars (Beba)',
    nameAr: null,
    brand: 'Toyota',
    market: 'EG',
    city: 'Beba',
    address: 'Cairo-Aswan Agricultural Road - Beba Center.',
    phone: '01062201414',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Abou Heta for I&E. & T. Cars | Service',
      address: 'Cairo-Aswan Agricultural Road - Beba Center.',
      city: 'Cairo-Aswan Agricultural Road - Beba Center.',
      phone: '01062201414',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Abou Heta for I&E. & T. Cars | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Service - GAM (Katameya)',
    nameAr: null,
    brand: 'Toyota',
    market: 'EG',
    city: 'Katameya',
    address: 'Katameya - Ain Sukhna Road - in front of Petrojet Company',
    phone: '01222115066',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'GAM | Service',
      address: 'Katameya - Ain Sukhna Road - in front of Petrojet Company',
      city: 'Katameya - Ain Sukhna Road - in front of Petrojet Company',
      phone: '01222115066',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | GAM | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Egypt - El Dokki',
    nameAr: 'تويوتا مصر - الدقي',
    brand: 'Toyota',
    market: 'EG',
    city: 'Dokki',
    address: 'Chillout station – Dokki St. – Dokki – Giza',
    phone: '16550',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Toyota Egypt - El Dokki | Service',
      address: 'Chillout station – Dokki St. – Dokki – Giza',
      city: 'Chillout station – Dokki St. – Dokki – Giza',
      phone: '16550',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Toyota Egypt - El Dokki | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Egypt - Maadi',
    nameAr: 'تويوتا مصر - المعادي',
    brand: 'Toyota',
    market: 'EG',
    city: 'Cairo',
    address: 'Chillout station – El Nasr Road – Maadi Autostrad – Cairo',
    phone: '16550',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Toyota Egypt - Maadi | Service',
      address: 'Chillout station – El Nasr Road – Maadi Autostrad – Cairo',
      city: 'Chillout station – El Nasr Road – Maadi Autostrad – Cairo',
      phone: '16550',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Toyota Egypt - Maadi | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'toyota-eg-feed',
    name: 'Toyota Egypt - Joseph Tito',
    nameAr: 'تويوتا مصر - جوزيف تيتو',
    brand: 'Toyota',
    market: 'EG',
    city: 'Cairo',
    address: 'Chillout Fuel Station, Jozef Tito street, Heliopolis, Cairo.',
    phone: '16550',
    website: 'https://toyota.com.eg/en/locations',
    fetchedAt: '2026-12-18',
    note: 'Toyota Egypt locator feed lists this location for vehicle service.',
    pageStates: {
      name: 'Toyota Egypt - Joseph Tito | Service',
      address: 'Chillout Fuel Station, Jozef Tito street, Heliopolis, Cairo.',
      city: 'Chillout Fuel Station, Jozef Tito street, Heliopolis, Cairo.',
      phone: '16550',
      website: 'https://toyota.com.eg/en/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt | Toyota Egypt - Joseph Tito | Service',
      },
    },
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a published weekly service schedule.',
    },
    fieldSources: {
      website: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt',
      },
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Mohandseen - EIM',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Giza',
    address: '19, 26th of July St., Zamalek Club Trading Wall, Mohandsein, Giza, Egypt',
    phone: '16202',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-02.',
    pageStates: {
      name: 'Egypt - Renault Mohandseen - EIM',
      address: '19, 26th of July St., Zamalek Club Trading Wall, Mohandsein, Giza, Egypt',
      city: 'Giza',
      phone: '16202',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 08:00 - 14:00 / 14:00 - 21:00 | Monday: 08:00 - 14:00 / 14:00 - 21:00 | Tuesday: 08:00 - 14:00 / 14:00 - 21:00 | Wednesday: 08:00 - 14:00 / 14:00 - 21:00 | Thursday: 08:00 - 14:00 / 14:00 - 21:00 | Friday: Closed / 14:00 - 21:00 | Saturday: 08:00 - 14:00 / 14:00 - 21:00',
    },
    openingHours:
      'Sunday: 08:00 - 14:00 / 14:00 - 21:00 | Monday: 08:00 - 14:00 / 14:00 - 21:00 | Tuesday: 08:00 - 14:00 / 14:00 - 21:00 | Wednesday: 08:00 - 14:00 / 14:00 - 21:00 | Thursday: 08:00 - 14:00 / 14:00 - 21:00 | Friday: Closed / 14:00 - 21:00 | Saturday: 08:00 - 14:00 / 14:00 - 21:00',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Mohandseen - EIM',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Obour - EIM',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Obour',
    address: 'Street 200, 1st Industrial Zone, Obour, Cairo, Egypt',
    phone: '16202',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-05.',
    pageStates: {
      name: 'Egypt - Renault Obour - EIM',
      address: 'Street 200, 1st Industrial Zone, Obour, Cairo, Egypt',
      city: 'Street 200, 1st Industrial Zone, Obour, Cairo, Egypt',
      phone: '16202',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 08:00 - 14:00 / 14:00 - 16:30 | Monday: 08:00 - 14:00 / 14:00 - 16:30 | Tuesday: 08:00 - 14:00 / 14:00 - 16:30 | Wednesday: 08:00 - 14:00 / 14:00 - 16:30 | Thursday: 08:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 08:00 - 14:00 / 14:00 - 16:30',
    },
    openingHours:
      'Sunday: 08:00 - 14:00 / 14:00 - 16:30 | Monday: 08:00 - 14:00 / 14:00 - 16:30 | Tuesday: 08:00 - 14:00 / 14:00 - 16:30 | Wednesday: 08:00 - 14:00 / 14:00 - 16:30 | Thursday: 08:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 08:00 - 14:00 / 14:00 - 16:30',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Obour - EIM',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Kattamia - EIM',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Cairo',
    address: 'Plot 8 Kattamia Road Beside Mobil Gas Station,Ring Road Exit, Kattamia, Cairo, Egypt',
    phone: '16202',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-07.',
    pageStates: {
      name: 'Egypt - Renault Kattamia - EIM',
      address:
        'Plot 8 Kattamia Road Beside Mobil Gas Station,Ring Road Exit, Kattamia, Cairo, Egypt',
      city: 'Cairo',
      phone: '16202',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 08:00 - 14:00 / 14:00 - 16:30 | Monday: 08:00 - 14:00 / 14:00 - 16:30 | Tuesday: 08:00 - 14:00 / 14:00 - 16:30 | Wednesday: 08:00 - 14:00 / 14:00 - 16:30 | Thursday: 08:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 08:00 - 14:00 / 14:00 - 16:30',
    },
    openingHours:
      'Sunday: 08:00 - 14:00 / 14:00 - 16:30 | Monday: 08:00 - 14:00 / 14:00 - 16:30 | Tuesday: 08:00 - 14:00 / 14:00 - 16:30 | Wednesday: 08:00 - 14:00 / 14:00 - 16:30 | Thursday: 08:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 08:00 - 14:00 / 14:00 - 16:30',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Kattamia - EIM',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Abu Rawash - EIM',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Abu Rawash',
    address: 'Land No. 77, Industrial Zone, Smart Village Entrance, Abu Rawash, Giza, Egypt',
    phone: '16202',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-08.',
    pageStates: {
      name: 'Egypt - Renault Abu Rawash - EIM',
      address: 'Land No. 77, Industrial Zone, Smart Village Entrance, Abu Rawash, Giza, Egypt',
      city: 'Land No. 77, Industrial Zone, Smart Village Entrance, Abu Rawash, Giza, Egypt',
      phone: '16202',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 08:00 - 14:00 / 14:00 - 16:30 | Monday: 08:00 - 14:00 / 14:00 - 16:30 | Tuesday: 08:00 - 14:00 / 14:00 - 16:30 | Wednesday: 08:00 - 14:00 / 14:00 - 16:30 | Thursday: 08:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 08:00 - 14:00 / 14:00 - 16:30',
    },
    openingHours:
      'Sunday: 08:00 - 14:00 / 14:00 - 16:30 | Monday: 08:00 - 14:00 / 14:00 - 16:30 | Tuesday: 08:00 - 14:00 / 14:00 - 16:30 | Wednesday: 08:00 - 14:00 / 14:00 - 16:30 | Thursday: 08:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 08:00 - 14:00 / 14:00 - 16:30',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Abu Rawash - EIM',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Amerya - EIM',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Amreya',
    address: 'Kilo 24th, Alexandria Cairo Desert Road, Amreya, Alexandria, Egypt',
    phone: '16202',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-11.',
    pageStates: {
      name: 'Egypt - Renault Amerya - EIM',
      address: 'Kilo 24th, Alexandria Cairo Desert Road, Amreya, Alexandria, Egypt',
      city: 'Kilo 24th, Alexandria Cairo Desert Road, Amreya, Alexandria, Egypt',
      phone: '16202',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 08:00 - 14:00 / 14:00 - 16:30 | Monday: 08:00 - 14:00 / 14:00 - 16:30 | Tuesday: 08:00 - 14:00 / 14:00 - 16:30 | Wednesday: 08:00 - 14:00 / 14:00 - 16:30 | Thursday: 08:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 08:00 - 14:00 / 14:00 - 16:30',
    },
    openingHours:
      'Sunday: 08:00 - 14:00 / 14:00 - 16:30 | Monday: 08:00 - 14:00 / 14:00 - 16:30 | Tuesday: 08:00 - 14:00 / 14:00 - 16:30 | Wednesday: 08:00 - 14:00 / 14:00 - 16:30 | Thursday: 08:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 08:00 - 14:00 / 14:00 - 16:30',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Amerya - EIM',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Semoha - EIM',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Alexandria',
    address: 'Mehwar El Mahmodia - Beside Antoniadis Compound, Smoha, Alexandria, Egypt',
    phone: '16202',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-12.',
    pageStates: {
      name: 'Egypt - Renault Semoha - EIM',
      address: 'Mehwar El Mahmodia - Beside Antoniadis Compound, Smoha, Alexandria, Egypt',
      city: 'Alexandria',
      phone: '16202',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 08:00 - 14:00 / 14:00 - 21:00 | Monday: 08:00 - 14:00 / 14:00 - 21:00 | Tuesday: 08:00 - 14:00 / 14:00 - 21:00 | Wednesday: 08:00 - 14:00 / 14:00 - 21:00 | Thursday: 08:00 - 14:00 / 14:00 - 21:00 | Friday: Closed / 14:00 - 22:00 | Saturday: 08:00 - 14:00 / 14:00 - 21:00',
    },
    openingHours:
      'Sunday: 08:00 - 14:00 / 14:00 - 21:00 | Monday: 08:00 - 14:00 / 14:00 - 21:00 | Tuesday: 08:00 - 14:00 / 14:00 - 21:00 | Wednesday: 08:00 - 14:00 / 14:00 - 21:00 | Thursday: 08:00 - 14:00 / 14:00 - 21:00 | Friday: Closed / 14:00 - 22:00 | Saturday: 08:00 - 14:00 / 14:00 - 21:00',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Semoha - EIM',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Arab Mechanics',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Cairo',
    address: '128 Joseph Tito St., El-Nozha, Cairo, Egypt',
    phone: '01111080888',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-35.',
    pageStates: {
      name: 'Egypt - Renault Arab Mechanics - (After Sales Dealer)',
      address: '128 Joseph Tito St., El-Nozha, Cairo, Egypt',
      city: 'Cairo',
      phone: '01111080888',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 10:00 - 14:00 / 14:00 - 22:00 | Monday: 10:00 - 14:00 / 14:00 - 22:00 | Tuesday: 10:00 - 14:00 / 14:00 - 22:00 | Wednesday: 10:00 - 14:00 / 14:00 - 22:00 | Thursday: 10:00 - 14:00 / 14:00 - 22:00 | Friday: 10:00 - 14:00 / 14:00 - 18:00 | Saturday: 10:00 - 14:00 / 14:00 - 22:00',
    },
    openingHours:
      'Sunday: 10:00 - 14:00 / 14:00 - 22:00 | Monday: 10:00 - 14:00 / 14:00 - 22:00 | Tuesday: 10:00 - 14:00 / 14:00 - 22:00 | Wednesday: 10:00 - 14:00 / 14:00 - 22:00 | Thursday: 10:00 - 14:00 / 14:00 - 22:00 | Friday: 10:00 - 14:00 / 14:00 - 18:00 | Saturday: 10:00 - 14:00 / 14:00 - 22:00',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Arab Mechanics - (After Sales Dealer)',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault French Motors - El-Shorouk 2',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'El-Shorouk 2',
    address: '25 Small Industrial Zone, El-Shorouk 2, Cairo, Egypt',
    phone: '01016005115',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-46. For hours, the operator’s branch page takes precedence over the network locator.',
    pageStates: {
      name: 'Egypt - Renault French Motors - (After Sales Dealer)',
      address: '25 Small Industrial Zone, El-Shorouk 2, Cairo, Egypt',
      city: '25 Small Industrial Zone, El-Shorouk 2, Cairo, Egypt',
      phone: '010 160 05 115',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours: '- Friday - Wednesday: 8 Am - 5 Pm - Thursday: 8 Am - 4 Pm',
    },
    openingHours: '- Friday - Wednesday: 8 Am - 5 Pm - Thursday: 8 Am - 4 Pm',
    openingHoursScope: 'service',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault French Motors - (After Sales Dealer)',
      },
    },
    unavailable: {},
    fieldSources: {
      openingHours: {
        sourceKey: 'french-motors-service',
        fetchedAt: '2026-12-18',
        quote: '- Friday - Wednesday: 8 Am - 5 Pm - Thursday: 8 Am - 4 Pm',
      },
    },
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault French Motors - El-Rehab City',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'El-Rehab City',
    address: 'No. 200, Old Market, El-Rehab City, Cairo, Egypt',
    phone: '01016005115',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-47. For hours, the operator’s branch page takes precedence over the network locator.',
    pageStates: {
      name: 'Egypt - Renault French Motors - (After Sales Dealer)',
      address: 'No. 200, Old Market, El-Rehab City, Cairo, Egypt',
      city: 'No. 200, Old Market, El-Rehab City, Cairo, Egypt',
      phone: '010 160 05 115',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours: '- Friday - Wednesday: 8 Am - 5 Pm - Thursday: 8 Am - 4 Pm',
    },
    openingHours: '- Friday - Wednesday: 8 Am - 5 Pm - Thursday: 8 Am - 4 Pm',
    openingHoursScope: 'service',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault French Motors - (After Sales Dealer)',
      },
    },
    unavailable: {},
    fieldSources: {
      openingHours: {
        sourceKey: 'french-motors-service',
        fetchedAt: '2026-12-18',
        quote: '- Friday - Wednesday: 8 Am - 5 Pm - Thursday: 8 Am - 4 Pm',
      },
    },
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Othman Motors',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'El-Haram',
    address: '222, El-Malik Feisal St., El-Haram, Giza, Egypt',
    phone: '0233838204',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-49.',
    pageStates: {
      name: 'Egypt - Renault Othman Motors - (After Sales Dealer)',
      address: '222, El-Malik Feisal St., El-Haram, Giza, Egypt',
      city: '222, El-Malik Feisal St., El-Haram, Giza, Egypt',
      phone: '(02) 338 38 204',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 09:00 - 14:00 / 14:00 - 18:00 | Monday: 09:00 - 14:00 / 14:00 - 18:00 | Tuesday: 09:00 - 14:00 / 14:00 - 18:00 | Wednesday: 09:00 - 14:00 / 14:00 - 18:00 | Thursday: 09:00 - 14:00 / 14:00 - 18:00 | Friday: 09:00 - 14:00 / 14:00 - 18:00 | Saturday: 09:00 - 14:00 / 14:00 - 18:00',
    },
    openingHours:
      'Sunday: 09:00 - 14:00 / 14:00 - 18:00 | Monday: 09:00 - 14:00 / 14:00 - 18:00 | Tuesday: 09:00 - 14:00 / 14:00 - 18:00 | Wednesday: 09:00 - 14:00 / 14:00 - 18:00 | Thursday: 09:00 - 14:00 / 14:00 - 18:00 | Friday: 09:00 - 14:00 / 14:00 - 18:00 | Saturday: 09:00 - 14:00 / 14:00 - 18:00',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Othman Motors - (After Sales Dealer)',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault EGI Auto "Gaweesh And Eissa"',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Cairo',
    address: '695 Port Said St., Ghamra, Cairo, Egypt',
    phone: '01000389197',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-50.',
    pageStates: {
      name: 'Egypt - Renault EGI Auto "Gaweesh And Eissa" - (After Sales Dealer)',
      address: '695 Port Said St., Ghamra, Cairo, Egypt',
      city: 'Cairo',
      phone: '010 003 89 197',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 09:00 - 14:00 / 14:00 - 16:30 | Monday: 09:00 - 14:00 / 14:00 - 16:30 | Tuesday: 09:00 - 14:00 / 14:00 - 16:30 | Wednesday: 09:00 - 14:00 / 14:00 - 16:30 | Thursday: 09:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 16:30',
    },
    openingHours:
      'Sunday: 09:00 - 14:00 / 14:00 - 16:30 | Monday: 09:00 - 14:00 / 14:00 - 16:30 | Tuesday: 09:00 - 14:00 / 14:00 - 16:30 | Wednesday: 09:00 - 14:00 / 14:00 - 16:30 | Thursday: 09:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 16:30',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault EGI Auto "Gaweesh And Eissa" - (After Sales Dealer)',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault El-Adawy - Tanta',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Tanta',
    address: 'Beside Farouk Bridge, Meit Hebash, Cairo - Tanta Road, Tanta, Gharbia, Egypt',
    phone: '01211438866',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-53.',
    pageStates: {
      name: 'Egypt - Renault El-Adawy - (After Sales Dealer)',
      address: 'Beside Farouk Bridge, Meit Hebash, Cairo - Tanta Road, Tanta, Gharbia, Egypt',
      city: 'Beside Farouk Bridge, Meit Hebash, Cairo - Tanta Road, Tanta, Gharbia, Egypt',
      phone: '012 114 38 866',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 09:00 - 14:00 / 14:00 - 18:00 | Monday: 09:00 - 14:00 / 14:00 - 18:00 | Tuesday: 09:00 - 14:00 / 14:00 - 18:00 | Wednesday: 09:00 - 14:00 / 14:00 - 18:00 | Thursday: 09:00 - 14:00 / 14:00 - 18:00 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 18:00',
    },
    openingHours:
      'Sunday: 09:00 - 14:00 / 14:00 - 18:00 | Monday: 09:00 - 14:00 / 14:00 - 18:00 | Tuesday: 09:00 - 14:00 / 14:00 - 18:00 | Wednesday: 09:00 - 14:00 / 14:00 - 18:00 | Thursday: 09:00 - 14:00 / 14:00 - 18:00 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 18:00',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault El-Adawy - (After Sales Dealer)',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault El-Adawy - Damietta',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Damietta',
    address:
      'The International Coastal Road - Kilo 1 after The Entrance of Gamasa, Damietta, Egypt',
    phone: '01225475888',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-55. Kia lists the same named Gamasa group on the International Coastal Road; Mitsubishi lists the same operator, locality and matching 01225475888.',
    pageStates: {
      name: 'Egypt - Renault El-Adawy - (After Sales Dealer)',
      address:
        'The International Coastal Road - Kilo 1 after The Entrance of Gamasa, Damietta, Egypt',
      city: 'Damietta',
      phone: '012 254 75 888',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 09:00 - 14:00 / 14:00 - 18:00 | Monday: 09:00 - 14:00 / 14:00 - 18:00 | Tuesday: 09:00 - 14:00 / 14:00 - 18:00 | Wednesday: 09:00 - 14:00 / 14:00 - 18:00 | Thursday: 09:00 - 14:00 / 14:00 - 18:00 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 18:00',
    },
    openingHours:
      'Sunday: 09:00 - 14:00 / 14:00 - 18:00 | Monday: 09:00 - 14:00 / 14:00 - 18:00 | Tuesday: 09:00 - 14:00 / 14:00 - 18:00 | Wednesday: 09:00 - 14:00 / 14:00 - 18:00 | Thursday: 09:00 - 14:00 / 14:00 - 18:00 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 18:00',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault El-Adawy - (After Sales Dealer)',
      },
      Kia: {
        sourceKey: 'kia-eg-service-2',
        fetchedAt: '2026-12-18',
        quote:
          'Kia Egypt | El Adawy Domiatte | Gamasa, Dakahlia Governorate, on the International Coastal Road toward New Mansoura',
      },
      Mitsubishi: {
        sourceKey: 'mitsubishi-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote:
          'Mitsubishi | El adawy | Spare Parts Service | Damietta | 01060206048 01225475888 01123003320',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault GTZ Motors',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: null,
    address: 'Kilo 6th , El-Bagour - Shebien El-Koum Road, Menoufia, Egypt',
    phone: '01011857003',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-56.',
    pageStates: {
      name: 'Egypt - Renault GTZ Motors - (After Sales Dealer)',
      address: 'Kilo 6th , El-Bagour - Shebien El-Koum Road, Menoufia, Egypt',
      city: null,
      phone: '010 118 57 003',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 09:00 - 14:00 / 14:00 - 16:30 | Monday: 09:00 - 14:00 / 14:00 - 16:30 | Tuesday: 09:00 - 14:00 / 14:00 - 16:30 | Wednesday: 09:00 - 14:00 / 14:00 - 16:30 | Thursday: 09:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 16:30',
    },
    openingHours:
      'Sunday: 09:00 - 14:00 / 14:00 - 16:30 | Monday: 09:00 - 14:00 / 14:00 - 16:30 | Tuesday: 09:00 - 14:00 / 14:00 - 16:30 | Wednesday: 09:00 - 14:00 / 14:00 - 16:30 | Thursday: 09:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 16:30',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault GTZ Motors - (After Sales Dealer)',
      },
    },
    unavailable: {
      city: 'The locator lists a governorate and a road between two cities, not a city for the premises.',
    },
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault El-Dawlia Auto',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Qena',
    address: 'Third Term, El-Salhia, Industrial City, Qena, Egypt',
    phone: '01095510550',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-57.',
    pageStates: {
      name: 'Egypt - Renault El-Dawlia Auto - (After Sales Dealer)',
      address: 'Third Term, El-Salhia, Industrial City, Qena, Egypt',
      city: 'Third Term, El-Salhia, Industrial City, Qena, Egypt',
      phone: '010 955 10 550',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 09:00 - 14:00 / 14:00 - 16:30 | Monday: 09:00 - 14:00 / 14:00 - 16:30 | Tuesday: 09:00 - 14:00 / 14:00 - 16:30 | Wednesday: 09:00 - 14:00 / 14:00 - 16:30 | Thursday: 09:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 16:30',
    },
    openingHours:
      'Sunday: 09:00 - 14:00 / 14:00 - 16:30 | Monday: 09:00 - 14:00 / 14:00 - 16:30 | Tuesday: 09:00 - 14:00 / 14:00 - 16:30 | Wednesday: 09:00 - 14:00 / 14:00 - 16:30 | Thursday: 09:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 16:30',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault El-Dawlia Auto - (After Sales Dealer)',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Sun Gear',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Luxor',
    address: 'Luxor Airport Road, Luxor, Egypt',
    phone: '0952324095',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-58.',
    pageStates: {
      name: 'Egypt - Renault Sun Gear - (After Sales Dealer)',
      address: 'Luxor Airport Road, Luxor, Egypt',
      city: 'Luxor',
      phone: '(095) 232 40 95',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 09:00 - 14:00 / 14:00 - 16:30 | Monday: 09:00 - 14:00 / 14:00 - 16:30 | Tuesday: 09:00 - 14:00 / 14:00 - 16:30 | Wednesday: 09:00 - 14:00 / 14:00 - 16:30 | Thursday: 09:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 16:30',
    },
    openingHours:
      'Sunday: 09:00 - 14:00 / 14:00 - 16:30 | Monday: 09:00 - 14:00 / 14:00 - 16:30 | Tuesday: 09:00 - 14:00 / 14:00 - 16:30 | Wednesday: 09:00 - 14:00 / 14:00 - 16:30 | Thursday: 09:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 16:30',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Sun Gear - (After Sales Dealer)',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Malik Anas Center',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Aswan',
    address: 'New Industrial City Aswan, Egypt',
    phone: '01003422839',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-59.',
    pageStates: {
      name: 'Egypt - Renault Malik Anas Center - (After Sales Dealer)',
      address: 'New Industrial City Aswan, Egypt',
      city: 'New Industrial City Aswan, Egypt',
      phone: '010 034 22 839',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 10:00 - 14:00 / 14:00 - 18:00 | Monday: 10:00 - 14:00 / 14:00 - 18:00 | Tuesday: 10:00 - 14:00 / 14:00 - 18:00 | Wednesday: 10:00 - 14:00 / 14:00 - 18:00 | Thursday: 10:00 - 14:00 / 14:00 - 18:00 | Friday: Closed / Closed | Saturday: 10:00 - 14:00 / 14:00 - 18:00',
    },
    openingHours:
      'Sunday: 10:00 - 14:00 / 14:00 - 18:00 | Monday: 10:00 - 14:00 / 14:00 - 18:00 | Tuesday: 10:00 - 14:00 / 14:00 - 18:00 | Wednesday: 10:00 - 14:00 / 14:00 - 18:00 | Thursday: 10:00 - 14:00 / 14:00 - 18:00 | Friday: Closed / Closed | Saturday: 10:00 - 14:00 / 14:00 - 18:00',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Malik Anas Center - (After Sales Dealer)',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault IFG Service Center',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Suez',
    address: 'Cairo Suez Desert Road, Between El-Nour & El-Tawfekia Cities, Ataka, Suez, Egypt',
    phone: '01060666178',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-60.',
    pageStates: {
      name: 'Egypt - Renault IFG Service Center - (After Sales Dealer)',
      address: 'Cairo Suez Desert Road, Between El-Nour & El-Tawfekia Cities, Ataka, Suez, Egypt',
      city: 'Suez',
      phone: '010 606 66 178',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 09:00 - 14:00 / 14:00 - 16:30 | Monday: 09:00 - 14:00 / 14:00 - 16:30 | Tuesday: 09:00 - 14:00 / 14:00 - 16:30 | Wednesday: 09:00 - 14:00 / 14:00 - 16:30 | Thursday: 09:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 16:30',
    },
    openingHours:
      'Sunday: 09:00 - 14:00 / 14:00 - 16:30 | Monday: 09:00 - 14:00 / 14:00 - 16:30 | Tuesday: 09:00 - 14:00 / 14:00 - 16:30 | Wednesday: 09:00 - 14:00 / 14:00 - 16:30 | Thursday: 09:00 - 14:00 / 14:00 - 16:30 | Friday: Closed / Closed | Saturday: 09:00 - 14:00 / 14:00 - 16:30',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault IFG Service Center - (After Sales Dealer)',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault I Max Ragheb',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Sharm El-Sheikh',
    address: 'Industrial Zone, plot 100 ,Rewaysat, Sharm El-Sheikh, South Sinai, Egypt',
    phone: '01002552996',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-61. Kia confirms the same named workshop and industrial zone. The Renault map pin conflicts with both addresses, so no coordinates are retained.',
    pageStates: {
      name: 'Egypt - Renault I Max Ragheb - (After Sales Dealer)',
      address: 'Industrial Zone, plot 100 ,Rewaysat, Sharm El-Sheikh, South Sinai, Egypt',
      city: 'Industrial Zone, plot 100 ,Rewaysat, Sharm El-Sheikh, South Sinai, Egypt',
      phone: '010 025 52 996',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 09:00 - 14:00 / 14:00 - 18:00 | Monday: 09:00 - 14:00 / 14:00 - 18:00 | Tuesday: 09:00 - 14:00 / 14:00 - 18:00 | Wednesday: 09:00 - 14:00 / 14:00 - 18:00 | Thursday: 09:00 - 14:00 / 14:00 - 18:00 | Friday: Closed / 15:00 - 18:00 | Saturday: 09:00 - 14:00 / 14:00 - 18:00',
    },
    openingHours:
      'Sunday: 09:00 - 14:00 / 14:00 - 18:00 | Monday: 09:00 - 14:00 / 14:00 - 18:00 | Tuesday: 09:00 - 14:00 / 14:00 - 18:00 | Wednesday: 09:00 - 14:00 / 14:00 - 18:00 | Thursday: 09:00 - 14:00 / 14:00 - 18:00 | Friday: Closed / 15:00 - 18:00 | Saturday: 09:00 - 14:00 / 14:00 - 18:00',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault I Max Ragheb - (After Sales Dealer)',
      },
      Kia: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Emix Ragheb-Sharm | Industrial Zone - Al Rawisat',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'renault-eg-feed',
    name: 'Renault Jet Service',
    nameAr: null,
    brand: 'Renault',
    market: 'EG',
    city: 'Hurghada',
    address: 'Taksim Seif Heikal Zone, Beside The Red Sea Traffic Center, Hurghada, Red Sea, Egypt',
    phone: '01277744470',
    website: 'https://www.renault.com.eg/RenaultNetwork.html',
    fetchedAt: '2026-12-18',
    note: 'Renault Egypt’s public locator lists service code 4 (Servicing) at this address. Reference EG-62.',
    pageStates: {
      name: 'Egypt - Renault Jet Service - (After Sales Dealer)',
      address:
        'Taksim Seif Heikal Zone, Beside The Red Sea Traffic Center, Hurghada, Red Sea, Egypt',
      city: 'Taksim Seif Heikal Zone, Beside The Red Sea Traffic Center, Hurghada, Red Sea, Egypt',
      phone: '012 777 44 470',
      website: 'https://www.renault.com.eg/RenaultNetwork.html',
      openingHours:
        'Sunday: 10:00 - 14:00 / 14:00 - 18:00 | Monday: 10:00 - 14:00 / 14:00 - 18:00 | Tuesday: 10:00 - 14:00 / 14:00 - 18:00 | Wednesday: 10:00 - 14:00 / 14:00 - 18:00 | Thursday: 10:00 - 14:00 / 14:00 - 18:00 | Friday: Closed / 14:00 - 19:00 | Saturday: 10:00 - 14:00 / 14:00 - 18:00',
    },
    openingHours:
      'Sunday: 10:00 - 14:00 / 14:00 - 18:00 | Monday: 10:00 - 14:00 / 14:00 - 18:00 | Tuesday: 10:00 - 14:00 / 14:00 - 18:00 | Wednesday: 10:00 - 14:00 / 14:00 - 18:00 | Thursday: 10:00 - 14:00 / 14:00 - 18:00 | Friday: Closed / 14:00 - 19:00 | Saturday: 10:00 - 14:00 / 14:00 - 18:00',
    openingHoursScope: 'branch',
    brandEvidence: {
      Renault: {
        sourceKey: 'renault-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Egypt - Renault Jet Service - (After Sales Dealer)',
      },
    },
    unavailable: {},
    support: [
      {
        sourceKey: 'renault-eg-services',
        fetchedAt: '2026-12-18',
        quote: 'ID: 4 | Name: Servicing',
      },
    ],
    serviceEvidence: {
      sourceKey: 'renault-eg-feed',
      fetchedAt: '2026-12-18',
      quote: 'AvailableServices: 4',
    },
  },
  {
    sourceKey: 'ford-eg-branches',
    name: 'Ford - ALJ Obour City',
    nameAr: null,
    brand: 'Ford',
    market: 'EG',
    city: 'Obour City',
    address: 'Land #5, Block 13001, 1st Industrial Zone Cairo',
    phone: '19590',
    website: 'https://www.fordegypt.com/branches',
    fetchedAt: '2026-12-18',
    note: 'Ford Egypt / Auto Jameel branches lists this location for vehicle service.',
    pageStates: {
      name: 'ALJ Obour City | Service Tel. 19590',
      address: 'Land #5, Block 13001, 1st Industrial Zone Cairo',
      city: 'ALJ Obour City',
      phone: 'Service Tel. 19590',
      website: 'https://www.fordegypt.com/branches',
      openingHours:
        'Opening Times: From Saturday to Thursday: From 9:00 AM to 5:00 PM; Weekend holiday: Friday',
    },
    openingHours:
      'Opening Times: From Saturday to Thursday: From 9:00 AM to 5:00 PM; Weekend holiday: Friday',
    openingHoursScope: 'branch',
    brandEvidence: {
      Ford: {
        sourceKey: 'ford-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Branches | Ford Egypt',
      },
    },
    unavailable: {},
  },
  {
    sourceKey: 'ford-eg-branches',
    name: 'Ford - Abu Rawash',
    nameAr: null,
    brand: 'Ford',
    market: 'EG',
    city: 'Abu Rawash',
    address: 'Area # 1-T , Smart Village Entrance, Industrial Zone, Abu Rawash Giza',
    phone: '19590',
    website: 'https://www.fordegypt.com/branches',
    fetchedAt: '2026-12-18',
    note: 'Ford Egypt / Auto Jameel branches lists this location for vehicle service.',
    pageStates: {
      name: 'Abu Rawash | Service Tel. 19590',
      address: 'Area # 1-T , Smart Village Entrance, Industrial Zone, Abu Rawash Giza',
      city: 'Area # 1-T , Smart Village Entrance, Industrial Zone, Abu Rawash Giza',
      phone: 'Service Tel. 19590',
      website: 'https://www.fordegypt.com/branches',
      openingHours:
        'Opening Times: From Saturday to Thursday: From 9:00 AM to 5:00 PM; Weekend holiday: Friday',
    },
    openingHours:
      'Opening Times: From Saturday to Thursday: From 9:00 AM to 5:00 PM; Weekend holiday: Friday',
    openingHoursScope: 'branch',
    brandEvidence: {
      Ford: {
        sourceKey: 'ford-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Branches | Ford Egypt',
      },
    },
    unavailable: {},
  },
  {
    sourceKey: 'ford-eg-branches',
    name: 'Ford - Great Automotive',
    nameAr: null,
    brand: 'Ford',
    market: 'EG',
    city: 'Alexandria',
    address:
      'Mariot Lake, Karmoz, El Manshya El Gedida, Moharm Beck - Alex/Cairo Agriculture Rd Alexandria',
    phone: '19590',
    website: 'https://www.fordegypt.com/branches',
    fetchedAt: '2026-12-18',
    note: 'Ford Egypt / Auto Jameel branches lists this location for vehicle service.',
    pageStates: {
      name: 'Great Automotive | Service Tel. 19590',
      address:
        'Mariot Lake, Karmoz, El Manshya El Gedida, Moharm Beck - Alex/Cairo Agriculture Rd Alexandria',
      city: 'Alexandria',
      phone: 'Service Tel. 19590',
      website: 'https://www.fordegypt.com/branches',
      openingHours:
        'Opening Times: From Saturday to Thursday: From 9:00 AM to 5:00 PM; Weekend holiday: Friday',
    },
    openingHours:
      'Opening Times: From Saturday to Thursday: From 9:00 AM to 5:00 PM; Weekend holiday: Friday',
    openingHoursScope: 'branch',
    brandEvidence: {
      Ford: {
        sourceKey: 'ford-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Branches | Ford Egypt',
      },
    },
    unavailable: {},
  },
  {
    sourceKey: 'ford-eg-branches',
    name: 'Ford - Kattameya Service Center',
    nameAr: null,
    brand: 'Ford',
    market: 'EG',
    city: 'Cairo',
    address: 'Total Gaz station - Ring Road - Kattameya Hights Cairo',
    phone: '01279243633',
    website: 'https://www.fordegypt.com/branches',
    fetchedAt: '2026-12-18',
    note: 'Ford Egypt / Auto Jameel branches lists this location for vehicle service.',
    pageStates: {
      name: 'Kattameya Service Center | Service Tel. 01279243633',
      address: 'Total Gaz station - Ring Road - Kattameya Hights Cairo',
      city: 'Cairo',
      phone: 'Service Tel. 01279243633',
      website: 'https://www.fordegypt.com/branches',
      openingHours:
        'Opening Times: From Saturday to Thursday: From 9:00 AM to 5:00 PM; Weekend holiday: Friday',
    },
    openingHours:
      'Opening Times: From Saturday to Thursday: From 9:00 AM to 5:00 PM; Weekend holiday: Friday',
    openingHoursScope: 'branch',
    brandEvidence: {
      Ford: {
        sourceKey: 'ford-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Branches | Ford Egypt',
      },
    },
    unavailable: {},
  },
  {
    sourceKey: 'ford-eg-branches',
    name: 'Ford - El Gendy Motors',
    nameAr: null,
    brand: 'Ford',
    market: 'EG',
    city: 'Tanta',
    address: '6, Al Fatteh street Tanta',
    phone: '01000046956',
    website: 'https://www.fordegypt.com/branches',
    fetchedAt: '2026-12-18',
    note: 'Ford Egypt / Auto Jameel branches lists this location for vehicle service.',
    pageStates: {
      name: 'El Gendy Motors | Service Tel. 01000046956',
      address: '6, Al Fatteh street Tanta',
      city: 'Tanta',
      phone: 'Service Tel. 01000046956',
      website: 'https://www.fordegypt.com/branches',
      openingHours:
        'Opening Times: From Saturday to Thursday: From 9:00 AM to 5:00 PM; Weekend holiday: Friday',
    },
    openingHours:
      'Opening Times: From Saturday to Thursday: From 9:00 AM to 5:00 PM; Weekend holiday: Friday',
    openingHoursScope: 'branch',
    brandEvidence: {
      Ford: {
        sourceKey: 'ford-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Branches | Ford Egypt',
      },
    },
    unavailable: {},
  },
  {
    sourceKey: 'ford-eg-branches',
    name: 'Ford - Green Plaza',
    nameAr: null,
    brand: 'Ford',
    market: 'EG',
    city: 'Alexandria',
    address:
      'Inside Moharam Beik Station, Ghait Al Enab Sharq, Moharam Bek, Alexandria Governorate 5412001',
    phone: '01223828219',
    website: 'https://www.fordegypt.com/branches',
    fetchedAt: '2026-12-18',
    note: 'Ford Egypt / Auto Jameel branches lists this location for vehicle service.',
    pageStates: {
      name: 'Green Plaza | Service Tel. 01223828219',
      address:
        'Inside Moharam Beik Station, Ghait Al Enab Sharq, Moharam Bek, Alexandria Governorate 5412001',
      city: 'Alexandria',
      phone: 'Service Tel. 01223828219',
      website: 'https://www.fordegypt.com/branches',
      openingHours:
        'Opening Times: Saturday to Thursday: From 10:00am to 05:00pm; Weekend holiday: Friday',
    },
    openingHours:
      'Opening Times: Saturday to Thursday: From 10:00am to 05:00pm; Weekend holiday: Friday',
    openingHoursScope: 'branch',
    brandEvidence: {
      Ford: {
        sourceKey: 'ford-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Branches | Ford Egypt',
      },
    },
    unavailable: {},
  },
  {
    sourceKey: 'ford-eg-branches',
    name: 'Ford - Al Watanya Car Service',
    nameAr: null,
    brand: 'Ford',
    market: 'EG',
    city: 'Damietta',
    address:
      'Damietta El-Gadeeda City, Kafr Saad, Damietta Governorate, Damietta El-Gadeeda City, 34517',
    phone: '01050611678',
    website: 'https://www.fordegypt.com/branches',
    fetchedAt: '2026-12-18',
    note: 'Ford Egypt / Auto Jameel branches lists this location for vehicle service.',
    pageStates: {
      name: 'Al Watanya Car Service | Service Tel. 01050611678',
      address:
        'Damietta El-Gadeeda City, Kafr Saad, Damietta Governorate, Damietta El-Gadeeda City, 34517',
      city: 'Damietta',
      phone: 'Service Tel. 01050611678',
      website: 'https://www.fordegypt.com/branches',
      openingHours:
        'Opening Times: Saturday to Thursday: From 09:00 am to 06:00 pm; Weekend holiday: Friday',
    },
    openingHours:
      'Opening Times: Saturday to Thursday: From 09:00 am to 06:00 pm; Weekend holiday: Friday',
    openingHoursScope: 'branch',
    brandEvidence: {
      Ford: {
        sourceKey: 'ford-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Branches | Ford Egypt',
      },
    },
    unavailable: {},
  },
  {
    sourceKey: 'ford-eg-branches',
    name: 'Ford - Al Aksa',
    nameAr: null,
    brand: 'Ford',
    market: 'EG',
    city: 'Cairo',
    address: null,
    phone: '01000053860',
    website: 'https://www.fordegypt.com/branches',
    fetchedAt: '2026-12-18',
    note: 'Ford Egypt / Auto Jameel branches lists this location for vehicle service.',
    pageStates: {
      name: 'Al Aksa | Service Tel. 01000053860',
      address: null,
      city: 'Cairo',
      phone: 'Service Tel. 01000053860',
      website: 'https://www.fordegypt.com/branches',
      openingHours:
        'Opening Times: Saturday to Thursday: From 08:30 am to 05:00 pm; Weekend holiday: Friday',
    },
    openingHours:
      'Opening Times: Saturday to Thursday: From 08:30 am to 05:00 pm; Weekend holiday: Friday',
    openingHoursScope: 'branch',
    brandEvidence: {
      Ford: {
        sourceKey: 'ford-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Branches | Ford Egypt',
      },
    },
    unavailable: {
      address:
        'The dealer gives only the Zahraa Al Maadi district, not the street or premises address.',
    },
  },
  {
    sourceKey: 'opel-eg-branches',
    name: 'Opel - Mansour – New Cairo',
    nameAr: null,
    brand: 'Opel',
    market: 'EG',
    city: 'New Cairo',
    address: 'Ring Rd, Exhibition Area, Katameya',
    phone: '16424',
    website: 'https://www.opelegypt.net/en/tools/opel-locate-dealer.html',
    fetchedAt: '2026-12-18',
    note: 'Opel Egypt lists a workshop at this address. 16424 is the national customer-service number, not a branch line.',
    pageStates: {
      name: 'Mansour – New Cairo | Service Centre',
      address: 'Ring Rd, Exhibition Area, Katameya',
      city: 'New Cairo',
      phone: 'Tel: 16424',
      website: 'https://www.opelegypt.net/en/tools/opel-locate-dealer.html',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Opel: {
        sourceKey: 'opel-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Opel Showroom Search',
      },
    },
    unavailable: {
      openingHours:
        'The locator gives no branch hours; Opel’s contact page gives only customer-service phone hours.',
    },
    fieldSources: {
      phone: {
        sourceKey: 'opel-eg-contact',
        fetchedAt: '2026-12-18',
        quote: 'Tel: 16424',
      },
    },
  },
  {
    sourceKey: 'opel-eg-branches',
    name: 'Opel - Mansour – Abu Rawash',
    nameAr: null,
    brand: 'Opel',
    market: 'EG',
    city: 'Abu Rawash',
    address: 'Block HK, Industrial Zone, KM 28 Cairo–Alexandria Desert Rd, Abu Rawash',
    phone: '16424',
    website: 'https://www.opelegypt.net/en/tools/opel-locate-dealer.html',
    fetchedAt: '2026-12-18',
    note: 'Opel Egypt lists a workshop at this address. 16424 is the national customer-service number, not a branch line.',
    pageStates: {
      name: 'Mansour – Abu Rawash | Service Centre',
      address: 'Block HK, Industrial Zone, KM 28 Cairo–Alexandria Desert Rd, Abu Rawash',
      city: 'Abu Rawash',
      phone: 'Tel: 16424',
      website: 'https://www.opelegypt.net/en/tools/opel-locate-dealer.html',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Opel: {
        sourceKey: 'opel-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Opel Showroom Search',
      },
    },
    unavailable: {
      openingHours:
        'The locator gives no branch hours; Opel’s contact page gives only customer-service phone hours.',
    },
    fieldSources: {
      phone: {
        sourceKey: 'opel-eg-contact',
        fetchedAt: '2026-12-18',
        quote: 'Tel: 16424',
      },
    },
  },
  {
    sourceKey: 'opel-eg-branches',
    name: 'Opel - Mansour – Amreya',
    nameAr: null,
    brand: 'Opel',
    market: 'EG',
    city: 'Amreya',
    address: 'KM 28, Alexandria–Cairo Desert Rd, El Amreya',
    phone: '16424',
    website: 'https://www.opelegypt.net/en/tools/opel-locate-dealer.html',
    fetchedAt: '2026-12-18',
    note: 'Opel Egypt lists a workshop at this address. 16424 is the national customer-service number, not a branch line.',
    pageStates: {
      name: 'Mansour – Amreya | Service Centre',
      address: 'KM 28, Alexandria–Cairo Desert Rd, El Amreya',
      city: 'Amreya',
      phone: 'Tel: 16424',
      website: 'https://www.opelegypt.net/en/tools/opel-locate-dealer.html',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Opel: {
        sourceKey: 'opel-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Opel Showroom Search',
      },
    },
    unavailable: {
      openingHours:
        'The locator gives no branch hours; Opel’s contact page gives only customer-service phone hours.',
    },
    fieldSources: {
      phone: {
        sourceKey: 'opel-eg-contact',
        fetchedAt: '2026-12-18',
        quote: 'Tel: 16424',
      },
    },
  },
  {
    sourceKey: 'opel-eg-branches',
    name: 'Opel - Mansour – Assiut (Bani Ghaleb)',
    nameAr: null,
    brand: 'Opel',
    market: 'EG',
    city: 'Bani Ghaleb',
    address: 'Kharga Rd, Assiut – Airport Rd, Services Area, Bani Ghalib',
    phone: '16424',
    website: 'https://www.opelegypt.net/en/tools/opel-locate-dealer.html',
    fetchedAt: '2026-12-18',
    note: 'Opel Egypt lists a workshop at this address. 16424 is the national customer-service number, not a branch line.',
    pageStates: {
      name: 'Mansour – Assiut (Bani Ghaleb) | Sales & Aftersales',
      address: 'Kharga Rd, Assiut – Airport Rd, Services Area, Bani Ghalib',
      city: 'Bani Ghaleb',
      phone: 'Tel: 16424',
      website: 'https://www.opelegypt.net/en/tools/opel-locate-dealer.html',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Opel: {
        sourceKey: 'opel-eg-branches',
        fetchedAt: '2026-12-18',
        quote: 'Opel Showroom Search',
      },
    },
    unavailable: {
      openingHours:
        'The locator gives no branch hours; Opel’s contact page gives only customer-service phone hours.',
    },
    fieldSources: {
      phone: {
        sourceKey: 'opel-eg-contact',
        fetchedAt: '2026-12-18',
        quote: 'Tel: 16424',
      },
    },
  },
  {
    sourceKey: 'honda-eg-locations',
    name: 'Honda CFC Showroom - Service Center - Spare Parts',
    nameAr: null,
    brand: 'Honda',
    market: 'EG',
    city: 'Cairo',
    address: 'Cairo Festival City - Fifth Settlement - Cairo',
    phone: '19811',
    website: 'https://hondaegypt.com.eg/locations',
    fetchedAt: '2026-12-18',
    note: 'Honda Egypt locations lists this location for vehicle service. 19811 is the Honda Egypt network number, not a branch line.',
    pageStates: {
      name: 'Honda CFC Showroom - Service Center - Spare Parts',
      address: 'Cairo Festival City - Fifth Settlement - Cairo',
      city: 'Cairo Festival City - Fifth Settlement - Cairo - Tel 19811',
      phone: 'Cairo Festival City - Fifth Settlement - Cairo - Tel 19811',
      website: 'https://hondaegypt.com.eg/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Honda: {
        sourceKey: 'honda-eg-locations',
        fetchedAt: '2026-12-18',
        quote: 'Honda CFC Showroom - Service Center - Spare Parts',
      },
    },
    unavailable: {
      openingHours: 'Honda’s locations page does not publish service-center hours.',
    },
  },
  {
    sourceKey: 'honda-eg-locations',
    name: 'Honda Obour - Service Center - Spare Parts',
    nameAr: null,
    brand: 'Honda',
    market: 'EG',
    city: 'Al-Obour',
    address: 'Al-Obour, Al-Nahda, Awal Al-Salam, beside Obour Market Complex - Cairo',
    phone: '19811',
    website: 'https://hondaegypt.com.eg/locations',
    fetchedAt: '2026-12-18',
    note: 'Honda Egypt locations lists this location for vehicle service. 19811 is the Honda Egypt network number, not a branch line.',
    pageStates: {
      name: 'Honda Obour - Service Center - Spare Parts',
      address: 'Al-Obour, Al-Nahda, Awal Al-Salam, beside Obour Market Complex - Cairo',
      city: 'Al-Obour, Al-Nahda, Awal Al-Salam, beside Obour Market Complex - Cairo -Tel - 19811',
      phone: 'Al-Obour, Al-Nahda, Awal Al-Salam, beside Obour Market Complex - Cairo -Tel - 19811',
      website: 'https://hondaegypt.com.eg/locations',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Honda: {
        sourceKey: 'honda-eg-locations',
        fetchedAt: '2026-12-18',
        quote: 'Honda Obour - Service Center - Spare Parts',
      },
    },
    unavailable: {
      openingHours: 'Honda’s locations page does not publish service-center hours.',
    },
  },
  {
    sourceKey: 'mitsubishi-eg-dealer-locator',
    name: 'Mitsubishi - Petro Group for trading (Alexandria)',
    nameAr: null,
    brand: 'Mitsubishi',
    market: 'EG',
    city: 'Alexandria',
    address: 'Kabary Road, Moharam Bek',
    phone: '01200006589',
    website: 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
    fetchedAt: '2026-12-18',
    note: 'Mitsubishi Egypt dealer locator lists this location for vehicle service.',
    pageStates: {
      name: 'Petro Group for trading | Sales Spare Parts Service',
      address: 'Kabary Road, Moharam Bek',
      city: 'Alexandria',
      phone: 'Service: 01200006589',
      website: 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
      openingHours:
        'Petro Group for trading | Sales Spare Parts Service | Kabary Road, Moharam Bek | Sales 01224991998 Service: 01200006589 01097627951 01205970492 | 9:00 AM 5:00 PM',
    },
    openingHours: '9:00 AM 5:00 PM',
    openingHoursScope: 'branch',
    fieldSources: {
      openingHours: {
        sourceKey: 'mitsubishi-eg-dealer-locator',
        fetchedAt: '2026-12-19',
        quote:
          'Petro Group for trading | Sales Spare Parts Service | Kabary Road, Moharam Bek | Sales 01224991998 Service: 01200006589 01097627951 01205970492 | 9:00 AM 5:00 PM',
      },
    },
    brandEvidence: {
      Mitsubishi: {
        sourceKey: 'mitsubishi-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Find Your Nearest Mitsubishi Dealership | Diamond Motors Egypt',
      },
    },
    unavailable: {},
  },
  {
    sourceKey: 'mitsubishi-eg-dealer-locator',
    name: 'Mitsubishi - Karnak Company (Qena)',
    nameAr: null,
    brand: 'Mitsubishi',
    market: 'EG',
    city: 'Qena',
    address: 'As Saleheyah, Qena',
    phone: '01288767649',
    website: 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
    fetchedAt: '2026-12-18',
    note: 'The branch page gives multiple unlabeled contacts; the first printed number is retained.',
    pageStates: {
      name: 'Karnak Company | Sales Service Spare Parts',
      address: 'As Saleheyah, Qena',
      city: 'As Saleheyah, Qena',
      phone: '01288767649',
      website: 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
      openingHours:
        'Karnak Company | Sales Service Spare Parts | As Saleheyah, Qena | 01288767649 01278598132 01211113272 | 10:00 AM 10:00 PM',
    },
    openingHours: '10:00 AM 10:00 PM',
    openingHoursScope: 'branch',
    fieldSources: {
      openingHours: {
        sourceKey: 'mitsubishi-eg-dealer-locator',
        fetchedAt: '2026-12-19',
        quote:
          'Karnak Company | Sales Service Spare Parts | As Saleheyah, Qena | 01288767649 01278598132 01211113272 | 10:00 AM 10:00 PM',
      },
    },
    brandEvidence: {
      Mitsubishi: {
        sourceKey: 'mitsubishi-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Find Your Nearest Mitsubishi Dealership | Diamond Motors Egypt',
      },
    },
    unavailable: {},
  },
  {
    sourceKey: 'kia-eg-service-1',
    name: 'Kia - El Rayes - Sano Cars',
    nameAr: null,
    brand: 'Kia',
    market: 'EG',
    city: 'Port Said',
    address: 'Port Said Industrial Zone, in front of the El-Resala Customs Gates.',
    phone: null,
    website: 'https://www.kia.com.eg/dealers?category=3',
    fetchedAt: '2026-12-18',
    note: 'Kia Egypt service locator page 1 lists this location for vehicle service.',
    pageStates: {
      name: 'El Rayes - Sano Cars',
      address: 'Port Said Industrial Zone, in front of the El-Resala Customs Gates.',
      city: 'Port Said Industrial Zone, in front of the El-Resala Customs Gates.',
      phone: null,
      website: 'https://www.kia.com.eg/dealers?category=3',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    unavailable: {
      openingHours:
        'Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.',
      phone:
        'The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line.',
    },
  },
  {
    sourceKey: 'kia-eg-service-1',
    name: 'Kia - El Rawas Agoza 2',
    nameAr: null,
    brand: 'Kia',
    market: 'EG',
    city: 'Agouza',
    address: '5 Nile Street - Agouza',
    phone: null,
    website: 'https://www.kia.com.eg/dealers?category=3',
    fetchedAt: '2026-12-18',
    note: 'Kia Egypt service locator page 1 lists this location for vehicle service.',
    pageStates: {
      name: 'El Rawas Agoza 2',
      address: '5 Nile Street - Agouza',
      city: '5 Nile Street - Agouza',
      phone: null,
      website: 'https://www.kia.com.eg/dealers?category=3',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    unavailable: {
      openingHours:
        'Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.',
      phone:
        'The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line.',
    },
  },
  {
    sourceKey: 'kia-eg-service-2',
    name: 'Kia - El Omda Auto',
    nameAr: null,
    brand: 'Kia',
    market: 'EG',
    city: 'Qena',
    address: 'Qena - Behind Al-Bayadiya checkpoint',
    phone: null,
    website: 'https://www.kia.com.eg/dealers?category=3&page=2',
    fetchedAt: '2026-12-18',
    note: 'Kia Egypt service locator page 2 lists this location for vehicle service.',
    pageStates: {
      name: 'El Omda Auto',
      address: 'Qena - Behind Al-Bayadiya checkpoint',
      city: 'Qena - Behind Al-Bayadiya checkpoint',
      phone: null,
      website: 'https://www.kia.com.eg/dealers?category=3&page=2',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-2',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    unavailable: {
      openingHours:
        'Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.',
      phone:
        'The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line.',
    },
  },
  {
    sourceKey: 'kia-eg-service-2',
    name: 'Kia - Glow',
    nameAr: null,
    brand: 'Kia',
    market: 'EG',
    city: 'Manial',
    address: '1 Manial Museum Street',
    phone: null,
    website: 'https://www.kia.com.eg/dealers?category=3&page=2',
    fetchedAt: '2026-12-18',
    note: 'Kia Egypt service locator page 2 lists this location for vehicle service.',
    pageStates: {
      name: 'Glow',
      address: '1 Manial Museum Street',
      city: '1 Manial Museum Street',
      phone: null,
      website: 'https://www.kia.com.eg/dealers?category=3&page=2',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-2',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    unavailable: {
      openingHours:
        'Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.',
      phone:
        'The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line.',
    },
  },
  {
    sourceKey: 'kia-eg-service-2',
    name: 'Kia - Korean Center',
    nameAr: null,
    brand: 'Kia',
    market: 'EG',
    city: 'Banha',
    address: 'Banha - Cairo / alex agricultural road',
    phone: null,
    website: 'https://www.kia.com.eg/dealers?category=3&page=2',
    fetchedAt: '2026-12-18',
    note: 'Kia Egypt service locator page 2 lists this location for vehicle service.',
    pageStates: {
      name: 'Korean Center',
      address: 'Banha - Cairo / alex agricultural road',
      city: 'Banha - Cairo / alex agricultural road',
      phone: null,
      website: 'https://www.kia.com.eg/dealers?category=3&page=2',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-2',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    unavailable: {
      openingHours:
        'Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.',
      phone:
        'The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line.',
    },
  },
  {
    sourceKey: 'kia-eg-service-3',
    name: 'Kia - Abu Hetta Hurgada - Service Centre',
    nameAr: null,
    brand: 'Kia',
    market: 'EG',
    city: 'Hurghada',
    address: 'Hurghada - El Nasr Street - next to the Go Bus Station',
    phone: null,
    website: 'https://www.kia.com.eg/dealers?category=3&page=3',
    fetchedAt: '2026-12-18',
    note: 'Kia Egypt service locator page 3 lists this location for vehicle service.',
    pageStates: {
      name: 'Abu Hetta Hurgada - Service Centre',
      address: 'Hurghada - El Nasr Street - next to the Go Bus Station',
      city: 'Hurghada - El Nasr Street - next to the Go Bus Station',
      phone: null,
      website: 'https://www.kia.com.eg/dealers?category=3&page=3',
      openingHours: null,
    },
    openingHours: null,
    openingHoursScope: null,
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    unavailable: {
      openingHours:
        'Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.',
      phone:
        'The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line.',
    },
  },
];

/** The Arabic city for a row, keyed by the row's own city value. */
export const WP45B_CITY_AR: Readonly<Record<string, { cityAr: string; sourceKey: string }>> = {
  'Abo Rawash': { cityAr: 'أبو رواش', sourceKey: 'ar-wiki-abu-rawash' },
  'Abou Rawash': { cityAr: 'أبو رواش', sourceKey: 'ar-wiki-abu-rawash' },
  'Abu Rawash': { cityAr: 'أبو رواش', sourceKey: 'ar-wiki-abu-rawash' },
  Agouza: { cityAr: 'العجوزة', sourceKey: 'ar-wiki-cities-eg' },
  'Al-Arish': { cityAr: 'العريش', sourceKey: 'ar-wiki-cities-eg' },
  'Al-Obour': { cityAr: 'العبور', sourceKey: 'ar-wiki-cities-eg' },
  Alexandria: { cityAr: 'الإسكندرية', sourceKey: 'ar-wiki-cities-eg' },
  Amreya: { cityAr: 'العامرية', sourceKey: 'ar-wiki-cities-eg' },
  Assuit: { cityAr: 'أسيوط', sourceKey: 'ar-wiki-cities-eg' },
  Aswan: { cityAr: 'أسوان', sourceKey: 'ar-wiki-cities-eg' },
  Asyut: { cityAr: 'أسيوط', sourceKey: 'ar-wiki-cities-eg' },
  Banha: { cityAr: 'بنها', sourceKey: 'ar-wiki-cities-eg' },
  'Bani Ghaleb': { cityAr: 'بني غالب', sourceKey: 'ar-wiki-bani-ghalib' },
  Beba: { cityAr: 'ببا', sourceKey: 'ar-wiki-cities-eg' },
  Cairo: { cityAr: 'القاهرة', sourceKey: 'ar-wiki-cities-eg' },
  Damanhour: { cityAr: 'دمنهور', sourceKey: 'ar-wiki-cities-eg' },
  Damietta: { cityAr: 'دمياط', sourceKey: 'ar-wiki-cities-eg' },
  Dokki: { cityAr: 'الدقي', sourceKey: 'ar-wiki-cities-eg' },
  'El Alamein City': { cityAr: 'العلمين', sourceKey: 'ar-wiki-cities-eg' },
  'El Omrania': { cityAr: 'العمرانية', sourceKey: 'ar-wiki-cities-eg' },
  'El-Haram': { cityAr: 'الهرم', sourceKey: 'ar-wiki-cities-eg' },
  'El-Shorouk 2': { cityAr: 'الشروق', sourceKey: 'ar-wiki-cities-eg' },
  Giza: { cityAr: 'الجيزة', sourceKey: 'ar-wiki-cities-eg' },
  Hurgada: { cityAr: 'الغردقة', sourceKey: 'ar-wiki-cities-eg' },
  Hurghada: { cityAr: 'الغردقة', sourceKey: 'ar-wiki-cities-eg' },
  Ismailia: { cityAr: 'الإسماعيلية', sourceKey: 'ar-wiki-cities-eg' },
  Katameya: { cityAr: 'القطامية', sourceKey: 'ar-wiki-qatameya' },
  Kattameya: { cityAr: 'القطامية', sourceKey: 'ar-wiki-qatameya' },
  Luxor: { cityAr: 'الأقصر', sourceKey: 'ar-wiki-cities-eg' },
  Maadi: { cityAr: 'المعادي', sourceKey: 'ar-wiki-cities-eg' },
  Manial: { cityAr: 'المنيل', sourceKey: 'ar-wiki-manial' },
  Mansoura: { cityAr: 'المنصورة', sourceKey: 'ar-wiki-cities-eg' },
  'Naew Menia': { cityAr: 'المنيا الجديدة', sourceKey: 'ar-wiki-cities-eg' },
  'New Cairo': { cityAr: 'القاهرة الجديدة', sourceKey: 'ar-wiki-cities-eg' },
  'New cairo': { cityAr: 'القاهرة الجديدة', sourceKey: 'ar-wiki-cities-eg' },
  Obour: { cityAr: 'العبور', sourceKey: 'ar-wiki-cities-eg' },
  'Obour City': { cityAr: 'العبور', sourceKey: 'ar-wiki-cities-eg' },
  'Port Said': { cityAr: 'بورسعيد', sourceKey: 'ar-wiki-cities-eg' },
  Qalyoub: { cityAr: 'قليوب', sourceKey: 'ar-wiki-cities-eg' },
  Qena: { cityAr: 'قنا', sourceKey: 'ar-wiki-cities-eg' },
  Quesna: { cityAr: 'قويسنا', sourceKey: 'ar-wiki-cities-eg' },
  'Sharm El Sheikh': { cityAr: 'شرم الشيخ', sourceKey: 'ar-wiki-cities-eg' },
  'Sharm El-Sheikh': { cityAr: 'شرم الشيخ', sourceKey: 'ar-wiki-cities-eg' },
  'Sharm el Sheikh': { cityAr: 'شرم الشيخ', sourceKey: 'ar-wiki-cities-eg' },
  'Sheikh Zayed': { cityAr: 'الشيخ زايد', sourceKey: 'ar-wiki-cities-eg' },
  Sohag: { cityAr: 'سوهاج', sourceKey: 'ar-wiki-cities-eg' },
  Suez: { cityAr: 'السويس', sourceKey: 'ar-wiki-cities-eg' },
  Talkha: { cityAr: 'طلخا', sourceKey: 'ar-wiki-cities-eg' },
  Tanta: { cityAr: 'طنطا', sourceKey: 'ar-wiki-cities-eg' },
  'el sadat city': { cityAr: 'مدينة السادات', sourceKey: 'ar-wiki-cities-eg' },
  tanta: { cityAr: 'طنطا', sourceKey: 'ar-wiki-cities-eg' },
  'Moharem Bek': { cityAr: 'محرم بك', sourceKey: 'ar-wiki-moharam-bek' },
  'El-Rehab City': { cityAr: 'الرحاب', sourceKey: 'ar-wiki-rehab' },
};

/** The Arabic centre name, only where an Arabic-language page of the brand prints it. */
export const WP45B_NAME_AR: Readonly<Record<string, { nameAr: string; sourceKey: string }>> = {
  'Toyota Egypt - Abu Rawash': { nameAr: 'تويوتا مصر -أبو رواش', sourceKey: 'toyota-eg-feed-ar' },
  'Toyota Service - Abo Samra For Cars (Al-Arish)': {
    nameAr: 'أبو سمرة للسيارات',
    sourceKey: 'toyota-eg-feed-ar',
  },
  'Toyota Service - UNITED AUTOMOTIVE CO.FOR CAR (Tanta)': {
    nameAr: 'الشركة المتحدة لتجارة السيارات و الاستيراد و التصدير',
    sourceKey: 'toyota-eg-feed-ar',
  },
  'Toyota Service - Professional Auto (Suez)': {
    nameAr: 'بروفيشنال اوتو',
    sourceKey: 'toyota-eg-feed-ar',
  },
  'Toyota Service - Abou Heta for I&E. & T. Cars (Hurgada)': {
    nameAr: 'شركة أبوحتة لتجارة السيارات والاستيرادو التصدير',
    sourceKey: 'toyota-eg-feed-ar',
  },
  'Toyota Service - Abou Heta for I&E. & T. Cars (Beba)': {
    nameAr: 'شركة أبوحتة لتجارة السيارات والاستيرادو التصدير',
    sourceKey: 'toyota-eg-feed-ar',
  },
  'Toyota Service - GAM (Katameya)': {
    nameAr: 'الشركة العالمية لصيانة السيارات (⁦GAM⁩)',
    sourceKey: 'toyota-eg-feed-ar',
  },
  'Mitsubishi - Petro Group for trading (Alexandria)': {
    nameAr: 'بترو جروب - لخدمة وصيانة السيارات',
    sourceKey: 'mitsubishi-eg-dealer-locator-ar',
  },
  'Mitsubishi - Karnak Company (Qena)': {
    nameAr: 'شركة الكرنك',
    sourceKey: 'mitsubishi-eg-dealer-locator-ar',
  },
};

/** Why a row has no Arabic name, and what a reviewer has to decide. */
export const WP45B_NAME_AR_REVIEW: Readonly<Record<string, string>> = {
  'Renault Mohandseen - EIM':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault Obour - EIM':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault Kattamia - EIM':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault Abu Rawash - EIM':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault Amerya - EIM':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault Semoha - EIM':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault Arab Mechanics':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault French Motors - El-Shorouk 2':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault French Motors - El-Rehab City':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault Othman Motors':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault EGI Auto "Gaweesh And Eissa"':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault El-Adawy - Tanta':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault El-Adawy - Damietta':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault GTZ Motors':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault El-Dawlia Auto':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault Sun Gear':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault Malik Anas Center':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault IFG Service Center':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault I Max Ragheb':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Renault Jet Service':
    'Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review.',
  'Ford - ALJ Obour City':
    'Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review.',
  'Ford - Abu Rawash':
    'Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review.',
  'Ford - Great Automotive':
    'Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review.',
  'Ford - Kattameya Service Center':
    'Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review.',
  'Ford - El Gendy Motors':
    'Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review.',
  'Ford - Green Plaza':
    'Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review.',
  'Ford - Al Watanya Car Service':
    'Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review.',
  'Ford - Al Aksa':
    'Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review.',
  'Opel - Mansour – New Cairo':
    'Opel’s Arabic locator lists the network, but its rows carry no phone and run in a different order from the English table, so this row cannot be tied to one Arabic row. Needs review.',
  'Opel - Mansour – Abu Rawash':
    'Opel’s Arabic locator lists the network, but its rows carry no phone and run in a different order from the English table, so this row cannot be tied to one Arabic row. Needs review.',
  'Opel - Mansour – Amreya':
    'Opel’s Arabic locator lists the network, but its rows carry no phone and run in a different order from the English table, so this row cannot be tied to one Arabic row. Needs review.',
  'Opel - Mansour – Assiut (Bani Ghaleb)':
    'Opel’s Arabic locator lists the network, but its rows carry no phone and run in a different order from the English table, so this row cannot be tied to one Arabic row. Needs review.',
  'Honda CFC Showroom - Service Center - Spare Parts':
    'Honda Egypt publishes its locations page in English only (the ar path returns 404), so no Arabic name can be read. Needs review.',
  'Honda Obour - Service Center - Spare Parts':
    'Honda Egypt publishes its locations page in English only (the ar path returns 404), so no Arabic name can be read. Needs review.',
  'Kia - El Rayes - Sano Cars':
    'Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review.',
  'Kia - El Rawas Agoza 2':
    'Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review.',
  'Kia - El Omda Auto':
    'Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review.',
  'Kia - Glow':
    'Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review.',
  'Kia - Korean Center':
    'Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review.',
  'Kia - Abu Hetta Hurgada - Service Centre':
    'Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review.',
};

export const WP45B_BASELINE: Readonly<Record<string, CenterOverride>> = {
  'Toyota Egypt Care Center - El Abaseya': {
    address: '10 greek hospital st, as sarayat, al waili, cairo governorate, egypt',
    quotes: {
      address: '10 greek hospital st, as sarayat, al waili, cairo governorate, egypt',
      phone: '16550',
      city: '10 greek hospital st, as sarayat, al waili, cairo governorate, egypt',
      openingHours: null,
    },
    fieldSources: {
      address: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: '10 greek hospital st, as sarayat, al waili, cairo governorate, egypt',
      },
      phone: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: '16550',
      },
      city: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: '10 greek hospital st, as sarayat, al waili, cairo governorate, egypt',
      },
      name: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt - El-Abaseya',
      },
    },
    phone: '16550',
    city: 'Cairo',
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt - El-Abaseya | Service',
      },
    },
    openingHours: null,
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a regular schedule; the inherited note recorded an untimed day only.',
    },
    note: 'Toyota Egypt lists this branch with the Service flag. 16550 is the published Toyota Egypt network hotline.',
  },
  'Toyota Egypt Care Center - Sheikh Zayed': {
    address: 'محطه بنزين (chill out) امام مدخل الشيخ زايد 2 , محور 26 يوليو',
    quotes: {
      address: 'محطه بنزين (chill out) امام مدخل الشيخ زايد 2 , محور 26 يوليو',
      phone: '16550',
      city: 'Toyota Egypt - Sheikh Zayed',
      openingHours: null,
    },
    fieldSources: {
      address: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'محطه بنزين (chill out) امام مدخل الشيخ زايد 2 , محور 26 يوليو',
      },
      phone: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: '16550',
      },
      city: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt - Sheikh Zayed',
      },
      name: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt - Sheikh Zayed',
      },
    },
    phone: '16550',
    city: 'Sheikh Zayed',
    brandEvidence: {
      Toyota: {
        sourceKey: 'toyota-eg-feed',
        fetchedAt: '2026-12-18',
        quote: 'Toyota Egypt - Sheikh Zayed | Service',
      },
    },
    openingHours: null,
    unavailable: {
      openingHours:
        'The official locator feed provides a current-day range only, not a regular schedule; the inherited note recorded an untimed day only.',
    },
    note: 'Toyota Egypt lists this branch with the Service flag. 16550 is the published Toyota Egypt network hotline.',
  },
  'Kia Service Center - Roxy Heliopolis': {
    openingHours: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
    quotes: {
      openingHours: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
      address: '3 Roxy Square',
      phone: '19542',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
      },
      address: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: '3 Roxy Square',
      },
      phone: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'EIT - Roxy',
      },
    },
    openingHoursScope: 'branch',
    address: '3 Roxy Square',
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours.',
  },
  'Kia Service Center - Kattameya': {
    openingHours: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
    quotes: {
      openingHours: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
      address: '5 Kattamya St.',
      phone: '19542',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
      },
      address: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: '5 Kattamya St.',
      },
      phone: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'EIT - Kattamya',
      },
    },
    openingHoursScope: 'branch',
    address: '5 Kattamya St.',
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours. The current Kattameya card prints 5 Kattamya St.; the prior snapshot address is not carried forward.',
  },
  'Kia Service Center - Sheikh Zayed': {
    openingHours:
      'Saturday: from 11 am to 7 pm Sunday to Thursday: from 8 am to 9 pm Friday 2:00 PM to 8:00 PM',
    quotes: {
      openingHours:
        'Saturday: from 11 am to 7 pm Sunday to Thursday: from 8 am to 9 pm Friday 2:00 PM to 8:00 PM',
      address:
        '26th of July Axis - Sheikh Zayed Central Axis - Khumayel Checkout - In front of Royal City',
      phone: '19542',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote:
          'Saturday: from 11 am to 7 pm Sunday to Thursday: from 8 am to 9 pm Friday 2:00 PM to 8:00 PM',
      },
      address: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote:
          '26th of July Axis - Sheikh Zayed Central Axis - Khumayel Checkout - In front of Royal City',
      },
      phone: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'EIT - El Sheikh Zayed',
      },
    },
    openingHoursScope: 'branch',
    address:
      '26th of July Axis - Sheikh Zayed Central Axis - Khumayel Checkout - In front of Royal City',
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours.',
  },
  'BMW Center Kattameya': {
    openingHours: 'From Sunday to Thursday from 9 AM to 6 PM',
    quotes: {
      openingHours: 'From Sunday to Thursday from 9 AM to 6 PM',
      address: 'Area 10A, Ring Rd, Maadi, Egypt',
      city: 'Area 10A, Ring Rd, Maadi, Egypt',
      phone: 'Contact us at 19269 hotline for any questions.',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'From Sunday to Thursday from 9 AM to 6 PM',
      },
      address: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Area 10A, Ring Rd, Maadi, Egypt',
      },
      city: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Area 10A, Ring Rd, Maadi, Egypt',
      },
      phone: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Contact us at 19269 hotline for any questions.',
      },
    },
    openingHoursScope: 'service',
    address: 'Area 10A, Ring Rd, Maadi, Egypt',
    city: 'Maadi',
    phone: '19269',
    note: 'BMW Egypt lists this physical service center and its service hours; 19269 is the BMW Egypt network hotline, not a direct branch line.',
  },
  'BMW Center Almaza': {
    openingHours: 'From Sunday to Thursday from 9 AM to 6 PM',
    quotes: {
      openingHours: 'From Sunday to Thursday from 9 AM to 6 PM',
      address: '258 Al-Moltaqa Al-Arabi District, Al-Nasr Road, Almaza',
      city: '258 Al-Moltaqa Al-Arabi District, Al-Nasr Road, Almaza',
      phone: 'Contact us at 19269 hotline for any questions.',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'From Sunday to Thursday from 9 AM to 6 PM',
      },
      address: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: '258 Al-Moltaqa Al-Arabi District, Al-Nasr Road, Almaza',
      },
      city: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: '258 Al-Moltaqa Al-Arabi District, Al-Nasr Road, Almaza',
      },
      phone: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Contact us at 19269 hotline for any questions.',
      },
    },
    openingHoursScope: 'service',
    address: '258 Al-Moltaqa Al-Arabi District, Al-Nasr Road, Almaza',
    city: 'Almaza',
    phone: '19269',
    note: 'BMW Egypt lists this physical service center and its service hours; 19269 is the BMW Egypt network hotline, not a direct branch line.',
  },
  'BMW Center Abo Rawash': {
    openingHours: 'From Saturday to Wednesday from 8 AM to 5 PM',
    quotes: {
      openingHours: 'From Saturday to Wednesday from 8 AM to 5 PM',
      address: 'Area 31, Industrial Zone, Abo Rawash',
      city: 'Area 31, Industrial Zone, Abo Rawash',
      phone: 'Contact us at 19269 hotline for any questions.',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'From Saturday to Wednesday from 8 AM to 5 PM',
      },
      address: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Area 31, Industrial Zone, Abo Rawash',
      },
      city: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Area 31, Industrial Zone, Abo Rawash',
      },
      phone: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Contact us at 19269 hotline for any questions.',
      },
    },
    openingHoursScope: 'service',
    address: 'Area 31, Industrial Zone, Abo Rawash',
    city: 'Abo Rawash',
    phone: '19269',
    note: 'BMW Egypt lists this physical service center and its service hours; 19269 is the BMW Egypt network hotline, not a direct branch line.',
  },
  'Diamond Motors Abo Rawash (Mitsubishi)': {
    openingHours: '8:30 AM 9:00 PM',
    quotes: {
      openingHours: '8:30 AM 9:00 PM',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'mitsubishi-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: '8:30 AM 9:00 PM',
      },
    },
    openingHoursScope: 'branch',
  },
  'Diamond Motors Maadi (Mitsubishi)': {
    openingHours: '8:30 AM 5:30 PM',
    quotes: {
      openingHours: '8:30 AM 5:30 PM',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'mitsubishi-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: '8:30 AM 5:30 PM',
      },
    },
    openingHoursScope: 'branch',
  },
  'Kia Service Center - Mokattam': {
    openingHours: 'Saturday to Thursday: from 8 am to 4:30 pm Friday off',
    quotes: {
      openingHours: 'Saturday to Thursday: from 8 am to 4:30 pm Friday off',
      address:
        '27H9 3QF Kia Service / Renault service EIM, Al Abageyah, El Khalifa, Cairo Governorate 4253071',
      phone: '19542',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: 'Saturday to Thursday: from 8 am to 4:30 pm Friday off',
      },
      phone: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: 'EIT - El Mokatam',
      },
      address: {
        sourceKey: 'kia-eg-mokattam-map',
        fetchedAt: '2026-12-18',
        quote:
          '27H9 3QF Kia Service / Renault service EIM, Al Abageyah, El Khalifa, Cairo Governorate 4253071',
      },
    },
    openingHoursScope: 'branch',
    address: 'Al Abageyah, El Khalifa, Cairo Governorate 4253071',
    unavailable: {},
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours. Kia’s own directions link identifies a shared Kia / Renault EIM workshop. The Renault locator also confirms servicing on Autostrad Road, Mokattam (EG-04); it is not counted twice.',
    extraBrands: {
      Renault: {
        sourceKey: 'kia-eg-mokattam-map',
        fetchedAt: '2026-12-18',
        quote:
          '27H9 3QF Kia Service / Renault service EIM, Al Abageyah, El Khalifa, Cairo Governorate 4253071',
      },
    },
  },
  'Kia Service Center - New Cairo (Fifth Settlement)': {
    openingHours: 'من 10 صباحًا حتى 8 مساءً',
    openingHoursScope: 'branch',
    quotes: {
      openingHours:
        'القاهرة الجديدة | القاهرة الجديدةالعنوان: داخل بنزينة موبيل التجمع الخامس - اخناتون مول بجوار مسجد الحمدالخط الساخن: 19542 | من 10 صباحًا حتى 8 مساءً',
      address: 'Mobil El Hamd - El Hamd Sq . Tagmoaa',
      phone: '19542',
    },
    unavailable: {},
    address: 'Mobil El Hamd - El Hamd Sq . Tagmoaa',
    fieldSources: {
      openingHours: {
        sourceKey: 'kia-eg-service-ar-1',
        fetchedAt: '2026-12-19',
        quote:
          'القاهرة الجديدة | القاهرة الجديدةالعنوان: داخل بنزينة موبيل التجمع الخامس - اخناتون مول بجوار مسجد الحمدالخط الساخن: 19542 | من 10 صباحًا حتى 8 مساءً',
      },
      address: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: 'Mobil El Hamd - El Hamd Sq . Tagmoaa',
      },
      phone: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: 'EIT- El Tagamoaa',
      },
    },
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-1',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours.',
  },
  'Kia Service Center - Abu Rawash': {},
  'Kia Service Center - El-Amereya': {
    openingHours: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
    quotes: {
      openingHours: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
      address: 'K 24 Alexandria Cairo Desert Road nEXT to Pepsi Factory',
      phone: '19542',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
      },
      address: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'K 24 Alexandria Cairo Desert Road nEXT to Pepsi Factory',
      },
      phone: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'EIT - Amreya',
      },
    },
    openingHoursScope: 'branch',
    address: 'K 24 Alexandria Cairo Desert Road nEXT to Pepsi Factory',
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours.',
  },
  'Kia Service Center - Smouha': {
    openingHours: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
    quotes: {
      openingHours: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
      address: "Mahmoudiya Axis, next to Antonios Compound Martyrs' Square",
      phone: '19542',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Saturday to Thursday: from 8 am to 10 pm Friday 2:00 PM to 8:00 PM',
      },
      address: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: "Mahmoudiya Axis, next to Antonios Compound Martyrs' Square",
      },
      phone: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'EIT - Smouha',
      },
    },
    openingHoursScope: 'branch',
    address: "Mahmoudiya Axis, next to Antonios Compound Martyrs' Square",
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours.',
  },
  'Kia Service Center - Asyut': {
    openingHours: null,
    quotes: {
      openingHours: null,
      address: 'Shell Out Gas Station - Walidiya - Asyut',
      phone: '19542',
    },
    unavailable: {
      openingHours:
        'Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.',
    },
    address: 'Shell Out Gas Station - Walidiya - Asyut',
    fieldSources: {
      address: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Shell Out Gas Station - Walidiya - Asyut',
      },
      phone: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'EIT - Assiut',
      },
    },
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours. The current Asyut card shows a different location than the prior snapshot; its current address is used.',
  },
  'Kia Service Center - Sheraton': {
    openingHours: 'Saturday to Thursday: from 9 am to 5 pm Friday off',
    quotes: {
      openingHours: 'Saturday to Thursday: from 9 am to 5 pm Friday off',
      address:
        'KIA EIT Sheraton, 1258 El-Nasr Rd, Sheraton Al Matar, El Nozha, Cairo Governorate 4471431',
      phone: '19542',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'kia-eg-service-2',
        fetchedAt: '2026-12-18',
        quote: 'Saturday to Thursday: from 9 am to 5 pm Friday off',
      },
      address: {
        sourceKey: 'kia-eg-sheraton-map',
        fetchedAt: '2026-12-18',
        quote:
          'KIA EIT Sheraton, 1258 El-Nasr Rd, Sheraton Al Matar, El Nozha, Cairo Governorate 4471431',
      },
      phone: {
        sourceKey: 'kia-eg-service-2',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-2',
        fetchedAt: '2026-12-18',
        quote: 'EIT - Sheraton Heliopolis',
      },
    },
    openingHoursScope: 'branch',
    address: '1258 El-Nasr Rd, Sheraton Al Matar, El Nozha, Cairo Governorate 4471431',
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-2',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours.',
  },
  'Kia Service Center - New Cairo (Ring Road)': {
    openingHours:
      'Saturday: from 11 am to 7 pm Sunday to Thursday: from 8 am to 9 pm Friday 2:00 PM to 8:00 PM',
    quotes: {
      openingHours:
        'Saturday: from 11 am to 7 pm Sunday to Thursday: from 8 am to 9 pm Friday 2:00 PM to 8:00 PM',
      address: 'CFC Center / Chillout',
      phone: '19542',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote:
          'Saturday: from 11 am to 7 pm Sunday to Thursday: from 8 am to 9 pm Friday 2:00 PM to 8:00 PM',
      },
      address: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'CFC Center / Chillout',
      },
      phone: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'EIT - CFC',
      },
    },
    openingHoursScope: 'branch',
    address: 'CFC Center / Chillout',
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours.',
  },
  'Kia Service Center - Madinaty': {
    openingHours:
      'Saturday: from 11 am to 7 pm Sunday to Thursday: from 8 am to 9 pm Friday 2:00 PM to 8:00 PM',
    quotes: {
      openingHours:
        'Saturday: from 11 am to 7 pm Sunday to Thursday: from 8 am to 9 pm Friday 2:00 PM to 8:00 PM',
      address: '4J33 HMV Kia (EIT) - Madeinty, Second New Cairo, Cairo Governorate 4771002',
      phone: '19542',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote:
          'Saturday: from 11 am to 7 pm Sunday to Thursday: from 8 am to 9 pm Friday 2:00 PM to 8:00 PM',
      },
      address: {
        sourceKey: 'kia-eg-madinaty-map',
        fetchedAt: '2026-12-18',
        quote: '4J33 HMV Kia (EIT) - Madeinty, Second New Cairo, Cairo Governorate 4771002',
      },
      phone: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: '19542',
      },
      name: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'EIT - Madinaty',
      },
    },
    openingHoursScope: 'branch',
    address: 'Kia (EIT) - Madeinty, Second New Cairo, Cairo Governorate 4771002',
    phone: '19542',
    brandEvidence: {
      Kia: {
        sourceKey: 'kia-eg-service-3',
        fetchedAt: '2026-12-18',
        quote: 'Kia Egypt | Find a dealer | Service Centers',
      },
    },
    note: 'The current Kia service locator shows this branch. 19542 is the Kia Egypt network number; published hours, where available, are branch opening hours. The linked map supplies a plus code for this location, not a house number.',
  },
  'Chery Service Center - GB-Abo Rawash': {
    fieldSources: {
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Abo Rawash SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'KM 28 Cairo Alex desert road - Abou Rawash',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'KM 28 Cairo Alex desert road - Abou Rawash',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
      openingHours: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Working Hours: 8:30 a.m. to 5:00 p.m.',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Abou Rawash',
    quotes: {
      city: 'KM 28 Cairo Alex desert road - Abou Rawash',
      address: 'KM 28 Cairo Alex desert road - Abou Rawash',
      phone: '16661',
      openingHours: 'Working Hours: 8:30 a.m. to 5:00 p.m.',
    },
    address: 'KM 28 Cairo Alex desert road - Abou Rawash',
    phone: '16661',
    openingHours: 'Working Hours: 8:30 a.m. to 5:00 p.m.',
    openingHoursScope: 'service',
    note: 'The Chery Egypt distributor lists this service center. The cited Chery card governs the site’s Chery contact and hours.',
  },
  'Chery Service Center - GB-Amriya': {
    fieldSources: {
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Amriya SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'KM 29 Alex Cairo desert road Amreya',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'KM 29 Alex Cairo desert road Amreya',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
      openingHours: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Sat~Thursday: From 9:00AM to 5:00PM Friday Off',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Amreya',
    quotes: {
      city: 'KM 29 Alex Cairo desert road Amreya',
      address: 'KM 29 Alex Cairo desert road Amreya',
      phone: '16661',
      openingHours: 'Sat~Thursday: From 9:00AM to 5:00PM Friday Off',
    },
    address: 'KM 29 Alex Cairo desert road Amreya',
    phone: '16661',
    openingHours: 'Sat~Thursday: From 9:00AM to 5:00PM Friday Off',
    openingHoursScope: 'service',
    note: 'The Chery Egypt distributor lists this service center. The cited Chery card governs the site’s Chery contact and hours. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Mazda: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote: 'Mazda | Amreya | Kilo 29 Alex-Cairo Desert Road - Amreya | 16661',
      },
      Changan: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote: 'Changan | Amreya - Alexandria | Km 29 Alexandria Cairo Desert Road Amiriya | 15050',
      },
    },
  },
  'Chery Service Center - GB-Assiut': {
    fieldSources: {
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Assiut SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Intersection of Assuit and Bany Ghaleb - beside Assuit cement club',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Intersection of Assuit and Bany Ghaleb - beside Assuit cement club',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
      openingHours: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Working Hours: 8:30am - 5:00pm Thursday/Friday off',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Assuit',
    quotes: {
      city: 'Intersection of Assuit and Bany Ghaleb - beside Assuit cement club',
      address: 'Intersection of Assuit and Bany Ghaleb - beside Assuit cement club',
      phone: '16661',
      openingHours: 'Working Hours: 8:30am - 5:00pm Thursday/Friday off',
    },
    address: 'Intersection of Assuit and Bany Ghaleb - beside Assuit cement club',
    phone: '16661',
    openingHours: 'Working Hours: 8:30am - 5:00pm Thursday/Friday off',
    openingHoursScope: 'service',
    note: 'The Chery Egypt distributor lists this service center. The cited Chery card governs the site’s Chery contact and hours. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | Assiut | Intersection of Assuit and Bany Ghaleb - beside Assuit cement club | 16661',
      },
      Haval: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Haval | Assuit | Intersection of Assuit Bany Ghalib road, beside Assuit cement club | 15050',
      },
    },
  },
  'Chery Service Center - GB-Hurghada': {
    fieldSources: {
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Hurghada SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Industrial zone behind Hurghada international airport',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Industrial zone behind Hurghada international airport',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
      openingHours: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Working Hours: 8:30am - 5:00pm Thursday/Friday off',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Hurghada',
    quotes: {
      city: 'Industrial zone behind Hurghada international airport',
      address: 'Industrial zone behind Hurghada international airport',
      phone: '16661',
      openingHours: 'Working Hours: 8:30am - 5:00pm Thursday/Friday off',
    },
    address: 'Industrial zone behind Hurghada international airport',
    phone: '16661',
    openingHours: 'Working Hours: 8:30am - 5:00pm Thursday/Friday off',
    openingHoursScope: 'service',
    note: 'The Chery Egypt distributor lists this service center. The cited Chery card governs the site’s Chery contact and hours. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote: 'Hyundai | Hurghada | Industrial zone behind Hurghada international airport | 16661',
      },
      Changan: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote: 'Changan | Hurghada | Hurghada , Hurghada | 15050',
      },
    },
  },
  'Chery Service Center - GB-Kaloiub': {
    fieldSources: {
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Kaloiub SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Qalyoub - Qalyoub, Cairo Alexandria Agricultural Road KM7',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'KM 7 Cairo Alex agricultural road next to the Ring road',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Qalyoub',
    quotes: {
      city: 'Qalyoub - Qalyoub, Cairo Alexandria Agricultural Road KM7',
      address: 'KM 7 Cairo Alex agricultural road next to the Ring road',
      phone: '16661',
      openingHours: null,
    },
    address: 'KM 7 Cairo Alex agricultural road next to the Ring road',
    phone: '16661',
    openingHours: null,
    unavailable: {
      openingHours:
        'The Chery card publishes no hours. GB Auto’s after-sales locator carries two cards for this site with conflicting hours: 9:00 am to 5 pm, Saturday to Thursday, and 8:30 AM to 5:00 PM, all days. No single schedule is recorded.',
    },
    note: 'The Chery Egypt distributor lists this service center. The cited Chery card governs the site’s Chery contact and hours. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote: 'Hyundai | Quliob | KM 7 Cairo Alex agricultural road next to the Ring road | 16661',
      },
    },
  },
  'Chery Service Center - GB-Katameya': {
    fieldSources: {
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Katameya SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote:
          'The ring road - District 3 New cairo after the exit of Ein El Sokhna & before 3 Km of the 5th',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote:
          'The ring road - District 3 New cairo after the exit of Ein El Sokhna & before 3 Km of the 5th',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
      openingHours: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'From 8:30 am to 5 pm',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'New cairo',
    quotes: {
      city: 'The ring road - District 3 New cairo after the exit of Ein El Sokhna & before 3 Km of the 5th',
      address:
        'The ring road - District 3 New cairo after the exit of Ein El Sokhna & before 3 Km of the 5th',
      phone: '16661',
      openingHours: 'From 8:30 am to 5 pm',
    },
    address:
      'The ring road - District 3 New cairo after the exit of Ein El Sokhna & before 3 Km of the 5th',
    phone: '16661',
    openingHours: 'From 8:30 am to 5 pm',
    openingHoursScope: 'service',
    note: 'The Chery Egypt distributor lists this service center. The cited Chery card governs the site’s Chery contact and hours. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | Katamya | Kattameya ring road - between Ain el Sokhna exit and 5th settlement exit | 16661',
      },
      Haval: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Haval | Kattameya | Kattameya ring road - between Ain el Sokhna exit and 5th settlement exit | 15050',
      },
    },
  },
  'Chery Service Center - GB-Menya': {
    fieldSources: {
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Menya SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Part of block 24/25 industrial zone in El Metahra - East Nile - Naew Menia',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Part of block 24/25 industrial zone in El Metahra - East Nile - Naew Menia',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
      openingHours: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Working Hours: 8:30am - 5:00pm Thursday/Friday off',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Naew Menia',
    quotes: {
      city: 'Part of block 24/25 industrial zone in El Metahra - East Nile - Naew Menia',
      address: 'Part of block 24/25 industrial zone in El Metahra - East Nile - Naew Menia',
      phone: '16661',
      openingHours: 'Working Hours: 8:30am - 5:00pm Thursday/Friday off',
    },
    address: 'Part of block 24/25 industrial zone in El Metahra - East Nile - Naew Menia',
    phone: '16661',
    openingHours: 'Working Hours: 8:30am - 5:00pm Thursday/Friday off',
    openingHoursScope: 'service',
    note: 'The Chery Egypt distributor lists this service center. The cited Chery card governs the site’s Chery contact and hours. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | El Menia | Part of block 24/25 industrial zone in El Metahra - East Nile - New Menia | 16661',
      },
      Haval: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Haval | El Menia | Block (C) part 25 & 24, industrial zone, Metahra East of Nile, New Menia | 15050',
      },
    },
  },
  'Chery Service Center - GB-Obour': {
    fieldSources: {
      openingHours: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-19',
        quote: '8:30am - 5:00pm Working Days : Saturday - Thursday',
      },
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Obour SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Obour SC',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Cairo Ismailia Desert Rd. Kilo 21 In Front Of Nozha Language Schools,',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Obour',
    quotes: {
      city: 'GB-Obour SC',
      address: 'Cairo Ismailia Desert Rd. Kilo 21 In Front Of Nozha Language Schools,',
      phone: '16661',
      openingHours: '8:30am - 5:00pm Working Days : Saturday - Thursday',
    },
    address: 'Cairo Ismailia Desert Rd. Kilo 21 In Front Of Nozha Language Schools,',
    phone: '16661',
    openingHours: '8:30am - 5:00pm Working Days : Saturday - Thursday',
    openingHoursScope: 'branch',
    unavailable: {},
    note: 'The Chery Egypt distributor lists this service center. The hours recorded here come from the GB Auto after-sales card that matches this site by address and the 16661 Chery network number; the Chery page itself publishes no hours for it. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | Cairo Ismailia- Obour | Km 21 Cairo-Ismailia Desert Road - in front of El-Nozha Language Schools | 16661',
      },
    },
  },
  'Chery Service Center - GB-Sharm El-Sheikh': {
    fieldSources: {
      openingHours: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-19',
        quote: '8:30 AM - 5:00 PM Working Days : Saturday - Wednesday',
      },
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Sharm El-Sheikh SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Plot 53 El Nour district - beside mobile gas station - Sharm el Sheikh',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Plot 53 El Nour district - beside mobile gas station - Sharm el Sheikh',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Sharm el Sheikh',
    quotes: {
      city: 'Plot 53 El Nour district - beside mobile gas station - Sharm el Sheikh',
      address: 'Plot 53 El Nour district - beside mobile gas station - Sharm el Sheikh',
      phone: '16661',
      openingHours: '8:30 AM - 5:00 PM Working Days : Saturday - Wednesday',
    },
    address: 'Plot 53 El Nour district - beside mobile gas station - Sharm el Sheikh',
    phone: '16661',
    openingHours: '8:30 AM - 5:00 PM Working Days : Saturday - Wednesday',
    openingHoursScope: 'branch',
    unavailable: {},
    note: 'The Chery Egypt distributor lists this service center. The hours recorded here come from the GB Auto after-sales card that matches this site by address and the 16661 Chery network number; the Chery page itself publishes no hours for it. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | Sharm | Plot 53 El Nour district - beside mobile gas station - Sharm el Sheikh | 16661',
      },
      Changan: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Changan | Sharm El Sheikh | Plot 53 – El Nour District – next to Mobil Gas Station – Sharm El Sheikh | 15050',
      },
    },
  },
  'Chery Service Center - GB-Sohag': {
    fieldSources: {
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Sohag SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'KM 94 Sohag-Assuit agricultural road near El Sharaana bridge',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'KM 94 Sohag-Assuit agricultural road near El Sharaana bridge',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Sohag',
    quotes: {
      city: 'KM 94 Sohag-Assuit agricultural road near El Sharaana bridge',
      address: 'KM 94 Sohag-Assuit agricultural road near El Sharaana bridge',
      phone: '16661',
      openingHours: null,
    },
    address: 'KM 94 Sohag-Assuit agricultural road near El Sharaana bridge',
    phone: '16661',
    openingHours: null,
    unavailable: {
      openingHours:
        'The Chery card publishes no hours. GB Auto’s after-sales locator carries two cards for this site with the same hours but conflicting working days: Saturday to Wednesday, and all days. No single schedule is recorded.',
    },
    note: 'The Chery Egypt distributor lists this service center. The cited Chery card governs the site’s Chery contact and hours. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | Sohag | KM 94 Sohag-Assuit agricultural road near El Sharaana bridge | 16661',
      },
    },
  },
  'Chery Service Center - GB-Suez': {
    fieldSources: {
      openingHours: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-19',
        quote: '8:30 AM - 5:00 PM Working Days : Saturday - Wednesday',
      },
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Suez SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Suez - ELein ELSokhna road in front of the canal company for electricity',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Suez - ELein ELSokhna road in front of the canal company for electricity',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Suez',
    quotes: {
      city: 'Suez - ELein ELSokhna road in front of the canal company for electricity',
      address: 'Suez - ELein ELSokhna road in front of the canal company for electricity',
      phone: '16661',
      openingHours: '8:30 AM - 5:00 PM Working Days : Saturday - Wednesday',
    },
    address: 'Suez - ELein ELSokhna road in front of the canal company for electricity',
    phone: '16661',
    openingHours: '8:30 AM - 5:00 PM Working Days : Saturday - Wednesday',
    openingHoursScope: 'branch',
    unavailable: {},
    note: 'The Chery Egypt distributor lists this service center. The hours recorded here come from the GB Auto after-sales card that matches this site by address and the 16661 Chery network number; the Chery page itself publishes no hours for it. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | Suez | Suez - ELein ELSokhna road in front of the canal company for electricity | 16661',
      },
      Haval: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Haval | Suez | Suez road - Ain Sokhna in front of Canal Company for Electricity | 15050',
      },
      Mazda: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Mazda | Suez | Suez Ain Sokhna Road in front of the Canal Electricity Company | 16661',
      },
    },
  },
  'Chery Service Center - GB-Tanta': {
    fieldSources: {
      openingHours: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-19',
        quote: '8:30 am - 5:00pm Working Days : Saturday - Wednesday',
      },
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'GB-Tanta SC',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote:
          'Plot D10 Commercial area -Sebrbay tanta- Tanat -kafr El Shiekh road -Gharbia governorate',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote:
          'Plot D10 Commercial area -Sebrbay tanta- Tanat -kafr El Shiekh road -Gharbia governorate',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'tanta',
    quotes: {
      city: 'Plot D10 Commercial area -Sebrbay tanta- Tanat -kafr El Shiekh road -Gharbia governorate',
      address:
        'Plot D10 Commercial area -Sebrbay tanta- Tanat -kafr El Shiekh road -Gharbia governorate',
      phone: '16661',
      openingHours: '8:30 am - 5:00pm Working Days : Saturday - Wednesday',
    },
    address:
      'Plot D10 Commercial area -Sebrbay tanta- Tanat -kafr El Shiekh road -Gharbia governorate',
    phone: '16661',
    openingHours: '8:30 am - 5:00pm Working Days : Saturday - Wednesday',
    openingHoursScope: 'branch',
    unavailable: {},
    note: 'The Chery Egypt distributor lists this service center. The hours recorded here come from the GB Auto after-sales card that matches this site by address and the 16661 Chery network number; the Chery page itself publishes no hours for it. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | Tanta | Commercial area in Suberbay Tanta - Tanta Kafr El Sheikh Road - Gharbia Governorate, Block D10 - in front of Tanta Mall | 16661',
      },
      Changan: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Changan | Tanta | The commercial area of Sabbay, Tanta – Tanta Kafr El Sheikh Road – Gharbia Governorate, Plot D10 – in front of Tanta Mall | 15050',
      },
      Mazda: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Mazda | Tanta | Commercial Zone in Suberbay Tanta - Tanta Kafr El Sheikh Road - Gharbia Governorate, Block D10 - in front of Tanta Mall | 16661',
      },
      Haval: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Haval | Tanta | The commercial area of ​​Sebrby Tanta - Tanta Kafr El Sheikh Road - Gharbia Governorate, Plot D10 - in front of Tanta Mall | 15050',
      },
    },
  },
  'Chery Authorized Service Center - Abo Al Fotouh K28': {
    fieldSources: {
      openingHours: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-19',
        quote: '8:30 am - 17:00 pm Working Days : Saturday - Wednesday',
      },
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Abo Al Fotouh K28 (Authorized Service Center)',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Abu Rawash Kilo 28 Egypt Alexandria Desert',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Abu Rawash Kilo 28 Egypt Alexandria Desert',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '16661',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Abu Rawash',
    quotes: {
      city: 'Abu Rawash Kilo 28 Egypt Alexandria Desert',
      address: 'Abu Rawash Kilo 28 Egypt Alexandria Desert',
      phone: '16661',
      openingHours: '8:30 am - 17:00 pm Working Days : Saturday - Wednesday',
    },
    address: 'Abu Rawash Kilo 28 Egypt Alexandria Desert',
    phone: '16661',
    openingHours: '8:30 am - 17:00 pm Working Days : Saturday - Wednesday',
    openingHoursScope: 'branch',
    unavailable: {},
    note: 'The Chery Egypt distributor lists this service center. The hours recorded here come from the GB Auto after-sales card that matches this site by address and the 16661 Chery network number; the Chery page itself publishes no hours for it.',
  },
  'Chery Authorized Service Center - Aboul Fotouh': {
    fieldSources: {
      openingHours: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-19',
        quote: '08:00 A.M - 16:00 P.M Working Days : Saturday - Wednesday',
      },
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Aboul Fotouh (Authorized Service Center)',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '77 El Shaab St. - Nasr El Din Station - El Omrania',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '77 El Shaab St. - Nasr El Din Station - El Omrania',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '01222212267',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'El Omrania',
    quotes: {
      city: '77 El Shaab St. - Nasr El Din Station - El Omrania',
      address: '77 El Shaab St. - Nasr El Din Station - El Omrania',
      phone: '01222212267',
      openingHours: '08:00 A.M - 16:00 P.M Working Days : Saturday - Wednesday',
    },
    address: '77 El Shaab St. - Nasr El Din Station - El Omrania',
    phone: '01222212267',
    openingHours: '08:00 A.M - 16:00 P.M Working Days : Saturday - Wednesday',
    openingHoursScope: 'branch',
    unavailable: {},
    note: 'The Chery Egypt distributor lists this service center. The hours recorded here come from the GB Auto after-sales card that matches this site by address and the 16661 Chery network number; the Chery page itself publishes no hours for it.',
  },
  'Chery Authorized Service Center - Delta': {
    fieldSources: {
      openingHours: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-19',
        quote: '09:00 A.M - 17:00 P.M Working Days : All Days',
      },
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Delta (Authorized Service Center)',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'New Mansoura Damietta Road - In Front of Talkha Bus Stop',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'New Mansoura Damietta Road - In Front of Talkha Bus Stop',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '01066686170',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Talkha',
    quotes: {
      city: 'New Mansoura Damietta Road - In Front of Talkha Bus Stop',
      address: 'New Mansoura Damietta Road - In Front of Talkha Bus Stop',
      phone: '01066686170',
      openingHours: '09:00 A.M - 17:00 P.M Working Days : All Days',
    },
    address: 'New Mansoura Damietta Road - In Front of Talkha Bus Stop',
    phone: '01066686170',
    openingHours: '09:00 A.M - 17:00 P.M Working Days : All Days',
    openingHoursScope: 'branch',
    unavailable: {},
    note: 'The Chery Egypt distributor lists this service center. The hours recorded here come from the GB Auto after-sales card that matches this site by address and the 16661 Chery network number; the Chery page itself publishes no hours for it.',
  },
  'Chery Authorized Service Center - El Beshlawy': {
    fieldSources: {
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'El Beshlawy (Authorized Service Center)',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Agricultural road next to the Civil Defense - Damanhour City - Beheira',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Agricultural road next to the Civil Defense - Damanhour City - Beheira',
      },
      phone: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '01017255755',
      },
      openingHours: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '9:00 A.M - 17:00 P.M',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Damanhour',
    quotes: {
      city: 'Agricultural road next to the Civil Defense - Damanhour City - Beheira',
      address: 'Agricultural road next to the Civil Defense - Damanhour City - Beheira',
      phone: '01017255755',
      openingHours: '9:00 A.M - 17:00 P.M',
    },
    address: 'Agricultural road next to the Civil Defense - Damanhour City - Beheira',
    phone: '01017255755',
    openingHours: '9:00 A.M - 17:00 P.M',
    openingHoursScope: 'service',
    note: 'The Chery Egypt distributor lists this service center. The cited Chery card governs the site’s Chery contact and hours. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | El-Beshlawy - Beheira | The agricultural road next to the civil defense - Damanhour City - Beheira | 01017255755',
      },
    },
  },
  'Chery Authorized Service Center - Elite Auto': {
    fieldSources: {
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Elite Auto (Authorized Service Center)',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Intersection of Al-Horreya Road (Cihan) with Mahmoud Sibawayh Street - Quesna',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Intersection of Al-Horreya Road (Cihan) with Mahmoud Sibawayh Street - Quesna',
      },
      openingHours: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: '09:00 A.M - 17:00 P.M',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Quesna',
    quotes: {
      city: 'Intersection of Al-Horreya Road (Cihan) with Mahmoud Sibawayh Street - Quesna',
      address: 'Intersection of Al-Horreya Road (Cihan) with Mahmoud Sibawayh Street - Quesna',
      phone: null,
      openingHours: '09:00 A.M - 17:00 P.M',
    },
    address: 'Intersection of Al-Horreya Road (Cihan) with Mahmoud Sibawayh Street - Quesna',
    phone: null,
    unavailable: {
      phone:
        'The distributor prints an incomplete mobile number, so no usable Chery number was carried forward.',
    },
    openingHours: '09:00 A.M - 17:00 P.M',
    openingHoursScope: 'service',
    note: 'The Chery Egypt distributor lists this service center. The cited Chery card governs the site’s Chery contact and hours. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | Elite Auto - Quesna | The intersection of Al-Hurriya Road (Ceyhan) with Mahmoud Sibawayh Street - Quesna | 01005774700',
      },
      Changan: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Changan | Elite Auto - Menoufia | Sheikh Mahmoud Sibawayh, Quesna City, Quesna Center, Menoufia Governorate | 15050',
      },
    },
  },
  'Chery Authorized Service Center - New Car service': {
    fieldSources: {
      openingHours: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-19',
        quote: '09:00 AM - 17:00 PM',
      },
      name: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'New Car service (Authorized Service Center)',
      },
      city: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Nafesha Al Bahriya - next to the cooling plant in Queen - Ismailia Center',
      },
      address: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Nafesha Al Bahriya - next to the cooling plant in Queen - Ismailia Center',
      },
    },
    brandEvidence: {
      Chery: {
        sourceKey: 'chery-eg-find-us',
        fetchedAt: '2026-12-18',
        quote: 'Find us | Chery Egypt | GB Auto',
      },
    },
    city: 'Ismailia',
    quotes: {
      city: 'Nafesha Al Bahriya - next to the cooling plant in Queen - Ismailia Center',
      address: 'Nafesha Al Bahriya - next to the cooling plant in Queen - Ismailia Center',
      phone: null,
      openingHours: '09:00 AM - 17:00 PM',
    },
    address: 'Nafesha Al Bahriya - next to the cooling plant in Queen - Ismailia Center',
    phone: null,
    unavailable: {
      phone:
        'The distributor prints an incomplete mobile number, so no usable Chery number was carried forward.',
    },
    openingHours: '09:00 AM - 17:00 PM',
    openingHoursScope: 'branch',
    note: 'The Chery Egypt distributor lists this service center. The hours recorded here come from the GB Auto after-sales card that matches this site by address and the 16661 Chery network number; the Chery page itself publishes no hours for it. The GB Auto aftersales locator also identifies the same workshop under its other listed brand(s); published brand hours may differ.',
    extraBrands: {
      Hyundai: {
        sourceKey: 'gb-auto-service',
        fetchedAt: '2026-12-18',
        quote:
          'Hyundai | New Car - Ismailia | Nafesha El Bahareya - next to the Refrigeration Factory in Malakah - Ismailia Center | 01024603000',
      },
    },
  },
  'Mitsubishi Service Center - Diamond Motors Point Avenue': {
    openingHours: null,
    quotes: {
      openingHours: null,
    },
    unavailable: {
      openingHours: 'The dealer locator leaves this service row’s Working hours cell blank.',
    },
  },
  'Mitsubishi Service Center - CIG': {
    openingHours: '9:00 AM 5:00 PM',
    openingHoursScope: 'branch',
    quotes: {
      openingHours:
        'COMMERCIAL INDUSTRIAL GROUP CIG | Sales Spare Parts Service | Km.21 Cairo - Ismailia Road | 16512 01002405060 01002555898 | 9:00 AM 5:00 PM',
    },
    unavailable: {},
    fieldSources: {
      openingHours: {
        sourceKey: 'mitsubishi-eg-dealer-locator',
        fetchedAt: '2026-12-19',
        quote:
          'COMMERCIAL INDUSTRIAL GROUP CIG | Sales Spare Parts Service | Km.21 Cairo - Ismailia Road | 16512 01002405060 01002555898 | 9:00 AM 5:00 PM',
      },
    },
  },
  'BMW Center Motor City': {
    openingHours: 'From Saturday to Wednesday from 9 AM to 6 PM',
    quotes: {
      openingHours: 'From Saturday to Wednesday from 9 AM to 6 PM',
      address: 'Ring Road, Motor City, Kattameya',
      city: 'Ring Road, Motor City, Kattameya',
      phone: 'Contact us at 19269 hotline for any questions.',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'From Saturday to Wednesday from 9 AM to 6 PM',
      },
      address: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Ring Road, Motor City, Kattameya',
      },
      city: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Ring Road, Motor City, Kattameya',
      },
      phone: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Contact us at 19269 hotline for any questions.',
      },
    },
    openingHoursScope: 'service',
    address: 'Ring Road, Motor City, Kattameya',
    city: 'Kattameya',
    phone: '19269',
    note: 'BMW Egypt lists this physical service center and its service hours; 19269 is the BMW Egypt network hotline, not a direct branch line.',
  },
  'BMW Center Glory Square': {
    openingHours: 'From Sunday to Thursday from 9 AM to 6 PM',
    quotes: {
      openingHours: 'From Sunday to Thursday from 9 AM to 6 PM',
      address: 'No. 25, Glory Square, Kattameya',
      city: 'No. 25, Glory Square, Kattameya',
      phone: 'Contact us at 19269 hotline for any questions.',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'From Sunday to Thursday from 9 AM to 6 PM',
      },
      address: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'No. 25, Glory Square, Kattameya',
      },
      city: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'No. 25, Glory Square, Kattameya',
      },
      phone: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Contact us at 19269 hotline for any questions.',
      },
    },
    openingHoursScope: 'service',
    address: 'No. 25, Glory Square, Kattameya',
    city: 'Kattameya',
    phone: '19269',
    note: 'BMW Egypt lists this physical service center and its service hours; 19269 is the BMW Egypt network hotline, not a direct branch line.',
  },
  'BMW Center Alexandria': {
    openingHours: 'From Sunday to Thursday from 9 AM to 6 PM',
    quotes: {
      openingHours: 'From Sunday to Thursday from 9 AM to 6 PM',
      address: 'Al-Qabari, Al-Basal Port',
      city: 'BMW Center Alexandria',
      phone: 'Contact us at 19269 hotline for any questions.',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'From Sunday to Thursday from 9 AM to 6 PM',
      },
      address: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Al-Qabari, Al-Basal Port',
      },
      city: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'BMW Center Alexandria',
      },
      phone: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Contact us at 19269 hotline for any questions.',
      },
    },
    openingHoursScope: 'service',
    address: 'Al-Qabari, Al-Basal Port',
    city: 'Alexandria',
    phone: '19269',
    note: 'BMW Egypt lists this physical service center and its service hours; 19269 is the BMW Egypt network hotline, not a direct branch line.',
  },
  'BMW Center North Coast': {
    openingHours: 'All week from 2 PM to 10 PM',
    quotes: {
      openingHours: 'All week from 2 PM to 10 PM',
      address: 'Sidi AbdelRahman, KM 140 North Coast Road',
      city: 'Sidi AbdelRahman, KM 140 North Coast Road',
      phone: 'Contact us at 19269 hotline for any questions.',
    },
    fieldSources: {
      openingHours: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'All week from 2 PM to 10 PM',
      },
      address: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Sidi AbdelRahman, KM 140 North Coast Road',
      },
      city: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Sidi AbdelRahman, KM 140 North Coast Road',
      },
      phone: {
        sourceKey: 'bmw-eg-dealer-locator',
        fetchedAt: '2026-12-18',
        quote: 'Contact us at 19269 hotline for any questions.',
      },
    },
    openingHoursScope: 'service',
    address: 'Sidi AbdelRahman, KM 140 North Coast Road',
    city: 'Sidi AbdelRahman',
    phone: '19269',
    note: 'BMW Egypt lists this physical service center and its service hours; 19269 is the BMW Egypt network hotline, not a direct branch line.',
  },
};

export const WP45B_OMITTED: ReadonlySet<string> = new Set(['Kia Service Center - Abu Rawash']);

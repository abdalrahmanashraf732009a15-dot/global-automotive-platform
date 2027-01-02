/** Pure place/contact helpers for the workshop directory (see workshops.ts). */

/* The locator rows spell the same place several ways (Cairo / القاهرة,
   Qena / Qene / قنا, plain typos like Aswen and South Sainai). The city
   filter is an exact match, so each spelling was its own city and picking
   one hid the others. Only same-place spellings merge, to the spelling the
   most rows already use; the raw value stays in the JSON, an unknown value
   passes through untouched, and city-versus-governorate rows (Tanta next to
   Gharbia) are a data decision this map deliberately does not make. */
const CITY_SPELLINGS: Record<string, string> = {
  القاهرة: 'Cairo',
  قنا: 'Qena',
  Qene: 'Qena',
  السويس: 'Suez',
  الغردقة: 'Hurghada',
  'Red Sea - Hurghada': 'Hurghada',
  Aswen: 'Aswan',
  Assuit: 'Asyut',
  'Beni Sueif': 'Beni Suef',
  Daqahliya: 'Dakahlia',
  داخلية: 'Dakahlia',
  Monufia: 'Menoufia',
  'South Sainai': 'South Sinai',
};

export function canonicalCity(city: string | null): string | null {
  if (!city) return city;
  return CITY_SPELLINGS[city.trim()] ?? city;
}

/* The canonical values mix cities (Tanta, Mansoura) with governorates
   (Gharbia, Dakahlia) because that is what the locator rows state, so the
   filter is labelled city/governorate and no value is split, merged into
   its capital, or dropped to tidy the list. This table only gives each
   canonical value its Arabic name beside the English one the rows use:
   the filter value itself stays the canonical spelling, an Arabic visitor
   reads and can search «طنطا» or «الغربية», and an unknown value passes
   through untouched in both languages. */
/* Keyed by the Arabic name, like the spellings above; the reverse map
   the label and the search read is built from it once. */
const PLACE_NAMES: Record<string, string> = {
  الإسكندرية: 'Alexandria',
  أسيوط: 'Asyut',
  أسوان: 'Aswan',
  'بني سويف': 'Beni Suef',
  القاهرة: 'Cairo',
  الدقهلية: 'Dakahlia',
  دمياط: 'Damietta',
  الغربية: 'Gharbia',
  الجيزة: 'Giza',
  الغردقة: 'Hurghada',
  الإسماعيلية: 'Ismailia',
  الأقصر: 'Luxor',
  المنصورة: 'Mansoura',
  المنوفية: 'Menoufia',
  المنيا: 'Minya',
  'شمال سيناء': 'North Sinai',
  القليوبية: 'Qalyubia',
  قنا: 'Qena',
  'البحر الأحمر': 'Red Sea',
  سوهاج: 'Sohag',
  'جنوب سيناء': 'South Sinai',
  السويس: 'Suez',
  طنطا: 'Tanta',
};

const PLACE_NAMES_AR: Record<string, string> = Object.fromEntries(
  Object.entries(PLACE_NAMES).map(([arabic, english]) => [english, arabic]),
);

/** The place name a visitor reads: Arabic in the Arabic locale when the
    table knows the canonical value, the value itself otherwise. */
export function placeLabel(city: string | null, locale: string): string | null {
  if (!city) return city;
  return locale === 'ar' ? (PLACE_NAMES_AR[city] ?? city) : city;
}

/** Both spellings of a place for the search haystack, so «القاهرة» finds
    the rows the filter value calls Cairo and «Cairo» still does. */
export function placeSearchTerms(city: string | null): string[] {
  if (!city) return [];
  const arabic = PLACE_NAMES_AR[city];
  return arabic ? [city, arabic] : [city];
}

/** A `tel:` href only for a number that can actually be dialled. An
    Egyptian number is +20 and then 9 digits (a landline) or 10 (a
    mobile) and nothing else: one collected row carries 11 digits after
    +20 (13 digits in all), which no Egyptian line has, so it is shown
    as plain text until the source is re-verified rather than offered
    as a call that cannot connect. Another collected row glues two
    numbers into 22 digits. Other country codes keep the plain E.164
    shape (a plus and 8-15 digits). Nothing is split or guessed. */
export function phoneHref(phone: string | null): string | null {
  if (!phone) return null;
  const compact = phone.replace(/[\s()-]/g, '');
  if (compact.startsWith('+20')) {
    return /^\+20\d{9,10}$/.test(compact) ? `tel:${compact}` : null;
  }
  return /^\+[1-9]\d{7,14}$/.test(compact) ? `tel:${compact}` : null;
}

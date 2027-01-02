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

/** A `tel:` href only for a number that can actually be dialled (E.164:
    a plus and 8-15 digits). One collected row glues two numbers into 23
    digits; rendering it as a call link promises a call that cannot
    connect, so callers show such a value as plain text instead — the
    information stays, the dead link goes. Nothing is split or guessed. */
export function phoneHref(phone: string | null): string | null {
  if (!phone) return null;
  const compact = phone.replace(/[\s()-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(compact) ? `tel:${compact}` : null;
}

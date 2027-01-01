/**
 * Fold text for market-name search matching: strip diacritics/tatweel, unify
 * Arabic letter variants and digits, expand a few Latin ligatures, lowercase.
 *
 * This lives in lib, not in SearchAutocomplete, on purpose: CommunityFeed,
 * StudioApproved, DealersBrowser, WorkshopsBrowser and MyPartOffers need only
 * this function, and importing it from the client component file pulled the
 * whole autocomplete (combobox/listbox) into their first-load JS - measured
 * 2027-01-01 in the community chunk, which carried aria-autocomplete code no
 * community page renders, and pushed /[locale]/community over its bundle
 * budget. SearchAutocomplete re-exports it so existing imports keep working.
 */
export function foldSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/ـ/g, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, String.fromCharCode(0x0627))
    .replace(/\u0629/g, String.fromCharCode(0x0647))
    .replace(/\u0649/g, String.fromCharCode(0x064a))
    .replace(/\u0624/g, String.fromCharCode(0x0648))
    .replace(/\u0626/g, String.fromCharCode(0x064a))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/æ/gi, 'ae')
    .replace(/œ/gi, 'oe')
    .replace(/ß/gi, 'ss')
    .replace(/ł/gi, 'l')
    .replace(/ø/gi, 'o')
    .replace(/đ/gi, 'd')
    .replace(/ð/gi, 'd')
    .replace(/þ/gi, 'th')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

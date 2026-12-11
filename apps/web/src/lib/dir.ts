/**
 * The text direction a locale reads in.
 *
 * Arabic is the only right-to-left locale the site serves; English reads left to
 * right. The mapping is one function because the same ternary was being retyped
 * in the locale layout, the footer and the home page, and each copy is a place
 * where a new locale or a flipped default would have to be found and fixed.
 *
 * The parameter is `string` rather than `Locale`: route params arrive as strings
 * and the answer for anything that is not Arabic is the same as English, so a
 * cast at every call site would buy nothing. `Locale` still names the two locales
 * the app serves, for code that needs the narrower type.
 */
export type Locale = 'ar' | 'en';

export type Direction = 'rtl' | 'ltr';

/** `'ar'` reads right to left; every other locale reads left to right. */
export function dirFor(locale: string): Direction {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

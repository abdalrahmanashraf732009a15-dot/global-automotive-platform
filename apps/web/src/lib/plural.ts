/**
 * Arabic needs the count to agree with the noun, and it has six categories, not two:
 * zero (0), one (1), two (2), few (3-10), many (11-99) and other (100+ and fractions).
 * English has one and other. `Intl.PluralRules` picks the category for the locale, so
 * the messages carry one string per category and the component asks for the right one
 * instead of printing a fixed word next to every number.
 *
 * Every locale's messages must carry all six keys even where the locale never selects
 * them, so the two files stay the same shape.
 */
export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

export function pluralCategory(locale: string, count: number): PluralCategory {
  return new Intl.PluralRules(locale).select(count) as PluralCategory;
}

/** Message key for a count, e.g. countKey('showCount', 'ar', 5) -> 'showCount.few'. */
export function countKey(base: string, locale: string, count: number): string {
  return `${base}.${pluralCategory(locale, count)}`;
}

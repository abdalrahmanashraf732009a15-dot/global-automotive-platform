/**
 * The comparison rule the owner's order META-A-UNBLOCK names for #119 (part 3,
 * 2026-12-26 08:36), written as the order writes it: NFKC, trim, lowercase, every
 * dash form in the class below becomes a space, and runs of whitespace collapse to
 * one space. The class is hyphen, non-breaking hyphen, figure dash, en dash, em
 * dash and underscore (U+002D, U+2010-U+2012, U+2013, U+2014, U+005F), with the
 * `+` the order gives it. There is no final trim: the whitespace collapse is the
 * last step.
 *
 * The rule is applied to both operands. On the stored side it lives in the database:
 * migration 0055 puts the same step inside `search_normalize()`, which folds every
 * catalogue name and every `translations.value` the search compares. On the query
 * side it is here, and `ArabicNormalizer.normalize` runs it before the folding, so
 * the API's fold and the database's fold stay one rule.
 *
 * This is not the folding function on its own. `ArabicNormalizer.normalize` and the
 * SQL `search_normalize()` remain the pair that agrees on the same inputs, and a
 * test in apps/api/test/search.spec.ts fails if they drift.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[-‐-‒–—_]+/g, ' ')
    .replace(/\s+/g, ' ');
}

import { normalizeSearchText } from './search-text';

/**
 * The rule set the catalogue search compares by, as the owner's order writes it. The
 * case these pin is the dash: the Arabic name the catalogue stores as "بي ام دبليو"
 * and the same name typed as "بي-ام-دبليو" were two different strings to the
 * comparison, so the hyphenated spelling answered nothing.
 */
describe('normalizeSearchText', () => {
  it('turns a dash and an underscore into a space', () => {
    expect(normalizeSearchText('بي-ام-دبليو')).toBe('بي ام دبليو');
    expect(normalizeSearchText('Mercedes-Benz')).toBe('mercedes benz');
    expect(normalizeSearchText('C_Class')).toBe('c class');
    expect(normalizeSearchText('C-Class_Coupe')).toBe('c class coupe');
  });

  it('splits every dash form the order names, not only the ASCII hyphen', () => {
    /* hyphen, non-breaking hyphen, figure dash, en dash, em dash, underscore */
    for (const dash of ['\u002D', '\u2010', '\u2011', '\u2012', '\u2013', '\u2014', '\u005F']) {
      expect(normalizeSearchText(`C${dash}Class`)).toBe('c class');
    }
  });

  it('leaves the marks the order does not name alone', () => {
    /* U+2015 horizontal bar and U+2212 minus sign have no compatibility mapping, so
       NFKC leaves them and the class does not carry them: they stay inside the word. */
    expect(normalizeSearchText('C\u2015Class')).toBe('c\u2015class');
    expect(normalizeSearchText('C\u2212Class')).toBe('c\u2212class');
  });

  it('splits the compatibility forms only because NFKC folds them into the class', () => {
    /* U+FF0D and U+FE63 fold to U+002D, U+FE58 folds to U+2014: the owner's rule
       working through NFKC, not a wider class. */
    expect(normalizeSearchText('C\uFF0DClass')).toBe('c class');
    expect(normalizeSearchText('C\uFE63Class')).toBe('c class');
    expect(normalizeSearchText('C\uFE58Class')).toBe('c class');
  });

  it('folds NFKC and the case, and trims the ends', () => {
    expect(normalizeSearchText('Ｃ－Ｃｌａｓｓ')).toBe('c class');
    expect(normalizeSearchText('  TOYOTA  ')).toBe('toyota');
  });

  it('collapses the runs of space a dash leaves behind', () => {
    expect(normalizeSearchText('بي - ام  -  دبليو')).toBe('بي ام دبليو');
    expect(normalizeSearchText('a__b')).toBe('a b');
  });

  it('leaves a name that already uses one space between its words alone', () => {
    expect(normalizeSearchText('بي ام دبليو')).toBe('بي ام دبليو');
    expect(normalizeSearchText('BMW')).toBe('bmw');
  });

  it('keeps the space a dash at either end leaves, by design', () => {
    /* The order has no final trim: its last step is the whitespace collapse. The search
       never compares this raw form - ArabicNormalizer.normalize runs the rule and then
       trims, which is what search_normalize()'s btrim does on the database side - so the
       edge is declared here instead of turning up in a diff. */
    expect(normalizeSearchText('C-')).toBe('c ');
    expect(normalizeSearchText('-C')).toBe(' c');
  });

  it('is idempotent', () => {
    for (const input of ['بي-ام-دبليو', 'Mercedes-Benz', '  C_Class ', 'C\u2015Class']) {
      const once = normalizeSearchText(input);
      expect(normalizeSearchText(once)).toBe(once);
    }
  });
});

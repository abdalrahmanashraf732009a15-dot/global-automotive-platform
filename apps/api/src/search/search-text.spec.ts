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

  it('folds the class the order names to a space, by code point', () => {
    const cps = (value: string) => [...value].map((c) => c.codePointAt(0));
    const folded = [0x63, 0x20, 0x63, 0x6c, 0x61, 0x73, 0x73]; // c space c l a s s
    for (const dash of [0x002d, 0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x005f]) {
      expect(cps(normalizeSearchText(`C${String.fromCodePoint(dash)}Class`))).toEqual(folded);
    }
  });

  it('leaves U+2015 and U+2212 exactly as they are, and the forms NFKC sends to them', () => {
    /* Outside the class, so they survive as themselves. NFKC folds the superscript and the
       subscript minus (U+207B, U+208B) onto U+2212 first, so those reach the same result:
       the class does not widen to them, they simply arrive at a character it leaves alone. */
    const cps = (value: string) => [...value].map((c) => c.codePointAt(0));
    const kept = (mark: number) => [0x63, mark, 0x63, 0x6c, 0x61, 0x73, 0x73];
    for (const outside of [0x2015, 0x2212]) {
      expect(cps(normalizeSearchText(`C${String.fromCodePoint(outside)}Class`))).toEqual(
        kept(outside),
      );
    }
    for (const compat of [0x207b, 0x208b]) {
      expect(cps(normalizeSearchText(`C${String.fromCodePoint(compat)}Class`))).toEqual(
        kept(0x2212),
      );
    }
  });

  it('folds a dash inside words and at either end, and leaves U+2015 where it stood', () => {
    const cps = (value: string) => [...value].map((c) => c.codePointAt(0));
    expect(cps(normalizeSearchText('Mercedes\u2014Benz'))).toEqual(cps('mercedes benz'));
    expect(cps(normalizeSearchText('Mercedes\u2015Benz'))).toEqual(cps('mercedes\u2015benz'));
    expect(cps(normalizeSearchText('C-'))).toEqual([0x63, 0x20]);
    expect(cps(normalizeSearchText('-C'))).toEqual([0x20, 0x63]);
    expect(cps(normalizeSearchText('C\u2015'))).toEqual([0x63, 0x2015]);
    expect(cps(normalizeSearchText('\u2015C'))).toEqual([0x2015, 0x63]);
  });

  it('passes a private-use character through untouched, so no input collides with the rule', () => {
    /* U+2015 and U+2212 are carried through as themselves and nothing stands in for them,
       so a private-use character in the input is just another character. An earlier shape
       of the rule used U+E000/U+E001 as placeholders and turned a literal one into
       U+2015/U+2212; this is the assertion that keeps that from coming back. The hyphen
       beside them is not an exception: it still folds to a space. */
    const cps = (value: string) => [...value].map((c) => c.codePointAt(0));
    expect(cps(normalizeSearchText('\uE000'))).toEqual([0xe000]);
    expect(cps(normalizeSearchText('\uE001'))).toEqual([0xe001]);
    expect(cps(normalizeSearchText('\uE000\uE001'))).toEqual([0xe000, 0xe001]);
    expect(cps(normalizeSearchText('A\uE000\u2015\uE001\u2212-B'))).toEqual([
      0x61, 0xe000, 0x2015, 0xe001, 0x2212, 0x20, 0x62,
    ]);
  });

  it('is idempotent', () => {
    for (const input of ['بي-ام-دبليو', 'Mercedes-Benz', '  C_Class ', 'C\u2015Class']) {
      const once = normalizeSearchText(input);
      expect(normalizeSearchText(once)).toBe(once);
    }
  });
});

import { ArabicNormalizer } from './arabic-normalizer';

/**
 * Unit tests for the folding rules and the synonym dictionary. The integration
 * suite (test/search.spec.ts) additionally proves these rules agree with
 * search_normalize() in the database.
 */
describe('ArabicNormalizer.normalize', () => {
  it('folds the alef forms to a bare alef', () => {
    expect(ArabicNormalizer.normalize('أحمد')).toBe('احمد');
    expect(ArabicNormalizer.normalize('إبراهيم')).toBe('ابراهيم');
    expect(ArabicNormalizer.normalize('آدم')).toBe('ادم');
    expect(ArabicNormalizer.normalize('ٱلسلام')).toBe('السلام');
  });

  it('folds ta marbuta to heh and alef maqsura to yeh', () => {
    expect(ArabicNormalizer.normalize('سيارة')).toBe('سياره');
    expect(ArabicNormalizer.normalize('مستشفى')).toBe('مستشفي');
  });

  it('removes tashkeel and tatweel', () => {
    expect(ArabicNormalizer.normalize('مَرْسِيدِس')).toBe('مرسيدس');
    expect(ArabicNormalizer.normalize('مـرسـيـدس')).toBe('مرسيدس');
    // The hamza marks that a Unicode decomposition would leave behind.
    expect(ArabicNormalizer.normalize('ا\u0654حمد')).toBe('احمد');
  });

  it('lowercases and folds Latin diacritics', () => {
    expect(ArabicNormalizer.normalize('Mercedes-Benz')).toBe('mercedes benz');
    expect(ArabicNormalizer.normalize('Café')).toBe('cafe');
    expect(ArabicNormalizer.normalize('Citroën')).toBe('citroen');
  });

  it('splits a dash the way the database folds it, and only the forms the order names', () => {
    expect(ArabicNormalizer.normalize('بي-ام-دبليو')).toBe('بي ام دبليو');
    expect(ArabicNormalizer.normalize('C_Class')).toBe('c class');
    // NFKC folds the compatibility forms into the class; U+2015 and U+2212 stay.
    expect(ArabicNormalizer.normalize('C\uFF0DClass')).toBe('c class');
    expect(ArabicNormalizer.normalize('C\u2015Class')).toBe('c\u2015class');
    expect(ArabicNormalizer.normalize('C\u2212Class')).toBe('c\u2212class');
  });

  it('collapses whitespace and trims the ends', () => {
    expect(ArabicNormalizer.normalize('  بي   ام\t دبليو \n')).toBe('بي ام دبليو');
  });

  it('is idempotent', () => {
    for (const input of ['سيارة', 'Mercedes', '  بي ام دبليو ', 'Café  Noir']) {
      const once = ArabicNormalizer.normalize(input);
      expect(ArabicNormalizer.normalize(once)).toBe(once);
    }
  });

  it('folds a query that is only diacritics to an empty string', () => {
    expect(ArabicNormalizer.normalize('\u064B\u0651')).toBe('');
  });
});

describe('ArabicNormalizer.expandSynonyms', () => {
  const terms = (q: string) => ArabicNormalizer.expandSynonyms(q).terms;
  const concepts = (q: string) => ArabicNormalizer.expandSynonyms(q).concepts;

  it('treats the generic vehicle words as the vehicle concept', () => {
    for (const q of ['سيارة', 'عربية', 'مركبة', 'car', 'vehicle', 'Cars']) {
      expect(concepts(q)).toContain('vehicle');
    }
    expect(terms('سيارة')).toEqual(expect.arrayContaining(['car', 'vehicle', 'سياره']));
  });

  it('treats the parts words as the part concept', () => {
    for (const q of ['قطع غيار', 'spare parts', 'parts', 'Part']) {
      expect(concepts(q)).toContain('part');
    }
  });

  it('expands the transmission words', () => {
    for (const q of ['فتيس', 'ناقل حركة', 'transmission', 'gearbox']) {
      expect(terms(q)).toEqual(expect.arrayContaining(['transmission', 'gearbox']));
    }
  });

  it('expands each brand the order names, Arabic and Latin', () => {
    expect(terms('بي ام دبليو')).toEqual(['bmw', 'بي ام دبليو']);
    expect(terms('BMW')).toEqual(['bmw']);
    expect(terms('مرسيدس')).toEqual(expect.arrayContaining(['mercedes', 'mercedes benz', 'benz']));
    expect(terms('Mercedes-Benz')).toEqual(
      expect.arrayContaining(['mercedes', 'mercedes benz', 'benz']),
    );
    expect(terms('تويوتا')).toEqual(['toyota', 'تويوتا']);
    expect(terms('Toyota')).toEqual(['toyota']);
    expect(terms('هيونداي')).toEqual(['hyundai', 'هيونداي']);
    expect(terms('Hyundai')).toEqual(['hyundai']);
    expect(terms('نيسان')).toEqual(['nissan', 'نيسان']);
    expect(terms('Nissan')).toEqual(['nissan']);
    expect(terms('شيفروليه')).toEqual(['chevrolet', 'chevy', 'شيفروليه']);
    expect(terms('Chevy')).toEqual(['chevrolet', 'chevy']);
  });

  it('matches a multi-word phrase as one phrase, not word by word', () => {
    // "بي ام دبليو" is one dictionary entry: "ام" on its own is not a term.
    expect(terms('بي ام دبليو')).not.toContain('ام');
    expect(terms('قطع غيار')).not.toContain('غيار');
  });

  it('keeps a word the dictionary does not know, so it can still match', () => {
    expect(terms('تويوتا كورولا')).toEqual(['toyota', 'تويوتا', 'كورولا']);
  });

  it('folds before it looks a phrase up', () => {
    expect(terms('بي إم دبليو')).toEqual(terms('بي ام دبليو'));
    expect(terms('  TOYOTA ')).toEqual(['toyota']);
  });

  it('returns nothing for an empty or diacritic-only query', () => {
    expect(ArabicNormalizer.expandSynonyms('')).toEqual({ terms: [], concepts: [] });
    expect(ArabicNormalizer.expandSynonyms('\u064B')).toEqual({ terms: [], concepts: [] });
  });

  it('deduplicates repeated terms', () => {
    expect(terms('toyota toyota')).toEqual(['toyota']);
  });
});

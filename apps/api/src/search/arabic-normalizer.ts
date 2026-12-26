/**
 * Arabic-aware folding for the catalogue search, plus the hand-built synonym
 * dictionary. Everything here is pure: no database, no I/O.
 *
 * The folding rules are the ones the migrations encode in SQL (`search_normalize`:
 * 0011's folding, 0055's dash rule), applied in the same order, because the query is
 * folded here and the catalogue text is folded there. apps/api/test/search.spec.ts
 * calls the SQL function and this class on the same inputs and fails if the two
 * disagree, so a change on one side cannot drift silently.
 *
 *   0. The owner's comparison rule (normalizeSearchText): NFKC, trim, lowercase,
 *      every dash form to a space, runs of whitespace collapsed. Both operands go
 *      through it - the query here, the stored text inside search_normalize() since
 *      migration 0055 - so "بي-ام-دبليو" and "بي ام دبليو" are one string.
 *   1. Arabic diacritics (tashkeel), the hamza marks and tatweel are removed.
 *   2. alef with hamza (أ إ آ ٱ) folds to bare alef; ta marbuta (ة) folds to
 *      heh (ه); alef maqsura (ى) folds to yeh (ي).
 *   3. Latin diacritics are removed ("café" and "cafe" match), which is what
 *      unaccent() does on the database side.
 *   4. Case is folded, runs of whitespace collapse to one space, ends trimmed.
 */

import { normalizeSearchText } from './search-text';

/** Tashkeel, the three hamza marks and tatweel (U+0640). */
const ARABIC_MARKS = /[\u064B-\u0652\u0653-\u0655\u0670\u0640]/g;
const ALEF_FORMS = /[\u0623\u0625\u0622\u0671]/g;
const TA_MARBUTA = /\u0629/g;
const ALEF_MAQSURA = /\u0649/g;
/** What NFD leaves behind for a Latin letter that carried a diacritic. */
const LATIN_MARKS = /[\u0300-\u036f]/g;

/** A category word that names no entity of its own: "any car", "any part". */
export type SearchConcept = 'vehicle' | 'part';

export interface SynonymExpansion {
  /** Terms to look for, in the order the dictionary lists them. */
  terms: string[];
  /** Category words found in the query. */
  concepts: SearchConcept[];
}

interface SynonymEntry {
  /** What the phrase is turned into. */
  terms: string[];
  /** Category the phrase stands for, when it stands for one. */
  concept?: SearchConcept;
  /** Every spelling that reaches this entry, written naturally. */
  phrases: string[];
}

/**
 * The dictionary. Hand-built, one entry per group the order names, plus the
 * spellings people actually type (with and without hamza, with and without the
 * Latin brand suffix). A phrase is matched whole, so "بي ام دبليو" is one entry
 * and not three words that happen to sit next to each other.
 */
const DICTIONARY: SynonymEntry[] = [
  {
    concept: 'vehicle',
    terms: ['car', 'vehicle'],
    phrases: [
      'سيارة',
      'سياره',
      'سيارات',
      'عربية',
      'عربيه',
      'عربيات',
      'مركبة',
      'مركبه',
      'مركبات',
      'car',
      'cars',
      'vehicle',
      'vehicles',
      'auto',
      'automobile',
    ],
  },
  {
    concept: 'part',
    terms: ['parts', 'part'],
    phrases: [
      'قطع غيار',
      'قطع الغيار',
      'قطعة غيار',
      'قطعه غيار',
      'سبير',
      'سبيرات',
      'parts',
      'part',
      'spare parts',
      'spare part',
      'spares',
    ],
  },
  {
    terms: ['transmission', 'gearbox', 'فتيس', 'ناقل حركه'],
    phrases: [
      'فتيس',
      'الفتيس',
      'ناقل حركة',
      'ناقل حركه',
      'ناقل',
      'جيربوكس',
      'transmission',
      'transmissions',
      'gearbox',
      'gearboxes',
    ],
  },
  {
    terms: ['bmw'],
    phrases: ['بي ام دبليو', 'بي إم دبليو', 'بي ام', 'bmw', 'b.m.w', 'بى ام دبليو'],
  },
  {
    terms: ['mercedes', 'mercedes-benz', 'benz'],
    phrases: [
      'مرسيدس',
      'مرسيدس بنز',
      'مرسيدس-بنز',
      'مرسيدس بنز',
      'بنز',
      'mercedes',
      'mercedes benz',
      'mercedes-benz',
      'mercedesbenz',
      'benz',
    ],
  },
  { terms: ['toyota'], phrases: ['تويوتا', 'toyota'] },
  { terms: ['hyundai'], phrases: ['هيونداي', 'هيونداى', 'هيوندايه', 'hyundai'] },
  { terms: ['nissan'], phrases: ['نيسان', 'nissan'] },
  {
    terms: ['chevrolet', 'chevy'],
    phrases: ['شيفروليه', 'شفروليه', 'شيفرولية', 'chevrolet', 'chevy', 'chev'],
  },
];

/** Longest phrase in the dictionary, in words: the window the matcher tries. */
const MAX_PHRASE_WORDS = 4;

/**
 * The dictionary keyed by folded phrase. Built once at load: every phrase is
 * folded with the same rules the query gets, so "بي إم دبليو" and "بي ام دبليو"
 * reach the same entry without being written twice by hand.
 */
const PHRASES = new Map<string, SynonymEntry>();

export class ArabicNormalizer {
  /**
   * Folds one string into the form both sides compare. Idempotent: normalizing
   * a normalized string changes nothing.
   *
   * The owner's comparison rule comes first (normalizeSearchText): a dash or an
   * underscore is a space, and the database applies the same step inside
   * search_normalize() (migration 0055), so a name stored with spaces and the same
   * name typed with a dash reach the same form.
   */
  static normalize(input: string): string {
    return normalizeSearchText(input)
      .replace(ARABIC_MARKS, '')
      .replace(ALEF_FORMS, '\u0627')
      .replace(TA_MARBUTA, '\u0647')
      .replace(ALEF_MAQSURA, '\u064A')
      .normalize('NFD')
      .replace(LATIN_MARKS, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Folds the query, then walks it word by word: the longest dictionary phrase
   * starting at each position is replaced by that entry's terms, and a word the
   * dictionary does not know is kept as a term of its own, so "تويوتا كورولا"
   * searches for toyota and for كورولا.
   */
  static expandSynonyms(input: string): SynonymExpansion {
    const normalized = ArabicNormalizer.normalize(input);
    const terms: string[] = [];
    const concepts: SearchConcept[] = [];
    const pushTerm = (term: string): void => {
      const folded = ArabicNormalizer.normalize(term);
      if (folded && !terms.includes(folded)) terms.push(folded);
    };

    const words = normalized ? normalized.split(' ') : [];
    let at = 0;
    while (at < words.length) {
      let matched = 0;
      for (let size = Math.min(MAX_PHRASE_WORDS, words.length - at); size >= 1; size -= 1) {
        const phrase = words.slice(at, at + size).join(' ');
        const entry = PHRASES.get(phrase);
        if (!entry) continue;
        for (const term of entry.terms) pushTerm(term);
        /* The phrase itself is searched too: a row that carries this Arabic name
           (a translation, a category, a listing) matches even when the Latin
           spelling the dictionary knows is not in that row. */
        pushTerm(phrase);
        if (entry.concept && !concepts.includes(entry.concept)) concepts.push(entry.concept);
        matched = size;
        break;
      }
      if (matched === 0) {
        pushTerm(words[at]);
        at += 1;
      } else {
        at += matched;
      }
    }
    return { terms, concepts };
  }
}

for (const entry of DICTIONARY) {
  for (const phrase of entry.phrases) {
    const key = ArabicNormalizer.normalize(phrase);
    if (key) PHRASES.set(key, entry);
  }
}

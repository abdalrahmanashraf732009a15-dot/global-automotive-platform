/**
 * Arabic-aware folding for the catalogue search, plus the hand-built synonym
 * dictionary. Everything here is pure: no database, no I/O.
 *
 * The folding rules are the ones migration 0011 encodes in SQL
 * (`search_normalize`), applied in the same order, because the query is folded
 * here and the catalogue text is folded there. apps/api/test/search.spec.ts
 * calls the SQL function and this class on the same inputs and fails if the two
 * disagree, so a change on one side cannot drift silently.
 *
 *   1. Arabic diacritics (tashkeel), the hamza marks and tatweel are removed.
 *   2. alef with hamza (أ إ آ ٱ) folds to bare alef; ta marbuta (ة) folds to
 *      heh (ه); alef maqsura (ى) folds to yeh (ي).
 *   3. Latin diacritics are removed ("café" and "cafe" match), which is what
 *      unaccent() does on the database side.
 *   4. Case is folded, runs of whitespace collapse to one space, ends trimmed.
 */

/** Tashkeel, the three hamza marks and tatweel (U+0640). */
const ARABIC_MARKS = /[\u064B-\u0652\u0653-\u0655\u0670\u0640]/g;
const ALEF_FORMS = /[\u0623\u0625\u0622\u0671]/g;
const TA_MARBUTA = /\u0629/g;
const ALEF_MAQSURA = /\u0649/g;
/** What NFD leaves behind for a Latin letter that carried a diacritic. */
const LATIN_MARKS = /[\u0300-\u036f]/g;

/**
 * A hyphen a shopper types between two Arabic letters, and the same name written with spaces.
 *
 * Arabic names are stored with spaces ("بي ام دبليو", the way the Egyptian pages print BMW), and
 * a shopper typing the same name on a keyboard that has no Arabic hyphen habit writes it with
 * one: "بي-ام-دبليو". The folding below does not touch the hyphen - it must not, because
 * "X-Trail" and "CR-V" are Latin names whose hyphen carries meaning - so the hyphenated form
 * arrives at the search as one token that is a substring of nothing and, on a database whose
 * ctype gives pg_trgm no Arabic trigrams, matches nothing at all.
 *
 * The fix reads the hyphenated spelling as the name itself, and only for a name the synonym
 * dictionary already lists as a multi-word phrase: "بي-ام-دبليو" becomes "بي ام دبليو" before the
 * dictionary walk, so the two spellings produce the same terms and the same concepts. Nothing is
 * added beside the name, so no row can be reached by the hyphenated query that the spaced one
 * does not reach. A name the dictionary does not know, an Arabic name that really carries a
 * hyphen ("أكس-تريل") and every Latin token keep the spelling they arrived with.
 */
const ARABIC_LETTER = '\u0621-\u064A';
const ARABIC_HYPHEN_BETWEEN_LETTERS = new RegExp(
  `([${ARABIC_LETTER}])[\\s\u00A0]*[-\u2010-\u2015\u2212][\\s\u00A0]*(?=[${ARABIC_LETTER}])`,
  'g',
);

/** The same term with its Arabic hyphens read as spaces, or null when it has none. */
export function spaceFoldArabicHyphens(term: string): string | null {
  const spaced = term.replace(ARABIC_HYPHEN_BETWEEN_LETTERS, '$1 ');
  return spaced === term ? null : spaced.replace(/\s+/g, ' ').trim();
}

/**
 * Reads the hyphenated spelling of a name the dictionary knows as the name itself.
 *
 * Each word is considered on its own: when the word has hyphens between Arabic letters and
 * the spaced form is a dictionary phrase, the spaced form replaces the word. Every other word
 * is returned untouched, so a name the dictionary does not know - and every Latin token - keeps
 * the spelling it arrived with.
 */
function knownArabicHyphenNames(normalized: string): string {
  if (!normalized) return normalized;
  return normalized
    .split(' ')
    .map((word) => {
      const spaced = spaceFoldArabicHyphens(word);
      /* A compound name the dictionary lists as a phrase, and only one: a single word is never
         rewritten, so nothing the dictionary knows as one token changes shape here. */
      return spaced !== null && spaced.includes(' ') && PHRASES.has(spaced) ? spaced : word;
    })
    .join(' ');
}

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
/** The dictionary. Declared before the class uses it; filled from DICTIONARY below. */
const PHRASES = new Map<string, SynonymEntry>();

export class ArabicNormalizer {
  /**
   * Folds one string into the form both sides compare. Idempotent: normalizing
   * a normalized string changes nothing.
   */
  static normalize(input: string): string {
    return input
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
    /* A name the dictionary knows, typed with hyphens between its Arabic words, is read as
       the name itself: "بي-ام-دبليو" becomes "بي ام دبليو" before the walk, so the two forms
       produce the same terms and the same concepts rather than one more term than the other.
       Only a name already in the dictionary is rewritten - an unproven name, a stored Arabic
       name that really carries a hyphen ("أكس-تريل") and anything Latin are left exactly as
       typed, and nothing is added to the search beside them. */
    const folded = knownArabicHyphenNames(normalized);
    const terms: string[] = [];
    const concepts: SearchConcept[] = [];
    const pushTerm = (term: string): void => {
      const folded = ArabicNormalizer.normalize(term);
      if (!folded) return;
      if (!terms.includes(folded)) terms.push(folded);
    };

    const words = folded ? folded.split(' ') : [];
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

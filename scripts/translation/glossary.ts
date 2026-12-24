/**
 * The Arabic glossary: loading it, and the two things the pipeline does with it.
 *
 * `match` answers "which known terms appear in this sentence", which is what the report
 * counts and what a reviewer skims.
 *
 * `compose` is the fallback for a sentence the translation memory has never seen. It is
 * deliberately mechanical: phrase rules, then number-with-unit patterns, then a pass that
 * leaves every unknown Latin token exactly as it found it and reports it. It never invents
 * an Arabic word for a term it does not know, because an invented term is worse than a
 * visible gap: a reader can act on "DIG" they do not recognise, and cannot act on a wrong
 * Arabic word that looks authoritative.
 */
import { readFileSync } from 'node:fs';

export interface GlossaryTerm {
  en: string;
  ar: string;
  category: string;
  aliases?: string[];
}

export interface GlossaryPattern {
  regex: string;
  replace: string;
  note?: string;
}

export interface GlossaryFile {
  version: string;
  source_locale: string;
  target_locale: string;
  about?: string;
  rules?: Record<string, string>;
  patterns: GlossaryPattern[];
  terms: GlossaryTerm[];
  keep_english: string[];
  units: Record<string, string>;
}

export interface ComposeResult {
  text: string;
  hits: number;
  untranslated: string[];
}

export interface MatchResult {
  hits: number;
  terms: string[];
}

interface Phrase {
  source: string;
  target: string;
  /** A kept-Latin name is a hit, but it is not a translation of a word. */
  kept: boolean;
}

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Trim, collapse runs of whitespace, and normalise to NFC: the cache key is this form. */
export function normaliseSource(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export class Glossary {
  readonly version: string;
  readonly sourceLocale: string;
  readonly targetLocale: string;
  readonly termCount: number;
  readonly keptCount: number;
  readonly terms: GlossaryTerm[];
  private readonly phrases: Phrase[];
  private readonly lookup: Map<string, Phrase>;
  private readonly patterns: { re: RegExp; replace: string }[];
  private readonly tokenRe: RegExp;

  private constructor(data: GlossaryFile) {
    this.version = data.version;
    this.sourceLocale = data.source_locale;
    this.targetLocale = data.target_locale;
    this.terms = data.terms;
    this.termCount = data.terms.length;
    this.keptCount = data.keep_english.length;

    const phrases: Phrase[] = [];
    for (const term of data.terms) {
      phrases.push({ source: term.en, target: term.ar, kept: false });
      for (const alias of term.aliases ?? []) {
        phrases.push({ source: alias, target: term.ar, kept: false });
      }
    }
    for (const kept of data.keep_english) {
      phrases.push({ source: kept, target: kept, kept: true });
    }
    for (const [unit, arabic] of Object.entries(data.units)) {
      phrases.push({ source: unit, target: arabic, kept: false });
    }
    // Longest first, so "all-wheel drive" wins over "wheel" and "8-Speed" is never split.
    phrases.sort((a, b) => b.source.length - a.source.length);
    this.phrases = phrases;

    this.lookup = new Map();
    for (const phrase of phrases) {
      const key = phrase.source.toLowerCase();
      const existing = this.lookup.get(key);
      // A unit ("HP") is more useful translated than kept; a name is kept. First writer
      // wins otherwise, which is the order above: terms, then kept names, then units.
      if (!existing || (existing.kept && !phrase.kept)) this.lookup.set(key, phrase);
    }

    this.patterns = data.patterns.map((p) => ({
      re: new RegExp(p.regex, 'gi'),
      replace: p.replace,
    }));

    const alternation = [...new Set(phrases.map((p) => escapeRegExp(p.source)))]
      .sort((a, b) => b.length - a.length)
      .join('|');
    // Group 1: a known phrase. Group 2: a number. Group 3: a Latin token nobody knows.
    this.tokenRe = new RegExp(
      `(${alternation})|([0-9]+(?:[.,][0-9]+)?)|([A-Za-z][A-Za-z0-9.\\-]*)`,
      'gi',
    );
  }

  static fromFile(data: GlossaryFile): Glossary {
    return new Glossary(data);
  }

  static load(path = new URL('./glossary.json', import.meta.url)): Glossary {
    return new Glossary(JSON.parse(readFileSync(path, 'utf8')) as GlossaryFile);
  }

  /** Which known terms this sentence contains, longest first, de-duplicated. */
  match(text: string): MatchResult {
    const normalised = normaliseSource(text);
    const found: string[] = [];
    for (const phrase of this.phrases) {
      if (phrase.kept) continue;
      const re = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(phrase.source)}(?![A-Za-z0-9])`, 'i');
      if (re.test(normalised)) found.push(phrase.source);
    }
    return { hits: found.length, terms: [...new Set(found)] };
  }

  compose(text: string): ComposeResult {
    let working = normaliseSource(text);
    for (const pattern of this.patterns) {
      working = working.replace(pattern.re, pattern.replace);
    }

    const untranslated: string[] = [];
    let hits = 0;
    const composed = working.replace(
      this.tokenRe,
      (whole, phrase?: string, num?: string, latin?: string) => {
        if (phrase) {
          const hit = this.lookup.get(phrase.toLowerCase());
          if (!hit) return whole;
          if (!hit.kept) hits += 1;
          return hit.target;
        }
        if (num) return num;
        if (latin) {
          // Kept Latin on purpose: reported, never guessed.
          if (!untranslated.includes(latin)) untranslated.push(latin);
          return latin;
        }
        return whole;
      },
    );

    const cleaned = composed
      .replace(/[ \t]+/g, ' ')
      .replace(/ ?, ?/g, '، ')
      .replace(/ +([،.)])/g, '$1')
      .replace(/ +/g, ' ')
      .trim();

    return { text: cleaned, hits, untranslated };
  }
}

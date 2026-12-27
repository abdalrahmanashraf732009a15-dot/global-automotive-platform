/**
 * A free-text transmission value onto the eight values the catalogue stores.
 *
 * `transmissions.type` is free text today: an import stores whatever the record stated,
 * cut to the column width, so one gearbox arrives as `4 gears, manual transmission`,
 * another as `9-speed automatic`, another as `8WDCT`. This module is the one place that
 * maps such a value onto a closed set:
 *
 *   amt · automatic · cvt · dct · ecvt · manual · single_speed · unknown
 *
 * What it does not do: it does not write anything, it does not read a database, and it
 * does not decide that a value is correct. It returns the type, the gear count the value
 * states (or null), how sure the reading is, the written basis for that reading, what the
 * eight values cannot hold, and the original string, so a caller can store the decision
 * and a person can check it.
 *
 * The rules, in the order the module applies them:
 *
 * 1. **`ecvt` needs explicit evidence.** The value has to say `e-CVT`, `ECVT`,
 *    `electronic CVT`, or `electronically controlled continuously variable`. Nothing
 *    else produces it: not `hybrid`, not a motor count, not a combined power figure, not
 *    a value that merely implies a planetary set. A hybrid that states a plain CVT is
 *    `cvt`; a hybrid that states nothing recognisable is `unknown`, and the basis says
 *    the hybrid word was seen and carried no e-CVT claim.
 *
 * 2. **A more specific marker absorbs a generic one, and nothing else is resolved.**
 *    `automatic` is absorbed by `dct`, `cvt`, `ecvt`, `amt` and `single_speed`; `cvt` is
 *    absorbed by `ecvt`; `manual` is absorbed by `amt`. Any other pair of markers is a
 *    conflict, and a conflict is `unknown` with both markers named in the basis, never a
 *    silent pick.
 *
 * 3. **A manual-mode phrase is not a manual gearbox.** `with manual mode`, `manual
 *    shift`, `paddle shifters` and the like are removed before the type markers are
 *    read, so `6-speed automatic with manual mode` stays `automatic`, and the removed
 *    phrase is recorded in `detail`.
 *
 * 4. **A gear count belongs to the types that can hold one.** `manual`, `automatic`,
 *    `dct` and `amt` carry the count the value states. `single_speed` carries 1. `cvt`
 *    and `ecvt` carry none: a value that states a count beside a CVT keeps the count out
 *    of `gears` and names it in `detail`, because a CVT has no fixed ratio to count.
 *
 * 5. **The shorthand boundary is explicit.** A gear count written directly against a
 *    known marker's letters is read as that marker plus that count: `6AT`, `7DCT`,
 *    `8WDCT`, `6MT`, `8CVT`. A space or a hyphen between them changes nothing, so
 *    `DCT 7`, `7-DCT` and `7DCT` are one reading. The letters must be a marker this
 *    module already knows: `6XY` is not a type, and it stays `unknown` with the suffix
 *    named in `detail`. A bare count with no letters (`7`) is not a type either.
 *
 * 6. **A count on its own is not a type, but it is still a fact.** `4 gears` is `unknown`
 *    with the basis saying the value states only a count, and `gears` keeps the 4: a count
 *    is true even when the gearbox it belongs to is not stated, so dropping it would make
 *    a caller re-derive something the string already said. What the count cannot do is
 *    choose a type.
 *
 *    One stated speed is the exception, because it is a type: `1 speed`, `1-speed`,
 *    `one gear` and `one speed` are `single_speed` with 1 gear. That is not shorthand, it is
 *    the same statement `single speed` makes in digits, and a gearbox that states one
 *    ratio is a single-speed gearbox. Where the value also names a generic type
 *    (`1 speed, automatic`), the stated one speed is the more specific fact and decides.
 *
 * 7. **Arabic markers are read too**, because the site is bilingual and a value may
 *    arrive in Arabic: `أوتوماتيك`/`اتوماتيك` (after alef folding), `عادي`, `يدوي`,
 *    `مانيوال`, `دبل كلتش`, `مزدوج القابض`. They are matched as whole words, and they
 *    are `medium` confidence, because an Arabic value is a translation of a source that
 *    this module cannot see.
 *
 * 8. **Two known limits, stated so they are not discovered as surprises.** Neither is a
 *    guess and neither is silent: both are pinned by a test that records the current
 *    behaviour, and changing either is a deliberate change to this header first.
 *
 *    - *An Arabic count is not read.* The module knows the Arabic words for the types and
 *      not the Arabic word for "speeds", so `اوتوماتيك 6 سرعات` returns `automatic` with
 *      `gears: null`. The count is left unread rather than guessed from a number that
 *      happens to sit in the string.
 *    - *A bare `at` token reads as `automatic` at `medium`,* even where `at` is an ordinary
 *      English word. The module matches a token, not a sentence, so a value such as
 *      `available at the dealer` reads as automatic. That is the price of accepting the
 *      abbreviation, and it is why the reading is `medium` rather than `high`: a caller
 *      that needs certainty treats `medium` as "check the source".
 *
 * Confidence is about the reading, not about the car:
 *
 *   - `high`   an explicit word that names the type (`automatic`, `manual`, `dual-clutch`,
 *              `cvt`, `e-cvt`, `single-speed`, `automated manual`, `amt`);
 *   - `medium` an abbreviation or a maker's own name for a type (`AT`, `MT`, `DSG`,
 *              `PDK`, `S tronic`, `Xtronic`, the digit+letters shorthand, Arabic words);
 *   - `low`    one weak signal only (`semi-automatic`, which some makers use for an
 *              automated manual and some for a clutchless manual);
 *   - `none`   nothing was recognised, including an empty value.
 *
 * The module is pure: same input, same output, no I/O, no clock, no database.
 */

/** The eight values the catalogue stores. Nothing outside this list is ever returned. */
export const TRANSMISSION_TYPES = [
  'amt',
  'automatic',
  'cvt',
  'dct',
  'ecvt',
  'manual',
  'single_speed',
  'unknown',
] as const;

export type TransmissionType = (typeof TRANSMISSION_TYPES)[number];

/** How sure the reading is. See the header for what each level means. */
export type Confidence = 'high' | 'medium' | 'low' | 'none';

export interface TransmissionNormalization {
  /** One of {@link TRANSMISSION_TYPES}. */
  readonly type: TransmissionType;
  /** The count the value states, or null when it states none or its type cannot hold one. */
  readonly gears: number | null;
  readonly confidence: Confidence;
  /** Why this type was chosen, in words, so the decision can be reviewed. */
  readonly basis: string;
  /** What the eight values cannot hold: a dropped count, a removed phrase, a conflict. */
  readonly detail: string | null;
  /** The value exactly as it arrived. */
  readonly original: string;
}

type MarkerFamily = Exclude<TransmissionType, 'unknown'>;

interface Marker {
  readonly family: MarkerFamily;
  /** What to call the marker in the basis string. */
  readonly label: string;
  readonly confidence: Confidence;
  /** Tested against the folded text, with a space between every word. */
  readonly pattern: RegExp;
}

/**
 * Dash forms, underscores and the Arabic tatweel are folded to a space before anything
 * else, so `e-CVT`, `e–CVT` and `e CVT` are one string. The set is the one the search
 * uses, written as explicit code points so no pair forms a range.
 */
const FOLDED = /[\u002D\u2010\u2011\u2012\u2013\u2014\u2015\u2212\u005F\u0640]/g;

/** Arabic letters that a source may spell either way. */
const ARABIC_FOLDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/[\u0623\u0625\u0622]/g, '\u0627'], // أ إ آ -> ا
  [/\u0629/g, '\u0647'], // ة -> ه
  [/\u0649/g, '\u064A'], // ى -> ي
  [/[\u064B-\u0652]/g, ''], // tashkeel
];

/**
 * Phrases that describe a manual *mode* rather than a manual gearbox. They are removed
 * before the type markers are read, and recorded in `detail` when they were present.
 */
const MANUAL_MODE_PHRASES: readonly RegExp[] = [
  /\bwith (?:a )?manual (?:mode|shift|shifting|override|selection|control)\b/g,
  /\bmanual (?:mode|shift|shifting|override|selection|control)\b/g,
  /\bpaddle shift(?:ers?|ing)?\b/g,
  /\bwith (?:a )?manual gear selection\b/g,
];

/**
 * The markers. Order inside this list does not decide the result; the precedence rules in
 * `resolve` do. Each pattern is written for folded text.
 */
const MARKERS: readonly Marker[] = [
  // e-CVT first: it is the one marker that may never be inferred.
  {
    family: 'ecvt',
    label: 'e-CVT',
    confidence: 'high',
    pattern:
      /\b(?:e\s?cvt|ecvt)\b|\belectronic(?:ally)? (?:controlled )?(?:continuously variable|variable|stepless)|\belectronic cvt\b/,
  },
  {
    family: 'single_speed',
    label: 'single-speed',
    confidence: 'high',
    pattern:
      /\bsingle\s?speed\b|\b1\s?speed\b|\bone\s?speed\b|\bdirect drive\b|\bfixed ratio\b|\breduction gear\b/,
  },
  {
    family: 'dct',
    label: 'dual-clutch',
    confidence: 'high',
    pattern: /\bdual clutch\b|\bdualclutch\b|\btwin clutch\b|\bdouble clutch\b/,
  },
  {
    family: 'dct',
    label: 'DCT',
    confidence: 'medium',
    pattern: /\bdct\b|\bwdct\b|\bdsg\b|\bpdk\b|\bs tronic\b|\bstrontic\b|\bpowershift\b/,
  },
  {
    family: 'amt',
    label: 'automated manual',
    confidence: 'high',
    pattern: /\bautomated manual\b|\bautomated manual transmission\b/,
  },
  {
    family: 'amt',
    label: 'AMT',
    confidence: 'medium',
    pattern: /\bamt\b/,
  },
  {
    family: 'amt',
    label: 'semi-automatic',
    confidence: 'low',
    pattern: /\bsemi automatic\b/,
  },
  {
    family: 'cvt',
    label: 'continuously variable',
    confidence: 'high',
    pattern: /\bcontinuously variable\b|\bstepless transmission\b/,
  },
  {
    family: 'cvt',
    label: 'CVT',
    confidence: 'medium',
    pattern: /\bcvt\b/,
  },
  {
    family: 'cvt',
    label: 'Xtronic',
    confidence: 'medium',
    pattern: /\bxtronic\b/,
  },
  {
    family: 'manual',
    label: 'manual',
    confidence: 'high',
    pattern: /\bmanual\b|\bstick shift\b/,
  },
  {
    family: 'manual',
    label: 'MT',
    confidence: 'medium',
    pattern: /\bmt\b/,
  },
  {
    family: 'automatic',
    label: 'automatic',
    confidence: 'high',
    pattern: /\bautomatic\b/,
  },
  {
    family: 'automatic',
    label: 'tiptronic',
    confidence: 'medium',
    pattern: /\btiptronic\b|\bsteptronic\b|\b9g tronic\b/,
  },
  {
    family: 'automatic',
    label: 'AT',
    confidence: 'medium',
    pattern: /\bat\b/,
  },
];

/** Arabic markers, matched against the folded text. */
const ARABIC_MARKERS: ReadonlyArray<{ family: MarkerFamily; label: string; pattern: RegExp }> = [
  {
    family: 'automatic',
    label: 'أوتوماتيك',
    pattern: /(?:^|[^\u0621-\u064A])اوتوماتيك(?:$|[^\u0621-\u064A])/,
  },
  {
    family: 'automatic',
    label: 'اتوماتيك',
    pattern: /(?:^|[^\u0621-\u064A])اتوماتيك(?:$|[^\u0621-\u064A])/,
  },
  { family: 'manual', label: 'عادي', pattern: /(?:^|[^\u0621-\u064A])عادي(?:$|[^\u0621-\u064A])/ },
  { family: 'manual', label: 'يدوي', pattern: /(?:^|[^\u0621-\u064A])يدوي(?:$|[^\u0621-\u064A])/ },
  {
    family: 'manual',
    label: 'مانيوال',
    pattern: /(?:^|[^\u0621-\u064A])مانيوال(?:$|[^\u0621-\u064A])/,
  },
  { family: 'dct', label: 'دبل كلتش', pattern: /دبل كلتش|مزدوج القابض/ },
];

/**
 * The suffixes a digit may be written against. The readers below match these letters
 * directly, so this list is what the unknown-suffix note consults: a suffix that is not
 * here is named in `detail` instead of being read as a type.
 */
const SHORTHAND_SUFFIXES: Readonly<Record<string, MarkerFamily>> = {
  at: 'automatic',
  mt: 'manual',
  dct: 'dct',
  wdct: 'dct',
  dsg: 'dct',
  amt: 'amt',
  cvt: 'cvt',
};

/** The highest count a car gearbox states; a larger number is not read as gears. */
const MAX_GEARS = 12;

function fold(raw: string): string {
  let text = raw.normalize('NFC').replace(FOLDED, ' ');
  for (const [pattern, replacement] of ARABIC_FOLDS) text = text.replace(pattern, replacement);
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

interface GearReading {
  readonly gears: number | null;
  readonly note: string | null;
  /** The text with the count removed, so the count's digits cannot be read as a marker. */
  readonly rest: string;
}

/**
 * The count a value states, and where it stood. Four shapes are read: `N-speed`,
 * `N gears`, `N` written against a known suffix (`6AT`, `7DCT`), and `N` before a known
 * suffix with a space or a hyphen (`DCT 7`). A number with an unknown suffix is left in
 * the text so the caller can name it.
 */
function readGears(text: string): GearReading {
  const attempts: ReadonlyArray<RegExp> = [
    /\b(\d{1,2})\s?(?:speed|spd)\b/,
    /\b(\d{1,2})\s?gears?\b/,
    /\b(\d{1,2})\s?(?:at|mt|dct|wdct|dsg|amt|cvt)\b/,
    /\b(?:at|mt|dct|wdct|dsg|amt|cvt)\s?(\d{1,2})\b/,
  ];
  for (const pattern of attempts) {
    const hit = pattern.exec(text);
    if (!hit) continue;
    const count = Number(hit[1]);
    /* Only the digits leave the text. The marker letters stay: in `7DCT` the digits say
       how many gears and `DCT` says which gearbox, so removing the whole match would
       delete the type and turn a known shorthand into `unknown`. */
    const digits = /\d{1,2}/.exec(hit[0]);
    const at = hit.index + (digits?.index ?? 0);
    const width = digits?.[0].length ?? hit[0].length;
    const rest = `${text.slice(0, at)} ${text.slice(at + width)}`.replace(/\s+/g, ' ').trim();
    if (!Number.isInteger(count) || count < 1 || count > MAX_GEARS) {
      return {
        gears: null,
        note: `stated gear count "${hit[0]}" is outside 1-${MAX_GEARS} and was not read as gears`,
        rest,
      };
    }
    return { gears: count, note: null, rest };
  }
  return { gears: null, note: null, rest: text };
}

interface Markers {
  readonly families: ReadonlySet<MarkerFamily>;
  readonly labels: ReadonlyMap<MarkerFamily, string>;
  readonly confidence: ReadonlyMap<MarkerFamily, Confidence>;
}

function readMarkers(text: string, also: readonly MarkerFamily[] = []): Markers {
  const families = new Set<MarkerFamily>();
  const labels = new Map<MarkerFamily, string>();
  const confidence = new Map<MarkerFamily, Confidence>();
  const note = (family: MarkerFamily, label: string, level: Confidence): void => {
    families.add(family);
    const seen = labels.get(family);
    labels.set(family, seen === undefined ? label : `${seen}, ${label}`);
    const previous = confidence.get(family);
    const order: Confidence[] = ['none', 'low', 'medium', 'high'];
    if (previous === undefined || order.indexOf(level) > order.indexOf(previous)) {
      confidence.set(family, level);
    }
  };

  for (const marker of MARKERS) {
    if (marker.pattern.test(text)) note(marker.family, marker.label, marker.confidence);
  }
  for (const marker of ARABIC_MARKERS) {
    if (marker.pattern.test(text)) note(marker.family, marker.label, 'medium');
  }
  for (const family of also) note(family, '1 speed', 'high');
  return { families, labels, confidence };
}

/** How a family may absorb another, and the sentence the basis carries when it does. */
const ABSORPTION: ReadonlyArray<{
  readonly winner: MarkerFamily;
  readonly loser: MarkerFamily;
  readonly why: string;
}> = [
  { winner: 'ecvt', loser: 'cvt', why: 'e-CVT names the CVT it is built on' },
  {
    winner: 'ecvt',
    loser: 'automatic',
    why: 'the generic word "automatic" cannot narrow an e-CVT',
  },
  {
    winner: 'dct',
    loser: 'automatic',
    why: 'a dual-clutch is an automatic by function, and the value names the kind',
  },
  { winner: 'cvt', loser: 'automatic', why: 'the generic word "automatic" cannot narrow a CVT' },
  {
    winner: 'amt',
    loser: 'automatic',
    why: 'the generic word "automatic" cannot narrow an automated manual',
  },
  { winner: 'amt', loser: 'manual', why: 'an automated manual is a manual that shifts itself' },
  {
    winner: 'single_speed',
    loser: 'automatic',
    why: 'a single speed is stated, not implied by "automatic"',
  },
];

interface Resolved {
  readonly type: TransmissionType;
  readonly basis: string;
  readonly confidence: Confidence;
  readonly notes: readonly string[];
}

function resolve(markers: Markers, hybrids: boolean): Resolved {
  const remaining = new Set<MarkerFamily>(markers.families);
  const notes: string[] = [];
  const label = (family: MarkerFamily): string => markers.labels.get(family) ?? family;

  if (remaining.size === 0) {
    notes.push(
      hybrids
        ? 'the value says hybrid but states no e-CVT, CVT or other gearbox, and hybrid alone is never read as e-CVT'
        : 'the value states no transmission type this module knows',
    );
    return {
      type: 'unknown',
      basis: hybrids
        ? 'no type marker; "hybrid" was seen and carried no e-CVT claim, so it is not e-CVT'
        : 'no type marker recognised',
      confidence: 'none',
      notes,
    };
  }

  let absorbed = true;
  while (absorbed) {
    absorbed = false;
    for (const rule of ABSORPTION) {
      if (remaining.has(rule.winner) && remaining.has(rule.loser)) {
        remaining.delete(rule.loser);
        notes.push(`"${label(rule.loser)}" was absorbed: ${rule.why}`);
        absorbed = true;
      }
    }
  }

  if (remaining.size > 1) {
    const named = [...remaining].map(label).sort().join(' and ');
    return {
      type: 'unknown',
      basis: `conflicting markers: ${named}; the value states more than one gearbox and this module does not pick one`,
      confidence: 'none',
      notes,
    };
  }

  const [family] = [...remaining] as [MarkerFamily];
  const confidence = markers.confidence.get(family) ?? 'low';
  const others = [...markers.families]
    .filter((one) => one !== family)
    .map(label)
    .sort();
  const basis =
    others.length === 0
      ? `explicit marker: ${label(family)}`
      : `marker ${label(family)} decides; ${others.join(', ')} is the generic word beside it`;
  return { type: family, basis, confidence, notes };
}

/** What a type may carry in `gears`. */
function gearsFor(type: TransmissionType, stated: number | null, notes: string[]): number | null {
  if (type === 'single_speed') {
    if (stated !== null && stated !== 1) {
      notes.push(`a single-speed value states ${stated} gears; the vocabulary stores 1`);
    }
    return 1;
  }
  if (type === 'cvt' || type === 'ecvt') {
    if (stated !== null) {
      notes.push(
        `the value states ${stated} gears beside a ${type === 'ecvt' ? 'e-CVT' : 'CVT'}, which has no fixed ratios; the count is not stored in gears`,
      );
    }
    return null;
  }
  return stated;
}

/**
 * Reads one free-text transmission value.
 *
 * @param raw the value as the record states it; `null` and `undefined` are the same as an
 *   empty string, because a record that states nothing is a lawful record.
 */
export function normalizeTransmission(raw: string | null | undefined): TransmissionNormalization {
  const original = typeof raw === 'string' ? raw : '';
  const folded = fold(original);
  if (folded === '') {
    return {
      type: 'unknown',
      gears: null,
      confidence: 'none',
      basis: 'empty value: the record states no transmission',
      detail: null,
      original,
    };
  }

  const notes: string[] = [];

  let text = folded;
  for (const phrase of MANUAL_MODE_PHRASES) {
    const found = phrase.exec(text);
    if (found) {
      notes.push(`"${found[0]}" describes a manual mode, not a manual gearbox`);
      text = text.replace(phrase, ' ').replace(/\s+/g, ' ').trim();
    }
  }

  const gearReading = readGears(text);
  if (gearReading.note !== null) notes.push(gearReading.note);
  text = gearReading.rest;

  const hybrids = /\bhybrid\b/.test(folded);
  /* One stated speed is a type, and it has to be read before the digits are removed:
     `1 speed` and `one gear` are `single_speed`, while `7 speed` is only a count. */
  const oneSpeed = /\b(?:1|one)\s?(?:speed|gear|gears)\b/.test(folded);
  const markers = readMarkers(text, oneSpeed ? ['single_speed'] : []);
  const resolved = resolve(markers, hybrids);
  notes.push(...resolved.notes);

  let basis = resolved.basis;
  if (resolved.type === 'unknown' && gearReading.gears !== null && markers.families.size === 0) {
    basis = `only a gear count was stated (${gearReading.gears} gears); a count alone is not a type`;
    notes.push(
      `the value states ${gearReading.gears} gears but no type, and a count alone is not a type`,
    );
  }
  const suffix = /\b\d{1,2}([a-z]{2,4})\b/.exec(folded);
  if (resolved.type === 'unknown' && suffix !== null && !(suffix[1] in SHORTHAND_SUFFIXES)) {
    notes.push(`the suffix "${suffix[1]}" beside a number is not a marker this module knows`);
  }

  const gears = gearsFor(resolved.type, gearReading.gears, notes);
  return {
    type: resolved.type,
    gears,
    confidence: resolved.confidence,
    basis,
    detail: notes.length === 0 ? null : notes.join('; '),
    original,
  };
}

/** True when a value reads as one of the eight types without falling back to `unknown`. */
export function isRecognised(normalization: TransmissionNormalization): boolean {
  return normalization.type !== 'unknown';
}

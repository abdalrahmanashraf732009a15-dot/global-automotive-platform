/**
 * Approved labels for the catalogue's enum-ish values (import fix §4).
 *
 * The cards and the detail page printed the record's own strings: "suv", "petrol",
 * "Front wheel drive", "7 gears, automatic transmission DSG". Those are the
 * catalogue's values, not the site's words. This module is the single table that
 * turns a record value into a label, per locale, and says whether the label must be
 * isolated left-to-right (an acronym like SUV inside an Arabic paragraph).
 *
 * Rules:
 *  - a value in the table prints its approved label;
 *  - a value outside the table prints itself, with `ltr` set when it carries Latin
 *    letters, and is counted by `unlabelled()` so the review report can see it —
 *    nothing is invented for a value nobody has approved.
 *  - the words are not in this file and it imports no message catalogue. Each value maps
 *    to a message key — `ui.spec_body_*`, `ui.spec_fuel_*`, `ui.spec_drive_*` — and the
 *    caller resolves it with the `ui` translator it already holds. Keeping the catalogue
 *    out of here is deliberate: importing ar.json and en.json would pull both files into
 *    the client graph for a page that needs a dozen words.
 *  - SUV is the one value with no key: `ui.body_suv` says «دفع رباعي», which is a
 *    drivetrain, not a body style, and the ruling is to print SUV in Latin capitals,
 *    isolated. It is returned as fixed text, and that message key is left alone.
 *  - a value outside the table has no key and no fixed text: the caller prints the
 *    record's own value, and `unlabelled()` still reports it.
 *  - the gearbox free text is not translated. `transmission` can be a stated
 *    description ("7 gears, automatic transmission DSG"), so the page prints
 *    that text exactly, inside an LTR isolation: no translation, no shortening,
 *    no inference. The two closed values the facets actually carry — "manual"
 *    and "automatic" — are not descriptions, they are enum words, and they
 *    print their approved label like every other enum here; anything longer
 *    stays the record's own text.
 */

export type SpecKind =
  | 'body'
  | 'fuel'
  | 'drive'
  | 'transmission'
  | 'aspiration'
  | 'segment'
  | 'electrification'
  | 'bodySubtype';
export type Locale = 'ar' | 'en';

/**
 * A label is either a message key the caller resolves, or fixed text with no translation.
 * `ltr` says the value must be isolated inside Arabic; the module never isolates it itself.
 */
/* What a caller gets back is plain text or a key, never markup, and this module isolates
   nothing itself. Where the value ends up is the caller's business, and it differs by place:
     - the car page's `spec()` wraps an ltr label in the Unicode isolates
       LRI (U+2066) and PDI (U+2069);
     - some places draw the text inside an HTML <bdi> element (the car page's fact rows, the
       make/model/trim beside the heading, the similar-vehicle captions, the card's figures);
     - the card's body-style line is a plain <span> that carries the same LRI/PDI isolates,
       with no <bdi> at all.
   A label that reached the DOM as escaped text would print the tag itself. */
export type SpecLabel =
  { key: string; text?: never; ltr: boolean } | { key?: never; text: string; ltr: boolean };

/* The message key each record value prints, per kind. The words live in the message files. */
type Keyed = { key: string; ltr?: boolean };

const BODY: Record<string, Keyed> = {
  hatchback: { key: 'spec_body_hatchback' },
  sedan: { key: 'spec_body_sedan' },
  mpv: { key: 'spec_body_mpv' },
  wagon: { key: 'spec_body_wagon' },
  estate: { key: 'spec_body_estate' },
  coupe: { key: 'spec_body_coupe' },
  roadster: { key: 'spec_body_roadster' },
  liftback: { key: 'spec_body_liftback' },
  convertible: { key: 'spec_body_convertible' },
  van: { key: 'spec_body_van' },
  pickup: { key: 'spec_body_pickup' },
  truck: { key: 'spec_body_truck' },
  micro_kei: { key: 'spec_body_micro_kei' },
  other_documented: { key: 'spec_other_documented' },
  /* Live facet values outside the canonical 0064 set (batch 11): the
     catalogue tiles printed these raw («bus», «minivan») in Arabic. Every
     spelling the record carries maps to an approved label; the URL value
     itself never changes. */
  bus: { key: 'spec_body_bus' },
  minibus: { key: 'spec_body_minibus' },
  coach: { key: 'spec_body_bus' },
  minivan: { key: 'spec_body_minivan' },
  'mini van': { key: 'spec_body_minivan' },
  mini_van: { key: 'spec_body_minivan' },
  microvan: { key: 'spec_body_microvan' },
  crossover: { key: 'spec_body_subtype_crossover' },
  cuv: { key: 'spec_body_subtype_crossover' },
  saloon: { key: 'spec_body_sedan' },
  cabriolet: { key: 'spec_body_convertible' },
  'station wagon': { key: 'spec_body_wagon' },
  'station wagon (estate)': { key: 'spec_body_wagon' },
  'pickup truck': { key: 'spec_body_pickup' },
  'pick-up': { key: 'spec_body_pickup' },
  micro: { key: 'spec_body_micro_kei' },
  kei: { key: 'spec_body_micro_kei' },
  'micro/kei': { key: 'spec_body_micro_kei' },
  targa: { key: 'spec_body_targa' },
  fastback: { key: 'spec_body_fastback' },
  limousine: { key: 'spec_body_limousine' },
};

/* SUV has no key and no translation: the ruling is Latin capitals, isolated. */
const SUV: SpecLabel = { text: 'SUV', ltr: true };

const FUEL: Record<string, Keyed> = {
  petrol: { key: 'spec_fuel_petrol' },
  /* The facets carry both spellings of the same fuel ("gasoline" in the
     filter rail, "petrol" on the cards): one approved word for both. */
  gasoline: { key: 'spec_fuel_petrol' },
  diesel: { key: 'spec_fuel_diesel' },
  hybrid: { key: 'spec_fuel_hybrid' },
  plug_in_hybrid: { key: 'spec_fuel_plug_in_hybrid' },
  'plug-in hybrid': { key: 'spec_fuel_plug_in_hybrid' },
  'plug in hybrid': { key: 'spec_fuel_plug_in_hybrid' },
  electric: { key: 'spec_fuel_electric' },
  hydrogen_fuel_cell: { key: 'spec_fuel_hydrogen_fuel_cell' },
};

/* The two four-wheel entries keep different keys on purpose: their English differs
   ("all-wheel drive" against "four-wheel drive") even though the Arabic is one word. */
const DRIVE: Record<string, Keyed> = {
  'front wheel drive': { key: 'spec_drive_front' },
  fwd: { key: 'spec_drive_front' },
  'rear wheel drive': { key: 'spec_drive_rear' },
  rwd: { key: 'spec_drive_rear' },
  'all wheel drive': { key: 'spec_drive_all_wheel' },
  awd: { key: 'spec_drive_all_wheel' },
  'four wheel drive': { key: 'spec_drive_four_wheel' },
  '4wd': { key: 'spec_drive_four_wheel' },
};

/* Aspiration is stored as a snake_case enum (naturally_aspirated,
   turbocharged), so the raw value is never a label a visitor should read. */
const ASPIRATION: Record<string, Keyed> = {
  naturally_aspirated: { key: 'spec_aspiration_naturally_aspirated' },
  turbocharged: { key: 'spec_aspiration_turbocharged' },
  supercharged: { key: 'spec_aspiration_supercharged' },
};

/* The model's segment classification, stored as a bare English word. */
const SEGMENT: Record<string, Keyed> = {
  economy: { key: 'spec_segment_economy' },
  mid: { key: 'spec_segment_mid' },
  premium: { key: 'spec_segment_premium' },
  luxury: { key: 'spec_segment_luxury' },
  sports: { key: 'spec_segment_sports' },
  electric: { key: 'spec_segment_electric' },
  city: { key: 'spec_segment_city' },
  subcompact: { key: 'spec_segment_subcompact' },
  compact: { key: 'spec_segment_compact' },
  midsize: { key: 'spec_segment_midsize' },
  full_size: { key: 'spec_segment_full_size' },
  supercar: { key: 'spec_segment_supercar' },
  off_road: { key: 'spec_segment_off_road' },
  commercial: { key: 'spec_segment_commercial' },
  other_documented: { key: 'spec_other_documented' },
};

/* Closed electrification enum (0064): the raw snake_case value is not a
   label a visitor should read («mild_hybrid» in the Arabic compare). */
const ELECTRIFICATION: Record<string, Keyed> = {
  none: { key: 'spec_electrification_none' },
  mild_hybrid: { key: 'spec_electrification_mild_hybrid' },
  full_hybrid: { key: 'spec_electrification_full_hybrid' },
  plug_in_hybrid: { key: 'spec_electrification_plug_in_hybrid' },
  battery_electric: { key: 'spec_electrification_battery_electric' },
  fuel_cell: { key: 'spec_electrification_fuel_cell' },
  range_extender: { key: 'spec_electrification_range_extender' },
};

/* body_subtype is a sub-description of suv, never a body of its own. */
const BODY_SUBTYPE: Record<string, Keyed> = {
  crossover: { key: 'spec_body_subtype_crossover' },
};

const TRANSMISSION: Record<string, Keyed> = {
  manual: { key: 'spec_transmission_manual' },
  automatic: { key: 'spec_transmission_automatic' },
};

const normalise = (raw: string): string => raw.trim().toLowerCase().replace(/\s+/g, ' ');

/* Dataset sentinels for "no value recorded" are not values. Printing one
   verbatim showed visitors the raw word "unknown" (e.g. for the gearbox);
   returning null lets each caller state its own localised missing state
   («غير مسجّل» / "Not recorded") instead, without inventing a value. */
const MISSING_SENTINELS = new Set([
  'unknown',
  'not_recorded',
  'not recorded',
  'not_stated',
  'not stated',
  'not_specified',
  'not specified',
  'n/a',
  'null',
]);

export function specLabel(
  kind: SpecKind,
  raw: string | null | undefined,
  /* Kept in the signature so callers keep their shape. This module no longer picks a word by
     it: the caller resolves the key with the translator it already holds. */
  _locale: Locale,
): SpecLabel | null {
  if (raw == null || raw.trim() === '') return null;
  const key = normalise(raw);
  if (MISSING_SENTINELS.has(key)) return null;

  /* The closed gearbox values print their approved label; free text from the
     record is printed exactly as stored, and always isolated. trim() is used
     only to notice an empty value; the text itself is not trimmed, and the
     isolation does not depend on the value looking Latin — the caller draws it
     inside a bdi in every case. */
  if (kind === 'transmission') {
    const closed = TRANSMISSION[key];
    if (closed) return { key: closed.key, ltr: false };
    return raw.trim() === '' ? null : { text: raw, ltr: true };
  }

  if (
    kind === 'body' &&
    (key === 'suv' || key === 'sport utility vehicle' || key === 'suv (sport utility vehicle)')
  )
    return SUV;

  const table =
    kind === 'body'
      ? BODY
      : kind === 'fuel'
        ? FUEL
        : kind === 'aspiration'
          ? ASPIRATION
          : kind === 'segment'
            ? SEGMENT
            : kind === 'electrification'
              ? ELECTRIFICATION
              : kind === 'bodySubtype'
                ? BODY_SUBTYPE
                : DRIVE;
  const hit = table[key];
  if (hit) return { key: hit.key, ltr: hit.ltr === true };

  /* No approved label: the record's own value, trimmed, exactly as this module returned it
     before the words moved to the message files. A value nobody has approved still prints. */
  return { text: raw.trim(), ltr: /[A-Za-z]/.test(raw) };
}

/** The values a review report lists: record values with no approved label. */
export function unlabelled(kind: SpecKind, values: Iterable<string | null | undefined>): string[] {
  const known =
    kind === 'body'
      ? /* 'suv' is approved too, and it is not in BODY because it has no key: the SUV label
         is fixed text, so the report would otherwise call an approved value unlabelled. */
        new Set([
          ...Object.keys(BODY),
          'suv',
          'sport utility vehicle',
          'suv (sport utility vehicle)',
        ])
      : kind === 'fuel'
        ? new Set(Object.keys(FUEL))
        : kind === 'drive'
          ? new Set(Object.keys(DRIVE))
          : kind === 'aspiration'
            ? new Set(Object.keys(ASPIRATION))
            : kind === 'segment'
              ? new Set(Object.keys(SEGMENT))
              : kind === 'electrification'
                ? new Set(Object.keys(ELECTRIFICATION))
                : kind === 'bodySubtype'
                  ? new Set(Object.keys(BODY_SUBTYPE))
                  : kind === 'transmission'
                    ? new Set(Object.keys(TRANSMISSION))
                    : new Set<string>();
  /* Free-text gearboxes are the record's own words, not unlabelled enums:
     only a value that looks like a closed enum word and has no label is
     reported, never a stated description. */
  if (kind === 'transmission')
    return [
      ...new Set(
        [...values].filter(
          (v): v is string =>
            !!v &&
            /^[a-z][a-z_-]*$/.test(normalise(v)) &&
            !known.has(normalise(v)) &&
            !MISSING_SENTINELS.has(normalise(v)),
        ),
      ),
    ];
  return [
    ...new Set(
      [...values].filter(
        (v): v is string => !!v && !known.has(normalise(v)) && !MISSING_SENTINELS.has(normalise(v)),
      ),
    ),
  ];
}

/**
 * What a reader does with a label: resolve the key through its own translator, or print the
 * fixed text. Kept here so both readers do the same thing and a test can check the string a
 * visitor would actually see, including for a value nobody has approved.
 */
export function resolveSpecLabel(
  label: SpecLabel | null,
  translate: (key: string) => string,
): { text: string; ltr: boolean } | null {
  if (label == null) return null;
  if ('key' in label) {
    if (!label.key) return null;
    const text = translate(label.key);
    return text == null || text === '' ? null : { text, ltr: label.ltr };
  }
  return { text: label.text, ltr: label.ltr };
}

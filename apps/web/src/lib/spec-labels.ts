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
 *  - where a term is already written down in the repository, this table copies it
 *    rather than inventing a synonym: the body-style words come from
 *    apps/web/messages/ar.json `ui.body_*` (كوبيه، سيدان، هاتشباك، سيارة متعددة
 *    الأغراض، رودستر، ستيشن، عربة). The one deliberate exception is SUV: the
 *    catalogue's own `ui.body_suv` says «دفع رباعي», which is a drivetrain, not a
 *    body style, and the reviewer's instruction is to print SUV in Latin capitals.
 *  - fuel and drivetrain words have no written source in the repository at b54dcb6f.
 *    They are proposals and are listed as such in the change description; a term
 *    nobody has written down is a decision to make, not a label to assume.
 *  - the gearbox is not translated at all. `transmission` is free text in the record
 *    ("7 gears, automatic transmission DSG"), so the page prints that text exactly,
 *    inside an LTR isolation: no translation, no shortening, no inference. Turning it
 *    into a label means reading `transmission_type`, which is a separate task with
 *    real data.
 */

export type SpecKind = 'body' | 'fuel' | 'drive' | 'transmission';
export type Locale = 'ar' | 'en';

export interface SpecLabel {
  /* Plain text, not markup, and this module isolates nothing itself. Where the value
     ends up is the caller's business, and it differs by place:
       - the car page's `spec()` wraps an ltr label in the Unicode isolates
         LRI (U+2066) and PDI (U+2069);
       - some places draw the text inside an HTML <bdi> element (the car page's fact
         rows, the make/model/trim beside the heading, the similar-vehicle captions,
         the card's figures);
       - the card's body-style line is a plain <span> that carries the same LRI/PDI
         isolates, with no <bdi> at all.
     The string returned here is never a <bdi> tag and never carries the isolates: a
     label that reached the DOM as escaped text would print the tag itself. */
  text: string;
  /** True when the text is Latin/numeric and must be isolated inside Arabic text. */
  ltr: boolean;
}

const BODY: Record<string, { ar: string; en: string; ltr?: boolean }> = {
  suv: { ar: 'SUV', en: 'SUV', ltr: true },
  hatchback: { ar: 'هاتشباك', en: 'hatchback' },
  sedan: { ar: 'سيدان', en: 'sedan' },
  mpv: { ar: 'سيارة متعددة الأغراض', en: 'MPV', ltr: false },
  wagon: { ar: 'ستيشن', en: 'estate' },
  estate: { ar: 'عربة', en: 'estate' },
  coupe: { ar: 'كوبيه', en: 'coupé' },
  roadster: { ar: 'رودستر', en: 'roadster' },
};

const FUEL: Record<string, { ar: string; en: string }> = {
  petrol: { ar: 'بنزين', en: 'petrol' },
  diesel: { ar: 'ديزل', en: 'diesel' },
  hybrid: { ar: 'هايبرد', en: 'hybrid' },
  plug_in_hybrid: { ar: 'هايبرد قابل للشحن', en: 'plug-in hybrid' },
  electric: { ar: 'كهربائية', en: 'electric' },
};

const DRIVE: Record<string, { ar: string; en: string }> = {
  'front wheel drive': { ar: 'دفع أمامي', en: 'front-wheel drive' },
  fwd: { ar: 'دفع أمامي', en: 'front-wheel drive' },
  'rear wheel drive': { ar: 'دفع خلفي', en: 'rear-wheel drive' },
  rwd: { ar: 'دفع خلفي', en: 'rear-wheel drive' },
  'all wheel drive': { ar: 'دفع رباعي', en: 'all-wheel drive' },
  awd: { ar: 'دفع رباعي', en: 'all-wheel drive' },
  'four wheel drive': { ar: 'دفع رباعي', en: 'four-wheel drive' },
  '4wd': { ar: 'دفع رباعي', en: 'four-wheel drive' },
};

const normalise = (raw: string): string => raw.trim().toLowerCase().replace(/\s+/g, ' ');

export function specLabel(
  kind: SpecKind,
  raw: string | null | undefined,
  locale: Locale,
): SpecLabel | null {
  if (raw == null || raw.trim() === '') return null;
  const key = normalise(raw);

  /* Free text from the record: printed exactly as stored, and always isolated. trim()
     is used only to notice an empty value; the text itself is not trimmed, and the
     isolation does not depend on the value looking Latin — the caller draws it inside
     a bdi in every case. */
  if (kind === 'transmission') {
    return raw.trim() === '' ? null : { text: raw, ltr: true };
  }

  const table = kind === 'body' ? BODY : kind === 'fuel' ? FUEL : DRIVE;
  const hit = table[key];
  if (hit)
    return { text: locale === 'ar' ? hit.ar : hit.en, ltr: 'ltr' in hit && hit.ltr === true };

  return { text: raw.trim(), ltr: /[A-Za-z]/.test(raw) };
}

/** The values a review report lists: record values with no approved label. */
export function unlabelled(kind: SpecKind, values: Iterable<string | null | undefined>): string[] {
  const known =
    kind === 'body'
      ? new Set(Object.keys(BODY))
      : kind === 'fuel'
        ? new Set(Object.keys(FUEL))
        : kind === 'drive'
          ? new Set(Object.keys(DRIVE))
          : new Set<string>();
  if (kind === 'transmission') return [];
  return [...new Set([...values].filter((v): v is string => !!v && !known.has(normalise(v))))];
}

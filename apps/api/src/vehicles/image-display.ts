/**
 * Whether a picture may be shown is a separate question from what its licence
 * allows, and the catalogue answers them with separate values.
 *
 * `display_status` (migration 0009) says whether the catalogue shows the picture
 * today: 'not_displayed' is the default and shows nothing, 'displayed' shows it,
 * 'withheld' is a decision against showing it. The licence row still says what
 * the file is and what it may be used for; it no longer decides what the page
 * draws.
 *
 * Two rules sit on top of the display decision, both from the owner's orders:
 *   1. A picture that was generated inside this project carries the AI badge
 *      wherever it is shown (owner, 11 December 2026).
 *   2. A generated picture is only servable when the display decision names
 *      generation in so many words. The reason column is the place the decision
 *      is argued, so a display row that says 'displayed' for a generated picture
 *      without mentioning AI or generation is treated as a mistake and serves
 *      nothing rather than serving an unlabelled render.
 *
 * This module is pure: it reads a row and returns what the page may draw. The
 * SQL predicate below mirrors it for the queries that filter in the database.
 */

export const IMAGE_DISPLAY_STATUSES = ['not_displayed', 'displayed', 'withheld'] as const;

export type ImageDisplayStatus = (typeof IMAGE_DISPLAY_STATUSES)[number];

/**
 * Licence types that mean "made inside this project" rather than "a photograph of
 * the car". The licence rows the importer writes use 'project_generated'; the
 * owner's order of 11 December 2026 calls the same thing 'generated-image'. Both
 * spellings are recognised, so a row cannot slip past the badge rule by being
 * spelled the other way.
 */
export const GENERATED_LICENSE_TYPES = ['project_generated', 'generated_image'] as const;

/** The label a generated picture carries wherever it is shown. */
export const AI_IMAGE_BADGE = 'AI-generated';

/** The words that let a display decision cover a generated picture. */
const GENERATED_WORDS = /\b(?:ai|generated)\b/i;

/** One picture row as the database holds it, with its licence type beside it. */
export interface ImageDisplayRecord {
  id: string;
  storageKey: string | null;
  altText?: string | null;
  displayStatus: ImageDisplayStatus | string;
  displayStatusReason?: string | null;
  licenseType?: string | null;
}

/** What the page may draw: a url, its alt text, and the badge if one is owed. */
export interface ServableImage {
  id: string;
  url: string;
  altText: string | null;
  badge: string | null;
  displayStatus: 'displayed';
  displayStatusReason: string | null;
}

export function isGeneratedLicenseType(licenseType: string | null | undefined): boolean {
  if (typeof licenseType !== 'string') return false;
  const normalised = licenseType
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (GENERATED_LICENSE_TYPES as readonly string[]).includes(normalised);
}

export function reasonNamesGeneratedPicture(reason: string | null | undefined): boolean {
  return typeof reason === 'string' && GENERATED_WORDS.test(reason);
}

/**
 * The one decision every caller asks: may this picture be drawn, and with what
 * badge? A picture that is not displayed serves nothing, whatever its licence
 * says. A displayed picture serves its url; a displayed generated picture serves
 * only when its reason names generation, and then it carries the AI badge.
 */
export function resolveServableImage(record: ImageDisplayRecord): ServableImage | null {
  if (record.displayStatus !== 'displayed') return null;
  const url = typeof record.storageKey === 'string' ? record.storageKey.trim() : '';
  if (!url) return null;
  const reason =
    typeof record.displayStatusReason === 'string' ? record.displayStatusReason.trim() : '';
  const generated = isGeneratedLicenseType(record.licenseType);
  if (generated && !reasonNamesGeneratedPicture(reason)) return null;
  return {
    id: record.id,
    url,
    altText: record.altText ?? null,
    badge: generated ? AI_IMAGE_BADGE : null,
    displayStatus: 'displayed',
    displayStatusReason: reason || null,
  };
}

/**
 * The same rule as SQL, for queries that filter before they return rows: the
 * image alias carries the display columns, the licence alias the licence type.
 * `\m` is PostgreSQL's start-of-word, so 'ai' and 'generated' match as words and
 * a reason that merely contains them inside another word does not count.
 */
export function servableImageSql(imageAlias = 'i', licenseAlias = 'l'): string {
  const generated = GENERATED_LICENSE_TYPES.map((type) => `'${type}'`).join(', ');
  const normalisedLicense = `trim(both '_' from regexp_replace(lower(coalesce(${licenseAlias}.license_type, '')), '[^a-z0-9]+', '_', 'g'))`;
  return [
    `(${imageAlias}.display_status = 'displayed'`,
    ` AND (${licenseAlias}.license_type IS NULL`,
    ` OR ${normalisedLicense} NOT IN (${generated})`,
    ` OR coalesce(${imageAlias}.display_status_reason, '') ~* '\\m(ai|generated)'))`,
  ].join('');
}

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
export const GENERATED_LICENSE_TYPES = ['project_generated', 'generated-image'] as const;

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
  const normalised = licenseType.trim().toLowerCase();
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
 * The pictures the owner delivered as catalogue batches 1 and 2, by storage key.
 *
 * Membership comes from the two delivery records in this repository, through the
 * generated module beside this one, not from a pattern: `docs/licenses/owner-images-2026-12-22.json` carries an explicit
 * `storage_key` for each of its 199 pictures, and the 1,242 `cars-catalogue-*`
 * records in `docs/licenses/images.json` carry the file path in `files[0]`. The
 * files are on disk under `apps/web/public/cars`, and one file there —
 * `image-525a8fe4.jpg` — is in neither record and is therefore not listed.
 *
 * What is proven about the shape: a read-only key-coverage extract states
 * `path_key = /cars/<seq>.jpg` for all 1,242 of the delivered batch-2 files, and
 * the API read returns `media_assets.storage_key` for the row the foreign key
 * points at. What is proven only by sample: that the row a `vehicle_images` row
 * points at carries that path form (10 rows, one per marque). The predicate below
 * does not rely on the sample: it asks the joined row itself for
 * `display_status = 'displayed'`, so a row that is not proven to be in the list
 * simply serves nothing, which is the behaviour in force today.
 */
import { DELIVERED_PICTURE_KEYS } from './delivered-picture-keys.generated';

export { DELIVERED_PICTURE_KEYS };

/** One key as a SQL literal. A key is data, so a quote in it is doubled, never run. */
function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * The catalogue's picture predicate: may this picture be served at all?
 *
 * A real licensed photograph is served as it is served today. A picture generated
 * inside this project is served only when every one of these holds:
 *   - its storage key is in the delivered list above (batch membership),
 *   - the image row's display decision says 'displayed' and its reason names
 *     generation (migration 0009: not_displayed, displayed, withheld),
 *   - the asset row it points at says 'displayed' too (migration 0019: that column
 *     has two values, displayed and not_displayed; there is no 'withheld' there),
 *   - the caller's licence check has already approved the licence.
 * Both display axes are asked because they answer different questions: the image
 * row says whether this catalogue row shows the picture, the asset row says
 * whether the file itself was cleared for display, with a verifier and a time.
 * Anything short of that serves nothing. The owner's order of 29 December 2026 is
 * what allows a generated picture to appear at all; the conditions above are the
 * ones that order attaches to it, and the two questions it leaves open — what a
 * generated picture may do when the record's licensed photograph is withheld, and
 * how it moves the content level — are not decided here and are not implemented
 * here.
 */
export function servablePictureSql(
  imageAlias = 'i',
  licenseAlias = 'l',
  allowedKeys: readonly string[] = DELIVERED_PICTURE_KEYS,
  assetAlias = imageAlias,
): string {
  const generated = GENERATED_LICENSE_TYPES.map(sqlLiteral).join(', ');
  const notGenerated = `coalesce(${licenseAlias}.license_type, '') NOT IN (${generated})`;
  if (allowedKeys.length === 0) return notGenerated;
  const keys = allowedKeys.map(sqlLiteral).join(', ');
  return [
    `(${notGenerated}`,
    ` OR (${assetAlias}.storage_key IN (${keys})`,
    ` AND ${imageAlias}.display_status = 'displayed'`,
    ` AND ${assetAlias}.display_status = 'displayed'`,
    ` AND coalesce(${imageAlias}.display_status_reason, '') ~* '\\m(ai|generated)'))`,
  ].join('');
}

/**
 * Which picture a record's join picks when it has several: a real licensed
 * photograph first, a generated picture last, then the catalogue's own order.
 */
export function pictureOrderSql(imageAlias = 'i', licenseAlias = 'l'): string {
  const generated = GENERATED_LICENSE_TYPES.map(sqlLiteral).join(', ');
  return [
    `(coalesce(${licenseAlias}.license_type, '') IN (${generated})) ASC`,
    `${imageAlias}.is_primary DESC`,
    `${imageAlias}.sort_order`,
    `${imageAlias}.created_at`,
  ].join(', ');
}

/**
 * The same rule as SQL, for queries that filter before they return rows: the
 * image alias carries the display columns, the licence alias the licence type.
 * `\m` is PostgreSQL's start-of-word, so 'ai' and 'generated' match as words and
 * a reason that merely contains them inside another word does not count.
 */
export function servableImageSql(imageAlias = 'i', licenseAlias = 'l'): string {
  const generated = GENERATED_LICENSE_TYPES.map((type) => `'${type}'`).join(', ');
  return [
    `(${imageAlias}.display_status = 'displayed'`,
    ` AND (${licenseAlias}.license_type IS NULL`,
    ` OR ${licenseAlias}.license_type NOT IN (${generated})`,
    ` OR coalesce(${imageAlias}.display_status_reason, '') ~* '\\m(ai|generated)'))`,
  ].join('');
}

/**
 * Whether a picture may be shown (order 018, 2026-12-14; order 027, 2026-12-15).
 *
 * The site shows a picture only when its record says `displayed`, its licence is
 * one of the displayable families — CC0, CC-BY, Pexels License, Unsplash
 * License, or OWNER-GENERATED / PROJECT-GENERATED for a picture made for this
 * project, or PUBLIC-DOMAIN — and a person has recorded who verified it, when,
 * and a reason that names the licence. Every other case is not displayed,
 * including an id with no record at all: the gate fails closed, so a new picture
 * that nobody recorded cannot reach a page by being forgotten.
 *
 * Where the record comes from changed in order 027. The state now lives in the
 * database (`media_assets`, read by `image-display-db.ts`), not in the JSON
 * registry: the database is the source of truth for what a page may show, and
 * `apps/web/src/data/image-display.json` is the configuration the seed writes
 * from and `pnpm validate:image-registry` checks. A page loads the state once
 * per request and passes it down; this module holds the rule, not the data, so
 * the same rule is applied to the row that migration 0019's trigger guards.
 */

export const DISPLAYABLE_LICENCES = [
  'CC0',
  'CC-BY',
  'Pexels License',
  'Unsplash License',
  /* A picture made for this project by its owner or its own pipeline (owner
     instruction 2026-12-14). It still needs a verifier, a date and a reason that
     names the evidence — the prompt, the manifest or the statement — so the
     class cannot be claimed without one. */
  'OWNER-GENERATED',
  'PROJECT-GENERATED',
  /* A public-domain work, such as the Natural Earth map: its own type, not a
     CC0 dedication the source never made (order 022). */
  'PUBLIC-DOMAIN',
] as const;

export type DisplayableLicence = (typeof DISPLAYABLE_LICENCES)[number];

/** The picture groups the pages ask about, by the id their record carries. */
export const ASSET_CARS = 'cars-pass-images';
export const ASSET_VEHICLE_RENDERS = 'img-vehicle-ai-renders';
export const ASSET_HOME_HERO = 'img-home-hero-render-v7';
export const ASSET_STUDIO_STAGE = 'studio-stage-hero';
export const ASSET_STUDIO_WHEELS = 'studio-wheel-images';

/** One asset's record, as the database holds it. */
export type DisplayEntry = {
  display_status: string;
  licence: string | null;
  reason: string | null;
  verified_by: string | null;
  verified_at: string | null;
};

/** Every asset record the database returned, by id. */
export type DisplayState = Record<string, DisplayEntry>;

/** The state a page uses when it has none: nothing is displayed. */
export const NO_DISPLAY_STATE: DisplayState = {};

/**
 * The licence family a type belongs to, or null when it is not one of the
 * displayable families. The database writes `owner_generated` and the registry
 * writes `OWNER-GENERATED`; both are the same family.
 */
export function licenceFamily(type: string | null | undefined): DisplayableLicence | null {
  if (!type) return null;
  const t = type.trim().toLowerCase().replace(/_/g, '-');
  if (/^cc0([-. ]?\d+(\.\d+)?)?$/.test(t)) return 'CC0';
  if (/^cc-by([-. ]?\d+(\.\d+)?)?$/.test(t)) return 'CC-BY';
  if (['pexels license', 'pexels licence', 'pexels'].includes(t)) return 'Pexels License';
  if (['unsplash license', 'unsplash licence', 'unsplash'].includes(t)) return 'Unsplash License';
  if (['owner-generated', 'owner generated'].includes(t)) return 'OWNER-GENERATED';
  if (['project-generated', 'project generated'].includes(t)) return 'PROJECT-GENERATED';
  if (['public-domain', 'public domain', 'public-domain-us-government'].includes(t))
    return 'PUBLIC-DOMAIN';
  return null;
}

/** The record for an asset, or null when the database has none. */
export function displayEntry(
  state: DisplayState | null | undefined,
  assetId: string | null | undefined,
): DisplayEntry | null {
  if (!state || !assetId) return null;
  return state[assetId] ?? null;
}

/** True only when every condition holds. Anything else is a no. */
export function isDisplayed(
  state: DisplayState | null | undefined,
  assetId: string | null | undefined,
): boolean {
  const entry = displayEntry(state, assetId);
  if (!entry || entry.display_status !== 'displayed') return false;
  const family = licenceFamily(entry.licence);
  if (!family) return false;
  if (!entry.verified_by || !entry.verified_at) return false;
  if (!entry.reason || !entry.reason.toLowerCase().includes(family.toLowerCase())) return false;
  return true;
}

/** A picture, or nothing at all: the caller draws its own placeholder. */
export function ifDisplayed<T>(
  state: DisplayState | null | undefined,
  assetId: string | null | undefined,
  picture: T | null | undefined,
): T | null {
  return isDisplayed(state, assetId) ? (picture ?? null) : null;
}

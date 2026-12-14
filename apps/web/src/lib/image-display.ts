import registry from '../data/image-display.json' with { type: 'json' };

/**
 * Whether a picture may be shown (order 018, 2026-12-14).
 *
 * The site shows a picture only when its record says `displayed`, its licence is
 * one of four — CC0, CC-BY, Pexels License, Unsplash License — and a person has
 * recorded who verified it, when, and a reason that names the licence. Every
 * other case is `not_displayed`, including an id that is not in the registry at
 * all: the gate fails closed, so a new picture that nobody recorded cannot reach
 * a page by being forgotten.
 *
 * The registry is `apps/web/src/data/image-display.json`. The same rule is
 * enforced in the database by `trg_media_display_guard` (migration 0019) and
 * checked in the repository by `scripts/check-license-compliance.ts`, so the
 * page, the row and the record cannot drift apart without a check failing.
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

/** The picture groups the pages ask about, by the id their record carries. */
export const ASSET_CARS = 'cars-pass-images';
export const ASSET_VEHICLE_RENDERS = 'img-vehicle-ai-renders';
export const ASSET_HOME_HERO = 'img-home-hero-render-v7';
export const ASSET_STUDIO_STAGE = 'studio-stage-hero';
export const ASSET_STUDIO_WHEELS = 'studio-wheel-images';
export type DisplayableLicence = (typeof DISPLAYABLE_LICENCES)[number];

type Entry = {
  id: string;
  display_status: 'displayed' | 'not_displayed';
  licence: string | null;
  reason: string | null;
  verified_by: string | null;
  verified_at: string | null;
};

const ENTRIES = new Map<string, Entry>((registry.assets as Entry[]).map((a) => [a.id, a]));

/** The licence family a type belongs to, or null when it is not one of the four. */
export function licenceFamily(type: string | null | undefined): DisplayableLicence | null {
  if (!type) return null;
  const t = type.trim().toLowerCase();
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

/** The registry entry for an asset, or null when the asset was never recorded. */
export function displayEntry(assetId: string | null | undefined): Entry | null {
  if (!assetId) return null;
  return ENTRIES.get(assetId) ?? null;
}

/** True only when every condition holds. Anything else is a no. */
export function isDisplayed(assetId: string | null | undefined): boolean {
  const entry = displayEntry(assetId);
  if (!entry || entry.display_status !== 'displayed') return false;
  const family = licenceFamily(entry.licence);
  if (!family) return false;
  if (!entry.verified_by || !entry.verified_at) return false;
  if (!entry.reason || !entry.reason.toLowerCase().includes(family.toLowerCase())) return false;
  return true;
}

/** A picture, or nothing at all: the caller draws its own placeholder. */
export function ifDisplayed<T>(
  assetId: string | null | undefined,
  picture: T | null | undefined,
): T | null {
  return isDisplayed(assetId) ? (picture ?? null) : null;
}

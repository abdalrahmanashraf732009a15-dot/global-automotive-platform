import { STUDIO_CATEGORIES, STUDIO_DEFAULTS } from './studio-approved-catalog';
import { MAX_PARSED_SAVED_DESIGNS, MAX_SAVED_RAW_CHARS } from './studio-limits';

/** Categories that accept a visitor-picked colour on top of their options. */
export const CUSTOM_COLOUR_CATEGORIES = ['paint', 'interior'] as const;

/**
 * Categories no shipped model has separate geometry/material for
 * (spoiler, mirrors, roof, seats — see unavailableCategories in
 * studio-stage). Their option names are neutral and marked unavailable,
 * and a design arriving from a share link or the saved list is
 * normalised back to the defaults for them: a stored «carbon spoiler»
 * selection must not count, list or share as a modification the stage
 * cannot draw.
 */
export const UNAVAILABLE_CATEGORIES = ['spoiler', 'mirrors', 'roof', 'seats'] as const;

export interface StudioDesignState {
  selections: Record<string, string>;
  /** One custom colour per category — an interior colour must never repaint
   *  the body, so these are never collapsed into a single value. */
  customColors: Record<string, string>;
  /** Exterior paint finish id (gloss/metallic/pearl/satin/matte). */
  finish: string;
}

export const emptyDesign = (): StudioDesignState => ({
  selections: { ...STUDIO_DEFAULTS },
  customColors: {},
  finish: 'gloss',
});

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * A design arriving from a share link or from this device's saved list is
 * untrusted input: unknown categories, unknown option ids and malformed
 * colours are dropped instead of being counted as modifications the stage
 * cannot draw. The legacy share shape (a bare selections record, and saved
 * designs with a single `customColor` for the paint) still loads.
 */
export function sanitizeDesign(raw: unknown): StudioDesignState {
  const design = emptyDesign();
  if (!raw || typeof raw !== 'object') return design;
  const record = raw as Record<string, unknown>;
  const selections =
    record.selections && typeof record.selections === 'object'
      ? (record.selections as Record<string, unknown>)
      : record;
  for (const cat of STUDIO_CATEGORIES) {
    if ((UNAVAILABLE_CATEGORIES as readonly string[]).includes(cat.id)) continue;
    const id = selections[cat.id];
    if (typeof id === 'string' && cat.options.some((o) => o.id === id)) {
      design.selections[cat.id] = id;
    }
  }
  const custom =
    record.customColors && typeof record.customColors === 'object'
      ? (record.customColors as Record<string, unknown>)
      : {};
  for (const catId of CUSTOM_COLOUR_CATEGORIES) {
    const colour = custom[catId];
    if (typeof colour === 'string' && HEX.test(colour)) {
      design.customColors[catId] = colour.toLowerCase();
    }
  }
  if (
    !design.customColors.paint &&
    typeof record.customColor === 'string' &&
    HEX.test(record.customColor)
  ) {
    design.customColors.paint = record.customColor.toLowerCase();
  }
  if (
    typeof record.finish === 'string' &&
    ['gloss', 'metallic', 'pearl', 'satin', 'matte'].includes(record.finish)
  ) {
    design.finish = record.finish;
  }
  return design;
}

/** Share token: selections and custom colours together, so the design that
 *  opens is the design that was shared. */
export function encodeDesign(design: StudioDesignState): string {
  return btoa(encodeURIComponent(JSON.stringify(design)));
}

export function decodeDesign(token: string): StudioDesignState | null {
  try {
    const parsed = JSON.parse(decodeURIComponent(atob(token))) as unknown;
    /* A token that decodes to JSON but not to a design object (123,
       "x", [], null) is a broken link, not a design: returning the
       defaults here opened the studio silently as if the link had
       worked. Null lets the caller show the invalid-link notice.
       sanitizeDesign stays lenient for saved entries, whose shape is
       this device's own. */
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return sanitizeDesign(parsed);
  } catch {
    return null;
  }
}

export interface SavedDesign {
  model: string | null;
  savedAt: number;
  design: StudioDesignState;
}

/**
 * Parse this device's saved list; malformed entries are dropped, newest
 * first. Bounded by studio-limits: a raw value past the size ceiling is
 * unreadable (the save path refuses to overwrite it), and at most
 * MAX_PARSED_SAVED_DESIGNS newest entries are read back, so a pre-cap or
 * hand-edited list cannot make the summary render without limit.
 */
/** Remove one saved design from a freshly read list, matched by content
    (savedAt + model + design), not object identity: a stale tab deleting
    from its mount-time state used to overwrite everything another tab had
    saved since, and resurrect what it had deleted. Exactly one copy goes,
    so identical twins survive singly; a missing entry changes nothing. */
export function removeSavedDesign(list: readonly SavedDesign[], entry: SavedDesign): SavedDesign[] {
  const key = (e: SavedDesign) => `${e.savedAt}|${e.model ?? ''}|${JSON.stringify(e.design)}`;
  const at = list.findIndex((e) => key(e) === key(entry));
  return at < 0 ? [...list] : list.filter((_, i) => i !== at);
}

export function parseSavedDesigns(raw: string | null): SavedDesign[] {
  if (!raw || raw.length > MAX_SAVED_RAW_CHARS) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === 'object')
      .map((e) => ({
        model:
          e.model === 'suv' || e.model === 'coupe' || e.model === 'mazda-3-hatchback'
            ? e.model
            : null,
        savedAt: typeof e.savedAt === 'number' ? e.savedAt : 0,
        design: sanitizeDesign(e.design ?? e),
      }))
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, MAX_PARSED_SAVED_DESIGNS);
  } catch {
    return [];
  }
}

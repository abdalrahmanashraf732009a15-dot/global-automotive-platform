/**
 * Reasonable caps for the studio's snapshot and saved designs, plus the
 * pure focus-trap step for its modal dialogs.
 *
 * Before these caps a snapshot was rendered at pixel ratio 2 whatever the
 * stage size was — a 3840px-wide stage produced a 7680px PNG held twice in
 * memory as data URLs (viewer, then the download composite) — and the
 * approved studio prepended saved designs to localStorage without limit
 * until the browser quota threw. The caps below bound both without
 * changing what a normal save or download produces: a snapshot is scaled
 * down to the cap instead of refused where scaling can do it, and a save
 * that would pass the cap is refused outright (never silently evicting an
 * older design) so the caller can say so.
 */

/* ---- Snapshot (render export / download) ---- */

/** Longest edge of an exported snapshot, in pixels. */
export const MAX_SNAPSHOT_EDGE = 3840;
/** Total pixels of an exported snapshot (a 3840x2160 frame). */
export const MAX_SNAPSHOT_PIXELS = MAX_SNAPSHOT_EDGE * 2160;
/** The render pixel ratio never exceeds this, whatever is requested. */
export const MAX_SNAPSHOT_PIXEL_RATIO = 2;
/**
 * Longest accepted snapshot data URL, in characters (~12 MB of PNG once
 * base64 is decoded). A frame inside the dimension caps can still encode
 * past this on a noisy scene; that one is refused, not downloaded.
 */
export const MAX_SNAPSHOT_DATA_URL_CHARS = 16_000_000;

/**
 * Pixel ratio for a snapshot of a cssWidth x cssHeight stage: the
 * requested ratio, lowered only as far as the edge/pixel caps require.
 * A small stage keeps the requested ratio (no upscaling past it), and a
 * stage with no measurable size falls back to the requested ratio capped.
 */
export function snapshotPixelRatio(cssWidth: number, cssHeight: number, requested: number): number {
  const wanted = Math.min(
    Number.isFinite(requested) && requested > 0 ? requested : MAX_SNAPSHOT_PIXEL_RATIO,
    MAX_SNAPSHOT_PIXEL_RATIO,
  );
  if (
    !Number.isFinite(cssWidth) ||
    !Number.isFinite(cssHeight) ||
    cssWidth <= 0 ||
    cssHeight <= 0
  ) {
    return wanted;
  }
  return Math.min(
    wanted,
    MAX_SNAPSHOT_EDGE / Math.max(cssWidth, cssHeight),
    Math.sqrt(MAX_SNAPSHOT_PIXELS / (cssWidth * cssHeight)),
  );
}

export function isSnapshotSizeWithinCap(width: number, height: number): boolean {
  return (
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0 &&
    width <= MAX_SNAPSHOT_EDGE &&
    height <= MAX_SNAPSHOT_EDGE &&
    width * height <= MAX_SNAPSHOT_PIXELS
  );
}

export function isSnapshotDataUrlWithinCap(dataUrl: string): boolean {
  return dataUrl.length > 0 && dataUrl.length <= MAX_SNAPSHOT_DATA_URL_CHARS;
}

/* ---- Saved designs (this device only) ---- */

/** Designs the approved studio keeps; saving past this is refused. */
export const MAX_SAVED_DESIGNS = 24;
/** Serialized saved-designs list ceiling, in characters. */
export const MAX_SAVED_DESIGNS_CHARS = 128 * 1024;
/**
 * Parse-side bounds for a stored list written before the save cap (or by
 * hand): at most this many entries are read back, and a raw value longer
 * than this is treated as unreadable rather than parsed and rendered.
 * Both sit far above anything the capped save can write, so a list the
 * studio itself saved always reads back whole.
 */
export const MAX_PARSED_SAVED_DESIGNS = 500;
export const MAX_SAVED_RAW_CHARS = 1_000_000;

export type SavePlan<T> =
  { ok: true; list: T[]; serialized: string } | { ok: false; reason: 'count' | 'size' };

/**
 * Plan prepending one design to the saved list. Refuses — without
 * evicting anything — when the list is already at the count cap (a
 * pre-cap list longer than the cap must be trimmed by deleting, which
 * stays possible) or when the serialized list would pass the size cap.
 */
export function planSavedDesigns<T>(existing: readonly T[], entry: T): SavePlan<T> {
  if (existing.length >= MAX_SAVED_DESIGNS) return { ok: false, reason: 'count' };
  const list = [entry, ...existing];
  const serialized = JSON.stringify(list);
  if (serialized.length > MAX_SAVED_DESIGNS_CHARS) return { ok: false, reason: 'size' };
  return { ok: true, list, serialized };
}

/* ---- Modal dialog focus trap ---- */

/** Elements a studio dialog can hold focus on. */
export const DIALOG_FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Index Tab should move focus to inside a dialog with `count` focusable
 * elements, wrapping at both ends. `current` is the focused element's
 * index, or -1 when focus is outside the dialog (or on an element that
 * was just removed, e.g. a deleted saved design): Tab then enters at the
 * first element, Shift+Tab at the last. Null when there is nothing to
 * focus and the dialog container itself should hold focus.
 */
export function nextTrapIndex(current: number, count: number, shiftKey: boolean): number | null {
  if (count <= 0) return null;
  if (current < 0 || current >= count) return shiftKey ? count - 1 : 0;
  return shiftKey ? (current - 1 + count) % count : (current + 1) % count;
}

/**
 * Roving-tabindex step for the studio dock (one Tab stop for the whole
 * category row): arrows move visually, so in RTL ArrowLeft is «next»
 * (the row runs right-to-left) and ArrowRight is «previous»; Home/End
 * jump to the ends. Wraps at both ends. Null for keys the dock does
 * not own, so Tab/Enter/Space keep their native behaviour.
 */
export function nextDockIndex(
  current: number,
  count: number,
  key: string,
  rtl: boolean,
): number | null {
  if (count <= 0) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
  const backward = rtl ? 'ArrowRight' : 'ArrowLeft';
  if (key !== forward && key !== backward) return null;
  const at = current < 0 || current >= count ? 0 : current;
  return key === forward ? (at + 1) % count : (at - 1 + count) % count;
}

/**
 * Where a car page's actions go, as pure functions so they can be tested
 * without a browser.
 *
 * The compare board holds its selection in the URL (`?ids=a,b`): the car
 * page's compare button arrives with that car already chosen, and the
 * board's share button copies an address that reproduces the selection
 * instead of the bare page. The studio holds two models, so a car page's
 * customize button opens the nearer of the two for that car's body instead
 * of the coupe for every car.
 */

/** How many cars the compare board holds at once. */
export const MAX_COMPARE_CARS = 4;

/**
 * The ids a compare address asks for: comma-separated, duplicates dropped,
 * capped at the board's size, and — when the catalogue's ids are known —
 * only ids the catalogue actually carries, so a stale link opens on the
 * cars that exist rather than on empty slots.
 */
export function parseCompareIds(
  value: string | string[] | undefined,
  knownIds?: Iterable<string>,
): string[] {
  const known = knownIds ? new Set(knownIds) : null;
  const seen = new Set<string>();
  const answer: string[] = [];
  for (const part of (Array.isArray(value) ? value.join(',') : (value ?? '')).split(',')) {
    const id = part.trim();
    if (!id || seen.has(id) || (known && !known.has(id))) continue;
    seen.add(id);
    answer.push(id);
    if (answer.length === MAX_COMPARE_CARS) break;
  }
  return answer;
}

/** Toggle one car in a compare selection: deduped, capped, order kept. */
export function toggleCompareSelection(ids: string[], id: string): string[] {
  const chosen = parseCompareIds(ids.join(','));
  if (chosen.includes(id)) return chosen.filter((chosenId) => chosenId !== id);
  if (chosen.length >= MAX_COMPARE_CARS) return chosen;
  return [...chosen, id];
}

/** The compare board's address for a selection; no selection, the bare page. */
export function compareHref(locale: string, ids: string[]): string {
  const chosen = parseCompareIds(ids.join(','));
  return `/${locale}/cars/compare${chosen.length ? `?ids=${chosen.map(encodeURIComponent).join(',')}` : ''}`;
}

/** One catalogue compare-tray entry: the configuration id the compare
 *  board accepts, plus the label the card actually showed when chosen. */
export interface CompareTrayEntry {
  id: string;
  label: string;
  /** Design 10's tray thumbnail: the catalogue photo the card showed when
   *  chosen, kept only as a same-site /cars/ path. Absent for garage
   *  selections, which carry no photo yet — the chip falls back to text. */
  photo?: string;
}

/**
 * The tray as stored in session storage, read back defensively: anything
 * that is not a list of {id,label} strings is dropped, duplicates fold,
 * and the board's cap holds. A stale id is harmless — the compare page
 * itself drops ids the catalogue no longer carries.
 */
export function parseCompareTray(raw: string | null): CompareTrayEntry[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const entries: CompareTrayEntry[] = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue;
    const { id, label, photo } = entry as { id?: unknown; label?: unknown; photo?: unknown };
    if (typeof id !== 'string' || !id.trim()) continue;
    if (typeof label !== 'string' || !label.trim()) continue;
    if (entries.some((e) => e.id === id)) continue;
    const safePhoto =
      typeof photo === 'string' &&
      photo.length <= 300 &&
      /^\/cars\/[A-Za-z0-9._/-]+$/.test(photo) &&
      !photo.includes('..')
        ? photo
        : undefined;
    entries.push({
      id,
      label: label.trim().slice(0, 120),
      ...(safePhoto ? { photo: safePhoto } : {}),
    });
    if (entries.length === MAX_COMPARE_CARS) break;
  }
  return entries;
}

/** Toggle one car in the tray: deduped, capped, order kept. */
export function toggleCompareTray(
  entries: CompareTrayEntry[],
  entry: CompareTrayEntry,
): CompareTrayEntry[] {
  const current = parseCompareTray(JSON.stringify(entries));
  if (current.some((e) => e.id === entry.id)) return current.filter((e) => e.id !== entry.id);
  if (current.length >= MAX_COMPARE_CARS) return current;
  return [...current, entry];
}

/** Bodies nearer the studio's SUV model than its coupe. Everything else —
 *  including a body the record does not state — opens the coupe, the
 *  studio's own default. */
const SUV_BODIES = new Set(['suv', 'crossover', 'pickup', 'truck', 'van', 'mpv', 'minivan']);

export function studioModelForBody(body: string | null | undefined): 'coupe' | 'suv' {
  return body && SUV_BODIES.has(body.trim().toLowerCase()) ? 'suv' : 'coupe';
}

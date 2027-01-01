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

/** Bodies nearer the studio's SUV model than its coupe. Everything else —
 *  including a body the record does not state — opens the coupe, the
 *  studio's own default. */
const SUV_BODIES = new Set(['suv', 'crossover', 'pickup', 'truck', 'van', 'mpv', 'minivan']);

export function studioModelForBody(body: string | null | undefined): 'coupe' | 'suv' {
  return body && SUV_BODIES.has(body.trim().toLowerCase()) ? 'suv' : 'coupe';
}

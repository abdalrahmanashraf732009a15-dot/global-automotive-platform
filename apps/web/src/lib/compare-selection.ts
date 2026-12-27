/**
 * The compare board's selection, carried in the URL (META-016 section 5, template
 * 09).
 *
 * The board used to open on the first three cars in the catalogue order and had no
 * other starting point, so its empty state - the one the design draws - could only
 * be reached by removing three cards by hand, and a link could not carry a
 * selection or an empty board to anyone else.
 *
 * `?ids=` is that link. It is deliberately small:
 *
 *   (no `ids` at all)  the page's own opening selection, unchanged
 *   `?ids=`            nothing selected: the empty state, addressable and shareable
 *   `?ids=a,b`         those cars, in that order
 *
 * An id the catalogue does not hold is dropped rather than drawn as a hole, and the
 * list is capped at the board's own maximum, so a hand-edited link cannot put the
 * page in a state its controls could not reach.
 */
export const COMPARE_IDS_PARAM = 'ids';

/** How many cars one comparison may hold, which is the board's own limit. */
export const COMPARE_MAX = 4;

/**
 * Read the selection out of the query string.
 *
 * `null` means the parameter was absent, which is not the same as an empty
 * selection: absent leaves the board on its opening cars, empty asks for none.
 */
export function parseCompareIds(
  raw: string | string[] | undefined,
  exists: (id: string) => boolean,
  max: number = COMPARE_MAX,
): string[] | null {
  if (raw === undefined) return null;
  const value = Array.isArray(raw) ? (raw[0] ?? '') : raw;
  const ids = value
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id.length > 0 && exists(id));
  return [...new Set(ids)].slice(0, max);
}

/** The query string that carries a selection back, for the share button. */
export function compareIdsQuery(ids: readonly string[]): string {
  return `${COMPARE_IDS_PARAM}=${ids.join(',')}`;
}

/**
 * The option list a filter rail draws, and the order it draws it in.
 *
 * The transmission rail on /cars showed the first four values the list happened to
 * hold (`[...new Set(...)].slice(0, 4)`), so most of the gearbox values a visitor
 * could want had no checkbox at all — 4 of the 27 the page draws today. The list is
 * now every value the rows hold, and the order is fixed here rather than left to
 * the order the API happened to return rows in.
 *
 * The count is worth stating carefully, because two different numbers are both
 * right. The catalogue snapshot's 111 eligible rows carry 39 distinct raw gearbox
 * strings; the import cuts each to 30 characters at a word boundary, so the API
 * serves 27 distinct values. The rail draws the 27 it is given, and this module
 * neither re-merges nor splits them.
 *
 * The order is: how many records carry the value, most first, and then the value
 * itself, compared by code unit. Most-used first is the useful order for a rail
 * with 27 entries (the common gearboxes are reachable without scrolling), and the
 * code-unit tie-break keeps the list identical between two renders, two servers
 * and two locales — a list that reorders itself under the pointer is worse than a
 * long one.
 *
 * A chosen value is never dropped: `selected` is appended when the derived list
 * does not carry it. The selection lives in the page's own state (`gear` in
 * CarsBrowser), not in the URL, so this covers the case where a choice made against
 * one list survives a change in the rows — a narrowed filter, or a refetch — rather
 * than a shared link.
 *
 * Pure and catalogue-free: the component passes the rows it already has.
 */

/** The one field this module reads. A row with no transmission is not an option. */
export interface TransmissionRow {
  transmission?: string | null;
}

/** Compare two values the same way on every machine: by code unit, not by locale. */
const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function transmissionOptions(
  items: readonly TransmissionRow[],
  selected: readonly string[] = [],
): string[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const value = item.transmission;
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  const ordered = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || byCodeUnit(a[0], b[0]))
    .map(([value]) => value);

  /* A chosen value the list does not hold stays on the rail, at the end, in the
     same code-unit order, so the tick the visitor set is still visible and can be
     cleared. */
  const missing = [...new Set(selected)].filter((value) => !counts.has(value)).sort(byCodeUnit);
  return missing.length ? [...ordered, ...missing] : ordered;
}

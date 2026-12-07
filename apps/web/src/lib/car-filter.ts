/** The `?make=` filter, as a pure function so it can be tested without a browser.
 *
 *  `activeMake` arrives from the URL and the make links always write it lowercased; the comparison
 *  is case-insensitive on the vehicle side, which is what the list has always done. A null or empty
 *  value means "all makes", not "no makes". */
export function filterByMake<T extends { make: string }>(
  items: T[],
  activeMake: string | null,
): T[] {
  if (!activeMake) return items;
  return items.filter((item) => item.make.toLowerCase() === activeMake);
}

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

/** The market codes the catalogue documents. A row's `market` is one of these. */
const MARKET_CODES = ['EG', 'SA', 'AE', 'OM'] as const;
export type MarketCode = (typeof MARKET_CODES)[number];

/** The `?market=` value as the catalogue's own code.
 *
 *  The URL carries whatever a link or a visitor wrote (`eg`, ` eG `), while a row's market is
 *  always the uppercase code, so a literal comparison against the raw parameter found no cars
 *  and printed an empty catalogue. Trimming and upper-casing the value, and keeping it only
 *  when it is one of the documented codes, is what the filter compares.
 *
 *  A value that is not a documented code is not a filter at all: undefined means "all
 *  markets", never "no markets". */
export function normalizeMarket(raw: string | null | undefined): MarketCode | undefined {
  if (typeof raw !== 'string') return undefined;
  const code = raw.trim().toUpperCase();
  return (MARKET_CODES as readonly string[]).includes(code) ? (code as MarketCode) : undefined;
}

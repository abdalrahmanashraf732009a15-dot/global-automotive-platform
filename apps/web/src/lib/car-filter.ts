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

/** The `?market=` parameter as the filter the page applies, and whether it named a market the
 *  catalogue does not have.
 *
 *  The page has three states to answer: a documented code (`eg`) narrows the list and says
 *  nothing; a value that is not a code (`xx`) is not a filter at all, so every market is shown
 *  and the page says why; no value at all is no filter, and no notice. */
export type MarketFilter = {
  /** The code the list narrows to, or undefined for "all markets". */
  code: MarketCode | undefined;
  /** True only when a value was given and it is not a documented code. */
  invalid: boolean;
};

export function resolveMarketFilter(raw: string | null | undefined): MarketFilter {
  const code = normalizeMarket(raw);
  const given = typeof raw === 'string' && raw.trim() !== '';
  return { code, invalid: code === undefined && given };
}

/** The rows in one market, or every row when there is no code to narrow to. */
export function filterByMarket<T extends { market: string }>(
  items: T[],
  code: MarketCode | undefined,
): T[] {
  if (!code) return items;
  return items.filter((item) => normalizeMarket(item.market) === code);
}

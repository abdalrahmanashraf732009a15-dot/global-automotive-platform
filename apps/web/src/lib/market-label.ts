import type { MarketSummary } from './markets';

/** next-intl's translator, narrowed to the two things a label needs. */
type Translator = { (key: string): string; has(key: string): boolean };

/**
 * A market's name in the language of the page.
 *
 * The API returns the name the catalogue stores, which is English ("Saudi Arabia"), so an
 * Arabic page printed English inside an Arabic filter and inside the market heading. The
 * messages carry one name per market code; a market with no entry falls back to the stored name
 * rather than printing a key path.
 */
export function marketLabel(t: Translator, market: Pick<MarketSummary, 'code' | 'name'>): string {
  const key = `marketName_${market.code.toUpperCase()}`;
  return t.has(key) ? t(key) : market.name;
}

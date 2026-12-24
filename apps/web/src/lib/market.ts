/**
 * The one market this site publishes (order 060 WP55): Egypt.
 *
 * The catalogue used to carry several markets and let a visitor choose between
 * them. The order fixes the site to the Egyptian market, so the market is a
 * constant here instead of a filter: there is no selector, no `market` in a URL and
 * no second currency to convert into. The API enforces the same rule on its side, so
 * a link that still names another market answers with the same catalogue.
 *
 * The market's name is a message (`pages.markets`, the locale files), never a
 * literal here: every string a visitor reads lives in the message files.
 */
export const MARKET = 'EG' as const;

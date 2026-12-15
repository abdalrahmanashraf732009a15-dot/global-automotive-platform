/**
 * Currency helpers for the web app (M2 WP14).
 *
 * No rate lives here. A conversion is done by the API from the rate it stores,
 * and this file only formats what came back. A price is printed the way the
 * catalogue already prints one: Latin digits, grouped, then the currency code,
 * so a card does not change shape when the currency changes.
 */

export interface CurrencyInfo {
  code: string;
  nameEn: string;
  nameAr: string;
  symbol: string;
  /** Digits after the decimal point, as stored for this currency. */
  decimalPlaces: number;
}

/** The converted figure the API returns, and the quote it used. */
export interface ConversionResult {
  amount: number;
  originalAmount: number;
  from: string;
  to: string;
  rate: number;
  rateFetchedAt: string | null;
  rateSource: string | null;
}

/**
 * Rounds an amount to a currency's decimal places. Kept here as well as in the
 * API because the web app formats figures it did not convert, such as a stored
 * price, and both sides must round the same way.
 */
export function roundAmount(amount: number, decimalPlaces: number): number {
  if (!Number.isFinite(amount)) return 0;
  const factor = 10 ** decimalPlaces;
  return Math.round(amount * factor) / factor;
}

/**
 * Formats an amount for display: "1,050,000 EGP".
 *
 * Latin digits in both locales, matching the price lines already on the cards,
 * and the code rather than the symbol: EGP/SAR/AED have symbols that a reader
 * of the other language may not recognise, and the code is the same string in
 * both.
 */
export function formatPrice(amount: number, currencyCode: string, decimalPlaces = 0): string {
  const value = roundAmount(amount, decimalPlaces);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(value);
  return `${formatted} ${currencyCode}`;
}

/** The currency's own name, in the requested locale. Falls back to the code. */
export function currencyName(currency: CurrencyInfo | undefined, locale: string): string {
  if (!currency) return '';
  return locale.startsWith('ar') ? currency.nameAr : currency.nameEn;
}

/** Looks a currency up by code, case-insensitively. */
export function findCurrency(
  currencies: readonly CurrencyInfo[],
  code: string,
): CurrencyInfo | undefined {
  const wanted = code.trim().toUpperCase();
  return currencies.find((c) => c.code.toUpperCase() === wanted);
}

/**
 * Formats a converted amount next to the rate that produced it, e.g.
 * "100 EGP = 6.93 SAR (1 EGP = 0.069321 SAR)". Used where the figure is shown
 * rather than a stored price, so the reader can see the rate it came from.
 */
export function formatConversion(result: ConversionResult, decimalPlaces = 2): string {
  const converted = formatPrice(result.amount, result.to, decimalPlaces);
  const source = formatPrice(result.originalAmount, result.from, 0);
  if (result.rateSource === null) return `${source} = ${converted}`;
  return `${source} = ${converted} (rate ${result.rate}, ${result.rateSource})`;
}

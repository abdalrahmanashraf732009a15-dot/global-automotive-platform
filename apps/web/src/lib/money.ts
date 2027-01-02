/** Display a stored price with thousands separators; never invent a value. */
export function formatPriceAmount(value: unknown, locale: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value ?? '');
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    maximumFractionDigits: 2,
  }).format(amount);
}

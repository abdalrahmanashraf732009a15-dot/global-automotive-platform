/** A date the API sent, or null when it cannot be read: one malformed
    row must not render «Invalid Date»/NaN or take its page down. */
export function validDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatValidDate(value: unknown, locale: string): string | null {
  const date = validDate(value);
  return date ? date.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB') : null;
}

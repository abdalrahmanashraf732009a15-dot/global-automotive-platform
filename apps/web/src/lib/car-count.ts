import type { useTranslations } from 'next-intl';

type Translate = ReturnType<typeof useTranslations>;

/**
 * The number of cars, in the reader's language.
 *
 * Arabic counts the noun by the number, and 108 is "١٠٨ سيارة" while 8 is "٨ سيارات", so the
 * label is chosen here: ICU's Arabic plural buckets put 108 in "few" (108 % 100 = 8) and would
 * print "١٠٨ سيارات". English keeps the message plural.
 *
 * The digits are Latin in both languages: the rest of the interface prints 108, 17/34 and 2026,
 * and an Arabic-Indic counter next to a Latin spec count reads as two different systems. The
 * number is formatted here and handed to the message already formatted, because the Arabic
 * message wraps it in the bidi isolation characters the layout needs.
 */
export function carCountLabel(t: Translate, locale: string, count: number): string {
  const digits = new Intl.NumberFormat('en-US', { useGrouping: false }).format(count);
  if (count === 0) return t('countZero');
  if (count === 1) return t('countOne', { count: digits });
  if (locale !== 'ar') return t('count', { count: digits });
  if (count === 2) return t('countTwo');
  if (count >= 100) return t('countMany', { count: digits });
  const rest = count % 100;
  if (rest >= 3 && rest <= 10) return t('countFew', { count: digits });
  return t('countMany', { count: digits });
}

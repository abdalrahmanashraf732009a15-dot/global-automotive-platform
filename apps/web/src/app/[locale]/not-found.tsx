import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import PageShell from '@/components/PageShell';

/**
 * The site's 404. It renders inside the locale layout, so it keeps the header,
 * the footer and the text direction, and it uses the same page container as
 * every other route. It is reached from the [locale]/[...rest] catch-all for an
 * unknown URL and from notFound() for an unknown car id.
 */
export default async function NotFound() {
  const t = await getTranslations('notFound');
  const locale = await getLocale();
  return (
    <PageShell>
      <p>
        <code dir="ltr">404</code>
      </p>
      <h1>{t('title')}</h1>
      <p>{t('body')}</p>
      <p>
        <Link href={`/${locale}`}>{t('home')}</Link> ·{' '}
        <Link href={`/${locale}/cars`}>{t('catalog')}</Link>
      </p>
    </PageShell>
  );
}

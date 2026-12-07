import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import PageShell from '@/components/PageShell';

/**
 * The site's 404. It renders inside the locale layout, so it keeps the header,
 * the footer and the text direction, and it uses the same page container as
 * every other route. It is reached from the [locale]/[...rest] catch-all for an
 * unknown URL and from notFound() for an unknown car id.
 *
 * The heading is the status code itself, in Latin digits and its own direction,
 * because that is what the page is: e2e/public.spec.ts asserts the h1 reads
 * exactly "404", and a visitor (and a search engine) reads the code first. The
 * sentence underneath says the same thing in the reader's language.
 */
export default async function NotFound() {
  const t = await getTranslations('notFound');
  const locale = await getLocale();
  return (
    <PageShell>
      <h1 dir="ltr">404</h1>
      <p className="note">{t('title')}</p>
      <p>{t('body')}</p>
      <p>
        <Link href={`/${locale}`}>{t('home')}</Link> ·{' '}
        <Link href={`/${locale}/cars`}>{t('catalog')}</Link>
      </p>
    </PageShell>
  );
}

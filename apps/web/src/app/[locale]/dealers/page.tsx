import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { DealersBrowser } from '@/components/DealersBrowser';
import { DealerFlow } from '@/components/DealerFlow';
import { APPROVED_DEALERS } from '@/lib/dealers';
import { FEATURES } from '@/lib/features';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.dealers' });
  return { title: t('title'), description: t('lead'), robots: { index: false, follow: true } };
}

/**
 * Dealers (design page 9).
 *
 * No dealer records exist, so there is no filter row, no map link and no empty
 * map: one honest empty state, and the structure a real dealer page will need.
 * The owner's audit of 2026-12-09 asked for exactly this, and for the page to
 * stay out of the index until it has a record to show.
 */
/**
 * Dealers & Showrooms (design page 9).
 *
 * The reference's frame around the collected official locator rows: the filter
 * row, the rail, the three-up cards and the pager. The collection carries no
 * rating, no distance, no photograph and no stock count, so none of those is
 * drawn, and the count is the number of rows that pass the filters. Only
 * explicitly approved rows are passed in (see lib/dealers): the collected
 * rows are unpublished until a reviewer approves them, so turning
 * FEATURES.DEALERS on cannot publish an unapproved dealer count.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  /* Hidden, not deleted (order 060 WP57): with FEATURES.DEALERS off the address
     answers 404, the dealer records and both components stay in the build for the
     phase that turns it back on, and no link points here. */
  if (!FEATURES.DEALERS) notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.dealers');

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      <h1>{t('title')}</h1>
      <p className="lead">{t('lead')}</p>

      <DealersBrowser dealers={APPROVED_DEALERS} />

      <DealerFlow />
    </PageShell>
  );
}

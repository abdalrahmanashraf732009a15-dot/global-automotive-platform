import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { WorkshopsBrowser } from '@/components/WorkshopsBrowser';
import { FEATURES } from '@/lib/features';
import { BRANDS, SERVICE_CATEGORIES, WORKSHOPS, citiesOf } from '@/lib/workshops';
import { parseWorkshopFilters } from '@/lib/workshop-filters';

export const dynamic = 'force-dynamic';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.workshops' });
  return { title: t('title'), description: t('lead'), robots: { index: false, follow: true } };
}

/**
 * Workshops & Services (design page 6).
 *
 * The reference's frame is all here: the filter row, the rail with the service
 * taxonomy, the three-up card grid and the pagination. The records are not:
 * `WORKSHOPS` is empty until the official locators are collected, so the
 * results area carries one honest empty panel instead of cards with invented
 * names, ratings, distances or slot times, and the pagination stays away
 * because a page control over zero pages is a promise.
 *
 * The controls are real controls over that empty list, not decoration, so the
 * page cannot read as a directory that is built when it is not.
 *
 * The page is kept out of the index until it has a record to show.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const initial = parseWorkshopFilters(await searchParams, {
    services: SERVICE_CATEGORIES,
    cities: citiesOf(WORKSHOPS),
    brands: BRANDS,
  });
  if (!FEATURES.WORKSHOPS) notFound();
  setRequestLocale(locale);
  const t = await getTranslations('pages.workshops');

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      <h1>{t('title')}</h1>
      <p className="lead">{t('lead')}</p>

      <WorkshopsBrowser workshops={WORKSHOPS} initial={initial} />
    </PageShell>
  );
}

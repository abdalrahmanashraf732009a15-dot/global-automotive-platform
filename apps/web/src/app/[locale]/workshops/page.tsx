import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { WorkshopsBrowser } from '@/components/WorkshopsBrowser';
import { LockIcon, PageHero } from '@/components/ApprovedVisual';
import { FEATURES } from '@/lib/features';
import { BRANDS, SERVICE_CATEGORIES, WORKSHOPS, citiesOf } from '@/lib/workshops';
import { canonicalWorkshopPageQuery, parseWorkshopFilters } from '@/lib/workshop-filters';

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
  if (!FEATURES.WORKSHOPS) notFound();
  const raw = await searchParams;
  /* One canonical spelling for the page parameter, decided by the same
     helper the browser uses: `page=1`, `page=002`, `page=-3`, `page=2x`
     and a page past the ceiling redirect to the address the shown page
     actually lives at, with every other parameter — filters and unknown
     values included — carried over untouched. */
  const canonical = canonicalWorkshopPageQuery(raw);
  if (canonical !== null) {
    redirect(`/${locale}/workshops${canonical ? `?${canonical}` : ''}`);
  }
  const initial = parseWorkshopFilters(raw, {
    services: SERVICE_CATEGORIES,
    cities: citiesOf(WORKSHOPS),
    brands: BRANDS,
  });
  setRequestLocale(locale);
  const t = await getTranslations('pages.workshops');
  const v = await getTranslations('vision');

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      <PageHero title={t('title')} lead={t('lead')} />
      <div className="vv-tabs" role="tablist" aria-label={t('title')}>
        <span className="vv-tab is-on" role="tab" aria-selected="true">
          {v('visualWorkshopsTab')}
        </span>
        <button
          type="button"
          className="vv-tab"
          role="tab"
          aria-selected="false"
          disabled
          aria-disabled="true"
        >
          <LockIcon /> {v('visualDealersTab')} · {v('visualLockedBadge')}
        </button>
      </div>

      <WorkshopsBrowser workshops={WORKSHOPS} initial={initial} />
    </PageShell>
  );
}

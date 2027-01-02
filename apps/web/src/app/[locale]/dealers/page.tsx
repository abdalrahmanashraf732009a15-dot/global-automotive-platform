import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { DealersBrowser } from '@/components/DealersBrowser';
import { DealerFlow } from '@/components/DealerFlow';
import { APPROVED_DEALERS } from '@/lib/dealers';
import { FEATURES } from '@/lib/features';
import { LockedSurface, PageHero } from '@/components/ApprovedVisual';
import { DEMO_CITY_KEYS, DEMO_DEALER_COUNT, demoPreviewEnabled } from '@/lib/demo-preview';
import type { Dealer } from '@/lib/dealers-shared';

/* The demo-preview gate is read per request, so the page cannot be
   baked at build time with the gate in whatever state the build had. */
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
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.dealers');
  const v = await getTranslations('vision');
  /* Locked by decision, not a generic 404: the approved frame is drawn
     disabled with no dealer data at all until approved dealers publish. */
  const demo = demoPreviewEnabled();
  if (!FEATURES.DEALERS && !demo) {
    return (
      <PageShell>
        <nav className="crumbs" aria-label={t('crumb')}>
          <Link href={`/${locale}`}>{t('crumbHome')}</Link>
          <span aria-hidden="true">/</span>
          <span>{t('crumb')}</span>
        </nav>
        <LockedSurface
          locale={locale}
          title={t('title')}
          lead={t('lead')}
          body={v('visualDealersLockedBody')}
          badge={v('visualLockedBadge')}
          note={v('visualLockedNote')}
          tabs={[v('visualDealersTab'), v('visualWorkshopsTab')]}
          cards={[t('title'), t('search'), t('city')]}
          actions={
            <>
              <Link className="btn primary" href={`/${locale}/cars`}>
                {v('visualBrowseCars')}
              </Link>
              <Link className="btn ghost" href={`/${locale}/parts`}>
                {v('visualBrowseParts')}
              </Link>
            </>
          }
        />
      </PageShell>
    );
  }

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
          {v('visualDealersTab')}
          {demo ? ` · ${v('demoBadge')}` : ''}
        </span>
        <Link className="vv-tab" role="tab" aria-selected="false" href={`/${locale}/workshops`}>
          {v('visualWorkshopsTab')}
        </Link>
      </div>
      {demo ? (
        <p className="vv-demo-banner" role="note">
          <strong>{v('demoBannerTitle')}</strong> — {v('demoBannerBody')}{' '}
          <Link href={`/${locale}/parts/my-offers`}>{v('demoDashboardTitle')}</Link>
        </p>
      ) : null}

      <DealersBrowser
        dealers={
          demo
            ? Array.from({ length: DEMO_DEALER_COUNT }, (_, i): Dealer => ({
                id: `demo-dealer-${i + 1}`,
                name: v('demoDealerName', { n: i + 1 }),
                nameAr: null,
                brand: ['Toyota', 'Hyundai', 'Kia', 'Nissan', 'MG', 'Skoda'][i],
                group: null,
                kind: i % 3 === 2 ? 'both' : 'dealer',
                countryCode: 'EG',
                city: v(DEMO_CITY_KEYS[i % DEMO_CITY_KEYS.length] as never),
                district: null,
                street: null,
                phone: null,
                hours: null,
                services: [],
                brandsCarried: [],
                sourceUrl: '',
                sourceName: v('demoBadge'),
                verifiedAt: null,
                /* Sample rows only: constructed here, in demo mode only,
                   never from the collected dealer records. */
                approved: true,
              }))
            : APPROVED_DEALERS
        }
      />

      <DealerFlow />
    </PageShell>
  );
}

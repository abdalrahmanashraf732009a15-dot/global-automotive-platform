import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { PageHero } from '@/components/ApprovedVisual';
import { MyPartOffers } from '@/components/MyPartOffers';
import { DemoDealerDashboard } from '@/components/DemoPreview';
import { demoPreviewEnabled } from '@/lib/demo-preview';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'partsMarket' });
  return {
    title: t('myOffers'),
    description: t('myOffersLead'),
    robots: { index: false, follow: false },
  };
}

/** Approved design 03: the dealer's own dashboard, separate from creating an offer. */
export default async function MyOffersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'partsMarket' });
  if (demoPreviewEnabled()) {
    const v = await getTranslations({ locale, namespace: 'vision' });
    return (
      <PageShell>
        <PageHero title={v('demoDashboardTitle')} lead={v('demoDashboardLead')} />
        <DemoDealerDashboard locale={locale} />
      </PageShell>
    );
  }
  return (
    <PageShell>
      <PageHero title={t('myOffers')} lead={t('myOffersLead')} />
      <p>
        <Link className="btn primary" href={`/${locale}/parts/sell`}>
          {t('sellNewPart')}
        </Link>
      </p>
      <MyPartOffers />
    </PageShell>
  );
}

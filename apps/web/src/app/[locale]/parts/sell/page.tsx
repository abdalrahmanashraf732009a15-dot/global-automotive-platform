import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { MyPartOffers } from '@/components/MyPartOffers';
import { SellPartForm } from '@/components/SellPartForm';
import { StateBlock } from '@/components/StateBlock';
import { listPartTypes } from '@/lib/api';
import { surfaceOpen } from '@/lib/surface-flags';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'partsMarket' });
  return {
    title: t('sellTitle'),
    description: t('sellLead'),
    robots: { index: false, follow: true },
  };
}

/* Runtime surface state (part-photo upload lock) must not bake into HTML. */
export const dynamic = 'force-dynamic';

/** Sell a part: basic filters, exact identity fields, guided fields, directed
 *  photos, separate sale data. The offer is reviewed before publishing. */
export default async function SellPartPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'partsMarket' });
  const states = await getTranslations({ locale, namespace: 'states' });
  let types;
  try {
    types = await listPartTypes();
  } catch {
    return (
      <PageShell>
        <h1>{t('sellTitle')}</h1>
        <StateBlock
          kind="unavailable"
          title={states('unavailableTitle')}
          body={states('unavailableBody')}
          hint={states('unavailableHint')}
          actions={
            <Link className="btn primary" href={`/${locale}/parts/sell`}>
              {states('retry')}
            </Link>
          }
        />
      </PageShell>
    );
  }
  return (
    <PageShell>
      <h1>{t('sellTitle')}</h1>
      <p className="lead">{t('sellLead')}</p>
      <SellPartForm
        types={types}
        locale={locale}
        photoUploadEnabled={surfaceOpen('partPhotoUpload')}
      />
      <MyPartOffers />
    </PageShell>
  );
}

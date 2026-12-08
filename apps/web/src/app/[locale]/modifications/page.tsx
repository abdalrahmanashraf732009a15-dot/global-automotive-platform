import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import ModificationsStudio from '@/components/ModificationsStudio';
import PageShell from '@/components/PageShell';
import { MobileTabBar } from '@/components/werks/MobileTabBar';
import { creditFor } from '@/lib/car-photos';

/* The stage shows a licensed catalogue photograph, so its credit travels with it. */
const STAGE_PHOTO = '/images/cars/toyota-hilux-double-cab.jpg';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'mods' });
  return {
    title: t('title'),
    alternates: {
      canonical: `/${locale}/modifications`,
      languages: { ar: '/ar/modifications', en: '/en/modifications' },
    },
  };
}

export default async function Modifications({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('mods');
  return (
    <PageShell>
      <section className="v-band">
        <div className="v-band-inner">
          <h1>
            {t('title')} <span className="v-tag">{t('preview')}</span>
          </h1>
        </div>
      </section>
      <div className="mods-body">
        <ModificationsStudio
          locale={locale}
          credit={
            creditFor(STAGE_PHOTO)
              ? {
                  author: creditFor(STAGE_PHOTO)!.author,
                  license: creditFor(STAGE_PHOTO)!.license,
                  licenseUrl:
                    creditFor(STAGE_PHOTO)!.licenseUrl ?? creditFor(STAGE_PHOTO)!.sourceUrl,
                  sourceUrl: creditFor(STAGE_PHOTO)!.sourceUrl,
                }
              : undefined
          }
        />
      </div>
      <MobileTabBar locale={locale} active="modifications" />
    </PageShell>
  );
}

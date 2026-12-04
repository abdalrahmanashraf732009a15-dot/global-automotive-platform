import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { listVehicles } from '@/lib/api';
import CarsBrowser, { CarsListView } from '@/components/CarsBrowser';
import { completenessByModel } from '@/lib/completeness';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cars' });
  const home = (await import(`../../../../messages/${locale}.json`)).default as {
    home: { lead: string };
  };
  return {
    title: t('title'),
    description: home.home.lead,
    alternates: { canonical: `/${locale}/cars`, languages: { ar: '/ar/cars', en: '/en/cars' } },
  };
}

// Static page (like the car detail page): async server pages get their
// metadata streamed into <body>, which Lighthouse (and HTML-limited bots)
// never see. The ?make= filter runs client-side in CarsBrowser, which also
// makes it work on the static Netlify export where no server exists.
export default async function Cars({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('cars');
  const { items } = await listVehicles();
  const completeness = completenessByModel();
  const makes = [...new Set(items.map((v) => v.make))];
  return (
    <div className="wrap page">
      <h1>{t('title')}</h1>
      <Suspense
        fallback={
          <CarsListView
            locale={locale}
            items={items}
            makes={makes}
            activeMake={null}
            completeness={completeness}
          />
        }
      >
        <CarsBrowser locale={locale} items={items} makes={makes} completeness={completeness} />
      </Suspense>
    </div>
  );
}

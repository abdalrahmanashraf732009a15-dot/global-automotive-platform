import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { listMarkets, listVehicles } from '@/lib/markets';
import CarsBrowser from '@/components/CarsBrowser';
import { MarketFilter } from '@/components/MarketFilter';
import PageShell from '@/components/PageShell';
import { completenessByModel } from '@/lib/completeness';

type P = { params: Promise<{ locale: string; code: string }> };

/**
 * One statically generated page per market in scope, with that market's rows baked in at
 * build time. The catalogue's market filter is links between these pages, so the filter works
 * without JavaScript and costs the existing /cars page nothing.
 *
 * Rows come from the API with `market=<code>`, which filters in SQL: a page for one market
 * cannot show another market's car, and it never mixes their specifications.
 */
export const revalidate = 60;

export async function generateStaticParams() {
  const markets = await listMarkets();
  return markets
    .filter((m) => m.inScope)
    .flatMap((m) => [
      { locale: 'ar', code: m.code.toLowerCase() },
      { locale: 'en', code: m.code.toLowerCase() },
    ]);
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, code } = await params;
  const markets = await listMarkets();
  const market = markets.find((m) => m.code.toLowerCase() === code.toLowerCase());
  const t = await getTranslations({ locale, namespace: 'cars' });
  if (!market) return {};
  return {
    title: `${t('title')} - ${market.name}`,
    alternates: {
      canonical: `/${locale}/cars/market/${code}`,
      languages: { ar: `/ar/cars/market/${code}`, en: `/en/cars/market/${code}` },
    },
  };
}

export default async function MarketCars({ params }: P) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const markets = await listMarkets();
  const market = markets.find((m) => m.code.toLowerCase() === code.toLowerCase());
  if (!market) notFound();
  const t = await getTranslations('cars');
  const { items } = await listVehicles({ market: market.code });
  const completeness = completenessByModel();
  const makes = [...new Set(items.map((v) => v.make))];
  return (
    <PageShell>
      <h1>
        {t('title')} - {market.name}
      </h1>
      <MarketFilter locale={locale} markets={markets} activeCode={market.code} />
      {market.hasData ? null : <p>{t('marketNoData')}</p>}
      <CarsBrowser locale={locale} items={items} makes={makes} completeness={completeness} />
    </PageShell>
  );
}

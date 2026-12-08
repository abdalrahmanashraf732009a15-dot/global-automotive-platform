import type { Metadata } from 'next';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { listBrands, listVehicleFacets, listVehicles } from '@/lib/api';
import { listMarkets } from '@/lib/markets';
import { parseVehicleQuery } from '@/lib/vehicle-query';
import PageShell from '@/components/PageShell';
import { MarketFilter } from '@/components/MarketFilter';
import VehicleFilters from '@/components/VehicleFilters';
import VehicleResults from '@/components/VehicleResults';

type P = {
  params: Promise<{ locale: string; code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * One market's slice of the catalogue. The market is the route, not a filter: it is pinned in
 * the query before the API is called, so no query string can make this page show another
 * market's cars or mix their specifications. The other filters still work here and still run
 * in SQL, inside that market.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; code: string }>;
}): Promise<Metadata> {
  const { locale, code } = await params;
  const markets = await listMarkets();
  const market = markets.find((m) => m.code.toLowerCase() === code.toLowerCase());
  const t = await getTranslations({ locale, namespace: 'cars' });
  if (!market) return {};
  return {
    title: `${t('title')} - ${market.name}`,
    description: t('metaDescriptionMarket', { market: market.name }),
    alternates: {
      canonical: `/${locale}/cars/market/${code}`,
      languages: { ar: `/ar/cars/market/${code}`, en: `/en/cars/market/${code}` },
    },
  };
}

async function Results({
  locale,
  basePath,
  query,
}: {
  locale: string;
  basePath: string;
  query: ReturnType<typeof parseVehicleQuery>;
}) {
  const data = await listVehicles(query);
  return <VehicleResults locale={locale} basePath={basePath} query={query} data={data} />;
}

export default async function MarketCars({ params, searchParams }: P) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const markets = await listMarkets();
  const market = markets.find((m) => m.code.toLowerCase() === code.toLowerCase());
  if (!market) notFound();
  const t = await getTranslations('cars');
  // A market with no rows says so once. It used to print the notice and then the whole filter
  // form with "No cars match" underneath, which reads as a filter problem in a market that has
  // nothing to filter. The switcher stays, because it is the way out.
  if (!market.hasData) {
    return (
      <PageShell>
        <h1>
          {t('title')} - {market.name}
        </h1>
        <MarketFilter locale={locale} markets={markets} activeCode={market.code} />
        <p>{t('marketNoData')}</p>
      </PageShell>
    );
  }
  const query = parseVehicleQuery(await searchParams, { market: market.code });
  // Same split as the list: the heading and the filters are awaited, the rows stream.
  const [facets, brands] = await Promise.all([listVehicleFacets(query), listBrands()]);
  const basePath = `/${locale}/cars/market/${code}`;
  return (
    <PageShell>
      <h1>
        {t('title')} - {market.name}
      </h1>
      <MarketFilter locale={locale} markets={markets} activeCode={market.code} />
      <VehicleFilters basePath={basePath} query={query} brands={brands} facets={facets} />
      <Suspense fallback={<p role="status">{t('loading')}</p>}>
        <Results locale={locale} basePath={basePath} query={query} />
      </Suspense>
    </PageShell>
  );
}

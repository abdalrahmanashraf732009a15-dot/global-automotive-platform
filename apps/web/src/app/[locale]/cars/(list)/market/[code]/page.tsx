import type { Metadata } from 'next';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isRateLimited, listBrands, listVehicleFacets, listVehicles } from '@/lib/api';
import type { BrandSummary, VehicleFacets, VehicleList } from '@/lib/api';
import { listMarkets } from '@/lib/markets';
import { buildVehicleSearchParams, parseVehicleQuery } from '@/lib/vehicle-query';
import CatalogueBusy from '@/components/CatalogueBusy';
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
 *
 * A rate-limited API (429) says the catalogue is busy and offers the same market again, exactly
 * as the main list does.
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
  retryHref,
}: {
  locale: string;
  basePath: string;
  query: ReturnType<typeof parseVehicleQuery>;
  retryHref: string;
}) {
  let data: VehicleList;
  try {
    data = await listVehicles(query);
  } catch (e) {
    if (isRateLimited(e)) return <CatalogueBusy locale={locale} retryHref={retryHref} />;
    throw e;
  }
  return <VehicleResults locale={locale} basePath={basePath} query={query} data={data} />;
}

export default async function MarketCars({ params, searchParams }: P) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const markets = await listMarkets();
  const market = markets.find((m) => m.code.toLowerCase() === code.toLowerCase());
  if (!market) notFound();
  const t = await getTranslations('cars');
  const query = parseVehicleQuery(await searchParams, { market: market.code });
  const search = buildVehicleSearchParams(query);
  const retryHref = search
    ? `/${locale}/cars/market/${code}?${search}`
    : `/${locale}/cars/market/${code}`;
  // Same split as the list: the heading and the filters are awaited, the rows stream.
  let facets: VehicleFacets;
  let brands: BrandSummary[];
  try {
    [facets, brands] = await Promise.all([listVehicleFacets(query), listBrands()]);
  } catch (e) {
    if (isRateLimited(e)) return <CatalogueBusy locale={locale} retryHref={retryHref} />;
    throw e;
  }
  const basePath = `/${locale}/cars/market/${code}`;
  return (
    <PageShell>
      <h1>
        {t('title')} - {market.name}
      </h1>
      <MarketFilter locale={locale} markets={markets} activeCode={market.code} />
      {market.hasData ? null : <p>{t('marketNoData')}</p>}
      <VehicleFilters basePath={basePath} query={query} brands={brands} facets={facets} />
      <Suspense fallback={<p role="status">{t('loading')}</p>}>
        <Results locale={locale} basePath={basePath} query={query} retryHref={retryHref} />
      </Suspense>
    </PageShell>
  );
}

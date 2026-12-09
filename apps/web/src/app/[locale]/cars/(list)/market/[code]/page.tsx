import type { Metadata } from 'next';
import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  listBrands,
  listVehicleFacets,
  listVehicles,
  type BrandSummary,
  type VehicleFacets,
} from '@/lib/api';
import { listMarkets, type MarketSummary } from '@/lib/markets';
import { marketLabel } from '@/lib/market-label';
import { isPastEnd, pageCount, parseVehicleQuery, vehiclePageHref } from '@/lib/vehicle-query';
import CatalogueUnavailable from '@/components/CatalogueUnavailable';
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
 * The market's name is printed in the page's language (marketLabel), not in the English the
 * catalogue stores.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; code: string }>;
}): Promise<Metadata> {
  const { locale, code } = await params;
  const t = await getTranslations({ locale, namespace: 'cars' });
  // Metadata that throws takes the whole route with it, so a market list that cannot be read
  // here leaves the default title in place rather than turning the page into a 500.
  const markets = await listMarkets().catch(() => [] as MarketSummary[]);
  const market = markets.find((m) => m.code.toLowerCase() === code.toLowerCase());
  if (!market) return {};
  const name = marketLabel(t, market);
  return {
    title: `${t('title')} - ${name}`,
    description: t('metaDescriptionMarket', { market: name }),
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
  const data = await listVehicles(query).catch(() => null);
  if (data === null) {
    return <CatalogueUnavailable locale={locale} basePath={basePath} />;
  }
  return <VehicleResults locale={locale} basePath={basePath} query={query} data={data} />;
}

type Catalogue = { facets: VehicleFacets; total: number; brands: BrandSummary[] };

export default async function MarketCars({ params, searchParams }: P) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const markets = await listMarkets().catch(() => null);
  if (markets === null) {
    return (
      <PageShell>
        <CatalogueUnavailable locale={locale} basePath={`/${locale}/cars`} />
      </PageShell>
    );
  }
  const market = markets.find((m) => m.code.toLowerCase() === code.toLowerCase());
  if (!market) notFound();
  const t = await getTranslations('cars');
  const query = parseVehicleQuery(await searchParams, { market: market.code });
  const basePath = `/${locale}/cars/market/${code}`;
  let catalogue: Catalogue | null = null;
  try {
    const [facetPage, brands] = await Promise.all([listVehicleFacets(query), listBrands()]);
    catalogue = { facets: facetPage.facets, total: facetPage.total, brands };
  } catch {
    catalogue = null;
  }
  if (catalogue === null) {
    return (
      <PageShell>
        <CatalogueUnavailable locale={locale} basePath={basePath} />
      </PageShell>
    );
  }
  // Same rule as the catalogue: a page past the end goes to the last page that holds cars.
  if (isPastEnd(query, catalogue.total)) {
    redirect(vehiclePageHref(basePath, query, pageCount(catalogue.total, query.take)));
  }
  return (
    <PageShell>
      <h1>
        {t('title')} - {marketLabel(t, market)}
      </h1>
      <MarketFilter locale={locale} markets={markets} activeCode={market.code} />
      {market.hasData ? null : <p>{t('marketNoData')}</p>}
      <VehicleFilters
        basePath={basePath}
        query={query}
        brands={catalogue.brands}
        facets={catalogue.facets}
      />
      <Suspense fallback={<p role="status">{t('loading')}</p>}>
        <Results locale={locale} basePath={basePath} query={query} />
      </Suspense>
    </PageShell>
  );
}

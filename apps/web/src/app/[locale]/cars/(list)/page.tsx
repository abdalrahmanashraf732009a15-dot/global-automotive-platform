import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { listBrands, listVehicleFacets, listVehicles } from '@/lib/api';
import { listMarkets, marketAvailable } from '@/lib/markets';
import { parseVehicleQuery } from '@/lib/vehicle-query';
import PageShell from '@/components/PageShell';
import VehicleFilters from '@/components/VehicleFilters';
import VehicleResults from '@/components/VehicleResults';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cars' });
  return {
    title: t('title'),
    // A description of this page, not the site's: a crawler that finds the catalogue should read
    // what the catalogue is, and it is the same sentence in both locales.
    description: t('metaDescription'),
    alternates: { canonical: `/${locale}/cars`, languages: { ar: '/ar/cars', en: '/en/cars' } },
  };
}

/**
 * The catalogue, filtered by the URL and answered by the API.
 *
 * Every filter in the query string becomes a SQL filter: q, make, market, fuel, transmission,
 * bodyStyle, year and sort, with take and skip as the page boundary. Nothing here filters a
 * list it has already fetched, so a car on page four is found by a query rather than missed
 * because it was not on page one.
 *
 * Two calls, on purpose. The facets are the counts the filters print, and they are awaited here
 * so the heading and the filter form are part of the first paint: they are the largest text on
 * the page, and behind a streaming boundary they became the largest-contentful-paint element
 * painted late, and their metadata landed in the body instead of the head. The list itself is
 * the slow half and it streams below, under a loading state, which is where a shopper is
 * already looking.
 */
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

export default async function Cars({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('cars');
  const query = parseVehicleQuery(await searchParams);
  const [facets, brands, markets] = await Promise.all([
    listVehicleFacets(query),
    listBrands(),
    listMarkets(),
  ]);
  const basePath = `/${locale}/cars`;
  // A market chosen in the filter that holds no data (or is outside the launch) says so; it does
  // not fall through to an empty list, and it does not quietly show the unfiltered catalogue.
  const noDataMarket =
    query.market !== undefined &&
    !marketAvailable(markets.find((m) => m.code.toUpperCase() === query.market));
  const chosen = markets.find((m) => m.code.toUpperCase() === query.market);
  const noticeKey = chosen && !chosen.inScope ? 'marketUnavailable' : 'marketNoData';
  return (
    <PageShell>
      <h1>{t('title')}</h1>
      <VehicleFilters
        basePath={basePath}
        query={query}
        brands={brands}
        markets={markets.filter((m) => m.inScope)}
        facets={facets}
      />
      {noDataMarket ? (
        <p role="status" className="market-no-data">
          {t(noticeKey)}
        </p>
      ) : (
        <Suspense fallback={<p role="status">{t('loading')}</p>}>
          <Results locale={locale} basePath={basePath} query={query} />
        </Suspense>
      )}
    </PageShell>
  );
}

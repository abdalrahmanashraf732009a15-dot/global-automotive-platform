import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isRateLimited, listBrands, listVehicleFacets, listVehicles } from '@/lib/api';
import type { BrandSummary, VehicleFacets, VehicleList } from '@/lib/api';
import { listMarkets } from '@/lib/markets';
import { buildVehicleSearchParams, parseVehicleQuery } from '@/lib/vehicle-query';
import CatalogueBusy from '@/components/CatalogueBusy';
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
 *
 * A rate-limited API (429) is a state of this route, not a failure: the page says the catalogue
 * is busy and offers the same query again, instead of answering 500 and blaming the filters.
 */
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

export default async function Cars({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('cars');
  const query = parseVehicleQuery(await searchParams);
  const search = buildVehicleSearchParams(query);
  const retryHref = search ? `/${locale}/cars?${search}` : `/${locale}/cars`;
  let facets: VehicleFacets;
  let brands: BrandSummary[];
  try {
    [facets, brands] = await Promise.all([listVehicleFacets(query), listBrands()]);
  } catch (e) {
    if (isRateLimited(e)) return <CatalogueBusy locale={locale} retryHref={retryHref} />;
    throw e;
  }
  const markets = await listMarkets();
  const basePath = `/${locale}/cars`;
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
      <Suspense fallback={<p role="status">{t('loading')}</p>}>
        <Results locale={locale} basePath={basePath} query={query} retryHref={retryHref} />
      </Suspense>
    </PageShell>
  );
}

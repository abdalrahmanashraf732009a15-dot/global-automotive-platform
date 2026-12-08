import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  listBrands,
  listVehicleFacets,
  listVehicles,
  type BrandSummary,
  type VehicleFacets,
} from '@/lib/api';
import { listMarkets, type MarketSummary } from '@/lib/markets';
import { isPastEnd, pageCount, parseVehicleQuery, vehiclePageHref } from '@/lib/vehicle-query';
import CatalogueUnavailable from '@/components/CatalogueUnavailable';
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
 * already looking. The facet call also carries the total, which is what says whether the page
 * number in the URL exists.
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
  // The list is the second call and it can fail on its own, after the shell has been sent. A
  // throw here would reach the client error boundary, which is empty without JavaScript, so the
  // failure is rendered here instead.
  const data = await listVehicles(query).catch(() => null);
  if (data === null) {
    return <CatalogueUnavailable locale={locale} basePath={basePath} />;
  }
  return <VehicleResults locale={locale} basePath={basePath} query={query} data={data} />;
}

type Catalogue = {
  facets: VehicleFacets;
  total: number;
  brands: BrandSummary[];
  markets: MarketSummary[];
};

/** Everything the first paint needs, with a failure that the page can render. */
async function loadCatalogue(
  query: ReturnType<typeof parseVehicleQuery>,
): Promise<Catalogue | null> {
  try {
    const [facetPage, brands, markets] = await Promise.all([
      listVehicleFacets(query),
      listBrands(),
      listMarkets(),
    ]);
    return { facets: facetPage.facets, total: facetPage.total, brands, markets };
  } catch {
    return null;
  }
}

export default async function Cars({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('cars');
  const query = parseVehicleQuery(await searchParams);
  const basePath = `/${locale}/cars`;
  const catalogue = await loadCatalogue(query);
  if (catalogue === null) {
    return (
      <PageShell>
        <CatalogueUnavailable locale={locale} basePath={basePath} />
      </PageShell>
    );
  }
  // A page number past the last one is not a page: it used to print the full count, an empty
  // grid and "Page 99 of 10" together. The reader is sent to the last page that holds cars,
  // which is a real list under a truthful pager. A filter that matches nothing keeps its own
  // page 1, where "0 cars" and "no cars match" say the same thing.
  if (isPastEnd(query, catalogue.total)) {
    redirect(vehiclePageHref(basePath, query, pageCount(catalogue.total, query.take)));
  }
  return (
    <PageShell>
      <h1>{t('title')}</h1>
      <VehicleFilters
        basePath={basePath}
        query={query}
        brands={catalogue.brands}
        markets={catalogue.markets.filter((m) => m.inScope)}
        facets={catalogue.facets}
      />
      <Suspense fallback={<p role="status">{t('loading')}</p>}>
        <Results locale={locale} basePath={basePath} query={query} />
      </Suspense>
    </PageShell>
  );
}

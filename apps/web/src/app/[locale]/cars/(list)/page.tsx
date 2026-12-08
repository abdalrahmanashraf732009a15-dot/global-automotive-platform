import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { listBrands, listVehicles } from '@/lib/api';
import { listMarkets } from '@/lib/markets';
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
  const home = (await import(`../../../../../messages/${locale}.json`)).default as {
    home: { lead: string };
  };
  return {
    title: t('title'),
    description: home.home.lead,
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
 * The page reads searchParams, so it is rendered per request instead of prerendered. The list
 * is the API's answer to a URL; a build-time copy of it would answer a different question.
 */
export default async function Cars({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('cars');
  const query = parseVehicleQuery(await searchParams);
  const [data, brands, markets] = await Promise.all([
    listVehicles(query),
    listBrands(),
    listMarkets(),
  ]);
  const basePath = `/${locale}/cars`;
  return (
    <PageShell>
      <h1>{t('title')}</h1>
      <VehicleFilters
        basePath={basePath}
        query={query}
        brands={brands}
        markets={markets.filter((m) => m.inScope)}
        facets={data.facets}
      />
      <VehicleResults locale={locale} basePath={basePath} query={query} data={data} />
    </PageShell>
  );
}

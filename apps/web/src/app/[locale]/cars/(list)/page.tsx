import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import CarsBrowser from '@/components/CarsBrowser';
import { ApiTimeoutError, getCatalogueFacets, queryVehicles } from '@/lib/catalog';
import { toCatalogueItem } from '@/lib/catalogue-item';
import { displayState } from '@/lib/image-display-db';
import { ASSET_CARS, isDisplayed, NO_DISPLAY_STATE } from '@/lib/image-display';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';
import { facetsFromApi, type Facets } from '@/lib/facets';
import {
  apiQueryFor,
  hasActiveFilters,
  catalogueRetryHref,
  CATALOGUE_PAGE_SIZE,
  EMPTY_CATALOGUE_FILTERS,
  parseCatalogueFilters,
  type CatalogueFilters,
  type MakeResolution,
} from '@/lib/catalogue-filters';

/* The page answers one page of a server-filtered list, so it reads the query
   string on the server. That is what makes it a dynamic route: the URL is the
   state, and a page number that only exists after hydration cannot be the state. */
export const dynamic = 'force-dynamic';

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

const NO_FACETS: Facets = {
  makes: [],
  models: [],
  years: [],
  bodies: [],
  fuels: [],
  transmissions: [],
  drivetrains: [],
  seats: [],
  doors: [],
  categories: [],
  maxPower: null,
};

export default async function Cars({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('cars');
  const states = await getTranslations('states');
  /* The API is the source of truth. When it cannot answer, the page says so; it
     does not fall back to a shipped file, and it does not filter a list here. */
  /* Started now, awaited with the facets below: the display decision and the
     filter list are independent, and serialising them put both round trips
     in front of the first paint. */
  const displayPromise = displayState();
  let items: ReturnType<typeof toCatalogueItem>[] = [];
  let total = 0;
  let facets: Facets = NO_FACETS;
  let filters: CatalogueFilters = EMPTY_CATALOGUE_FILTERS;
  let make: MakeResolution = { slug: '', asked: false, resolved: true };
  let unavailable = false;
  /* A request that ran out of time is not the same as a catalogue with nothing in
     it, and not the same as an API that refused. */
  let timedOut = false;
  /* Read before the requests: if they fail, the retry below carries this exact
     query back instead of dropping the visitor into the unfiltered catalogue. */
  const rawParams = await searchParams;
  /* Without a make in the URL the filter parse needs nothing from the facets,
     so the vehicles request starts beside them instead of after them: three
     independent round trips were serialised in front of the first paint. */
  const early = rawParams.make ? null : parseCatalogueFilters(rawParams, []);
  const vehiclesPromise = early ? queryVehicles(apiQueryFor(early.filters)) : null;
  let display = NO_DISPLAY_STATE;
  try {
    const [displayStateValue, facetsAnswer, earlyAnswer] = await Promise.all([
      displayPromise,
      getCatalogueFacets(),
      vehiclesPromise ?? Promise.resolve(null),
    ]);
    display = displayStateValue;
    facets = facetsFromApi(facetsAnswer);
    const parsed = parseCatalogueFilters(rawParams, facets.makes);
    filters = parsed.filters;
    make = parsed.make;
    /* A brand this catalogue cannot name is answered with no results. No request
       is made without the filter, because that would widen the answer, and the
       URL is left exactly as the visitor wrote it. */
    if (!make.asked || make.resolved) {
      const answer = earlyAnswer ?? (await queryVehicles(apiQueryFor(filters)));
      items = answer.items.map((vehicle) => toCatalogueItem(vehicle, display));
      total = answer.total;
      /* A page past the end is recovered rather than reported as an empty
         catalogue: the last page is rendered and the address bar keeps what the
         visitor asked for. */
      const pages = Math.max(1, Math.ceil(total / CATALOGUE_PAGE_SIZE));
      if (!items.length && total > 0 && filters.page > pages) {
        const last = await queryVehicles(apiQueryFor({ ...filters, page: pages }));
        items = last.items.map((vehicle) => toCatalogueItem(vehicle, display));
        total = last.total;
        filters = { ...filters, page: pages };
      }
    }
  } catch (error) {
    unavailable = true;
    timedOut = error instanceof ApiTimeoutError;
  }
  /* The title band's figures are the catalogue's own: models and makes from
     the facets, configurations from the unfiltered total. Under a filter the
     total is the result count, so the chip says results instead of dressing
     a filtered number up as the whole catalogue. */
  const filtered = hasActiveFilters(filters) || (make.asked && !make.resolved);
  const heroLead =
    !unavailable && !filtered && facets.models.length
      ? t('leadStats', { models: facets.models.length, configs: total })
      : t('lead');
  return (
    <PageShell>
      {unavailable ? (
        <section className="cat-hero">
          <div className="cat-hero-copy">
            <h1>{t('title')}</h1>
            <p className="lead">{heroLead}</p>
          </div>
        </section>
      ) : null}
      {unavailable ? (
        <StateBlock
          kind="unavailable"
          title={timedOut ? states('timeoutTitle') : states('unavailableTitle')}
          body={timedOut ? states('timeoutBody') : states('unavailableBody')}
          hint={states('unavailableHint')}
          actions={
            <Link className="btn primary" href={catalogueRetryHref(locale, rawParams)}>
              {states('retry')}
            </Link>
          }
        />
      ) : (
        <CarsBrowser
          locale={locale}
          items={items}
          total={total}
          facets={facets}
          filters={filters}
          unresolvedMake={make.asked && !make.resolved}
          displayed={isDisplayed(display, ASSET_CARS)}
          heroTitle={t('title')}
          heroLead={heroLead}
        />
      )}
    </PageShell>
  );
}

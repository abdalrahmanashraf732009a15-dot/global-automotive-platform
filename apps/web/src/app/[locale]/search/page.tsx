import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';
import { VehicleCard } from '@/components/VehicleCard';
import { ApiTimeoutError, getCatalogueFacets, queryVehicles } from '@/lib/catalog';
import { diagIdFrom, diagSinkFor } from '@/lib/diag-search';
import { toCatalogueItem } from '@/lib/catalogue-item';
import { bodyFacetValue, facetsFromApi, modelKey, type Facets } from '@/lib/facets';
import { displayState } from '@/lib/image-display-db';
import { ASSET_CARS, isDisplayed } from '@/lib/image-display';
import {
  PAGE_SIZE,
  apiQuery,
  hasActiveFilters,
  pageHref,
  pageWindow,
  modelValue,
  parseSearchFilters,
  searchHref,
  type SearchFilters,
} from '@/lib/search-filters';

/**
 * Advanced search (WP13 of order 012).
 *
 * The filters live in the query string, so a result is a link a visitor can send
 * or reload, and the page renders from the URL it was asked for: every control is
 * a plain form field and every order or page is a link, so the whole page works
 * with JavaScript off and reads the same to a screen reader as to anyone else.
 *
 * The answer comes from the API this project already runs: GET /vehicles, whose
 * free-text clause is the catalogue search of migration 0011 (pg_trgm plus
 * unaccent, with the Arabic folding and the synonym dictionary the search route
 * uses). There is no second index, no search service and no client-side filtering
 * of a hidden list: what the page prints is what the database matched.
 *
 * The facets (makes, models, years, bodies, fuels, transmissions) are read from
 * the same catalogue rather than written by hand, and only values the API can
 * answer are offered, so a control can never send the page to a 400.
 *
 * There is no price band and no currency here (order 060 WP55/WP56): the site
 * publishes one market and no amount, so neither could narrow anything.
 */

/* The page answers the URL it was asked for, so it renders per request. */
export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'search' });
  return {
    title: t('title'),
    description: t('lead'),
    alternates: {
      canonical: `/${locale}/search`,
      languages: { ar: '/ar/search', en: '/en/search' },
    },
  };
}

export default async function Search({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  /* DIAGNOSTIC (temporary, removed before acceptance): the id a test put in its
     own URL names this navigation. It is read here, it never becomes a filter, and
     the sink it produces writes nothing unless the job asked for it. */
  const rawParams = await searchParams;
  const diagSink = process.env.DIAG_SEARCH_DIR ? diagSinkFor(diagIdFrom(rawParams)) : undefined;
  const filters: SearchFilters = parseSearchFilters(rawParams);
  setRequestLocale(locale);
  const t = await getTranslations('search');
  const ui = await getTranslations('ui');
  const states = await getTranslations('states');

  const active = hasActiveFilters(filters);
  let facets: Facets | null = null;
  /* The display state comes from the database, once per request (order 027). */
  const display = await displayState();
  let items: ReturnType<typeof toCatalogueItem>[] = [];
  let total = 0;
  /* A catalogue that did not answer is not a catalogue with nothing in it, and a
     request that ran out of time is not a refusal: the page says which one
     happened instead of one sentence for every failure. */
  let unavailable = false;
  let timedOut = false;
  try {
    /* The controls come from the API's own facets, not from a slice of the list:
       the list endpoint answers at most 1000 rows, so a brand or a body style that
       only appears after row 1000 was missing from the controls. The order and the
       limits are the ones the controls always had: brands by their label, years
       newest first, models by name, and only body values the API can answer. */
    const catalogue = facetsFromApi(await getCatalogueFacets());
    facets = {
      ...catalogue,
      makes: [...catalogue.makes].sort((a, b) => a.name.localeCompare(b.name)),
      models: [...catalogue.models].sort((a, b) => a.name.localeCompare(b.name)),
      years: [...catalogue.years].sort((a, b) => b - a),
      bodies: catalogue.bodies.filter((body) => bodyFacetValue(body) !== null),
    };
    if (active) {
      const answer = await queryVehicles(apiQuery(filters), diagSink);
      items = answer.items.map((v) => toCatalogueItem(v, display));
      total = answer.total;
    }
  } catch (error) {
    unavailable = true;
    timedOut = error instanceof ApiTimeoutError;
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(filters.page, pages);
  const modelsByMake =
    filters.make !== ''
      ? (facets?.models.filter((m) => m.makeSlug === filters.make) ?? [])
      : (facets?.models ?? []);
  const grouped = new Map<string, Facets['models']>();
  for (const m of modelsByMake) {
    const key = m.makeName;
    grouped.set(key, [...(grouped.get(key) ?? []), m]);
  }
  const sorts = ['make', 'year-desc', 'year-asc', 'power-desc'] as const;
  const sortLabel: Record<(typeof sorts)[number], string> = {
    make: ui('sortMake'),
    'year-desc': ui('sortYearNew'),
    'year-asc': ui('sortYearOld'),
    'power-desc': ui('sortPower'),
  };

  return (
    <PageShell>
      <nav className="crumb" aria-label={t('title')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('title')}</span>
      </nav>
      <h1>{t('title')}</h1>
      <p className="lead">{t('lead')}</p>

      <form
        className="secbar catfilter"
        method="get"
        action={`/${locale}/search`}
        role="search"
        aria-label={t('formLabel')}
      >
        <label className="secbar-field secbar-search">
          <span>{t('queryLabel')}</span>
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            placeholder={ui('searchPlaceholder')}
            maxLength={64}
            dir="auto"
          />
        </label>
        <label className="secbar-field">
          <span>{ui('searchMake')}</span>
          <select name="make" defaultValue={filters.make}>
            <option value="">{ui('anyMake')}</option>
            {(facets?.makes ?? []).map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="secbar-field">
          <span>{t('modelLabel')}</span>
          <select name="model" defaultValue={filters.model}>
            <option value="">{t('anyModel')}</option>
            {/* A URL that names a model without a brand is still answered: the option
                shows it, so the control matches the results the page is showing. */}
            {filters.make === '' && filters.model !== '' ? (
              <option value={filters.model}>
                {facets?.models.find((m) => m.slug === filters.model)?.name ?? filters.model}
              </option>
            ) : null}
            {filters.make !== ''
              ? modelsByMake.map((m) => (
                  <option key={modelKey(m.makeSlug, m.slug)} value={m.slug}>
                    {m.name}
                  </option>
                ))
              : [...grouped].map(([makeName, list]) => (
                  <optgroup key={makeName} label={makeName}>
                    {list.map((m) => (
                      /* The value carries the brand: with no make in the form, a bare
                         slug would return every brand's Duster (0046). */
                      <option
                        key={modelKey(m.makeSlug, m.slug)}
                        value={modelValue(m.makeSlug, m.slug)}
                      >
                        {m.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
          </select>
        </label>
        <label className="secbar-field">
          <span>{ui('filterYear')}</span>
          <select name="year" defaultValue={filters.year}>
            <option value="">{t('anyYear')}</option>
            {(facets?.years ?? []).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label className="secbar-field">
          <span>{ui('searchBody')}</span>
          <select name="body" defaultValue={filters.body}>
            <option value="">{ui('anyBody')}</option>
            {(facets?.bodies ?? []).map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <label className="secbar-field">
          <span>{t('fuelLabel')}</span>
          <select name="fuel" defaultValue={filters.fuel}>
            <option value="">{t('anyFuel')}</option>
            {(facets?.fuels ?? []).map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
        <label className="secbar-field">
          <span>{t('transmissionLabel')}</span>
          <select name="transmission" defaultValue={filters.transmission}>
            <option value="">{t('anyTransmission')}</option>
            {(facets?.transmissions ?? []).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
        {/* The order is chosen with the links below; the form keeps it across a
            filter change instead of quietly resetting it. */}
        <input type="hidden" name="sort" value={filters.sort} />
        <button className="btn primary" type="submit">
          {ui('searchSubmit')}
        </button>
        <Link className="btn ghost" href={`/${locale}/search`}>
          {ui('clearFilters')}
        </Link>
      </form>

      <nav className="zonetabs" aria-label={ui('sortLabel')}>
        {sorts.map((key) => (
          <Link
            key={key}
            className={filters.sort === key ? 'on' : undefined}
            aria-current={filters.sort === key ? 'true' : undefined}
            href={searchHref(locale, { ...filters, sort: key, page: 1 })}
          >
            {sortLabel[key]}
          </Link>
        ))}
      </nav>

      {/* The count is the live region: it is the one thing that changes on every
          search, and a screen reader hears the new number instead of reading the
          grid again from the top. */}
      <p className="cat-showing" role="status" aria-live="polite" aria-atomic="true">
        {unavailable
          ? states('unavailableTitle')
          : active
            ? ui('resultsCount', { count: total })
            : t('idleCount')}
      </p>

      {unavailable ? (
        <StateBlock
          kind="unavailable"
          title={timedOut ? states('timeoutTitle') : states('unavailableTitle')}
          body={timedOut ? states('timeoutBody') : states('unavailableBody')}
          hint={states('unavailableHint')}
          actions={
            <Link className="btn primary" href={searchHref(locale, filters)}>
              {states('retry')}
            </Link>
          }
        />
      ) : !active ? (
        <StateBlock
          kind="empty"
          title={t('idleTitle')}
          body={t('idleBody')}
          actions={
            <Link className="btn primary" href={`/${locale}/cars`}>
              {ui('ctaExplore')}
            </Link>
          }
        />
      ) : items.length === 0 ? (
        <StateBlock
          kind="search"
          title={states('noResultsTitle')}
          body={states('noResultsBody')}
          actions={
            <Link className="btn ghost" href={`/${locale}/search`}>
              {states('clearFilters')}
            </Link>
          }
        />
      ) : (
        <>
          <ul className="vehgrid cat-grid">
            {items.map((item) => (
              <VehicleCard
                key={item.id}
                locale={locale}
                item={item}
                displayed={isDisplayed(display, ASSET_CARS)}
              />
            ))}
          </ul>
          {pages > 1 ? (
            <nav className="pager" aria-label={ui('pageLabel')}>
              {current > 1 ? (
                <Link
                  className="pager-step"
                  rel="prev"
                  href={pageHref(locale, filters, current - 1)}
                >
                  {ui('prevPage')}
                </Link>
              ) : (
                <span className="pager-step" aria-hidden="true">
                  {ui('prevPage')}
                </span>
              )}
              {pageWindow(current, pages).map((n, i) =>
                n === 0 ? (
                  <span key={`gap-${i}`} className="pager-gap" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <Link
                    key={n}
                    className="pager-num"
                    href={pageHref(locale, filters, n)}
                    aria-current={n === current ? 'page' : undefined}
                  >
                    {n}
                  </Link>
                ),
              )}
              {current < pages ? (
                <Link
                  className="pager-step"
                  rel="next"
                  href={pageHref(locale, filters, current + 1)}
                >
                  {ui('nextPage')}
                </Link>
              ) : (
                <span className="pager-step" aria-hidden="true">
                  {ui('nextPage')}
                </span>
              )}
            </nav>
          ) : null}
        </>
      )}
    </PageShell>
  );
}

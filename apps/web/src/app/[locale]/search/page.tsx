import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';
import { VehicleCard } from '@/components/VehicleCard';
import { ApiTimeoutError, listAllVehicles, listVehicles, type VehicleSummary } from '@/lib/api';
import { toCatalogueItem } from '@/lib/catalogue-item';
import { displayState } from '@/lib/image-display-db';
import {
  PAGE_SIZE,
  apiQuery,
  hasActiveFilters,
  pageHref,
  pageWindow,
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
 * The facets (makes, models, years, bodies, fuels, transmissions, currencies) are
 * read from the same catalogue rather than written by hand, and only values the
 * API can answer are offered, so a control can never send the page to a 400.
 */

/* The page answers the URL it was asked for, so it renders per request. */
export const dynamic = 'force-dynamic';

type Facets = {
  makes: { slug: string; name: string }[];
  models: { slug: string; name: string; makeSlug: string; makeName: string }[];
  years: number[];
  bodies: string[];
  fuels: string[];
  transmissions: string[];
  currencies: string[];
};

const SLUG = /^[a-z0-9-]{1,64}$/;

function buildFacets(items: VehicleSummary[]): Facets {
  const makes = new Map<string, string>();
  const models = new Map<string, Facets['models'][number]>();
  const years = new Set<number>();
  const bodies = new Set<string>();
  const fuels = new Set<string>();
  const transmissions = new Set<string>();
  const currencies = new Set<string>();
  for (const v of items) {
    if (v.makeSlug) makes.set(v.makeSlug, v.make);
    if (v.modelSlug && !models.has(v.modelSlug)) {
      models.set(v.modelSlug, {
        slug: v.modelSlug,
        name: v.model,
        makeSlug: v.makeSlug,
        makeName: v.make,
      });
    }
    if (v.year != null) years.add(v.year);
    /* The API narrows body by a lowercase slug and fuel and transmission by their
       own text, so a value it could not answer is not offered here. */
    const body = (v.bodyStyle ?? '').toLowerCase();
    if (SLUG.test(body)) bodies.add(body);
    const fuel = (v.fuelType ?? '').toLowerCase();
    if (fuel && fuel.length <= 32) fuels.add(fuel);
    const gear = (v.transmissionType ?? '').toLowerCase();
    if (gear && gear.length <= 32) transmissions.add(gear);
    if (v.priceCurrency) currencies.add(v.priceCurrency);
  }
  return {
    makes: [...makes]
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    models: [...models.values()].sort((a, b) => a.name.localeCompare(b.name)),
    years: [...years].sort((a, b) => b - a),
    bodies: [...bodies].sort(),
    fuels: [...fuels].sort(),
    transmissions: [...transmissions].sort(),
    currencies: [...currencies].sort(),
  };
}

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
  const filters: SearchFilters = parseSearchFilters(await searchParams);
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
    facets = buildFacets((await listAllVehicles()).items);
    if (active) {
      const answer = await listVehicles(apiQuery(filters));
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
  const sorts = ['make', 'year-desc', 'year-asc', 'price-asc', 'price-desc', 'power-desc'] as const;
  const sortLabel: Record<(typeof sorts)[number], string> = {
    make: ui('sortMake'),
    'year-desc': ui('sortYearNew'),
    'year-asc': ui('sortYearOld'),
    'price-asc': t('sortPriceAsc'),
    'price-desc': t('sortPriceDesc'),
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
            {filters.make !== ''
              ? modelsByMake.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.name}
                  </option>
                ))
              : [...grouped].map(([makeName, list]) => (
                  <optgroup key={makeName} label={makeName}>
                    {list.map((m) => (
                      <option key={m.slug} value={m.slug}>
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
        {/* The band and its currency are one control group: a band is a band
            inside one currency, so it is not offered where the catalogue records
            no price at all, and the page says that instead of showing two inputs
            that could never narrow anything. */}
        {(facets?.currencies.length ?? 0) > 0 ? (
          <>
            <label className="secbar-field">
              <span>{t('priceLabel')}</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                name="priceMin"
                defaultValue={filters.priceMin}
                placeholder={t('priceMin')}
              />
            </label>
            <label className="secbar-field">
              <span>{t('priceMaxLabel')}</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                name="priceMax"
                defaultValue={filters.priceMax}
                placeholder={t('priceMax')}
              />
            </label>
            <label className="secbar-field">
              <span>{t('currencyLabel')}</span>
              <select name="currency" defaultValue={filters.currency}>
                <option value="">{t('anyCurrency')}</option>
                {(facets?.currencies ?? []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <p className="secbar-note">{ui('priceNote')}</p>
        )}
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
              <VehicleCard key={item.id} locale={locale} item={item} display={display} />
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

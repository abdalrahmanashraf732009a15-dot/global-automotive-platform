import { randomBytes } from 'node:crypto';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';
import { VehicleCard } from '@/components/VehicleCard';
import { SearchAutocomplete } from '@/components/SearchAutocomplete';
import {
  ApiTimeoutError,
  getCatalogueFacets,
  newSearchTrace,
  queryVehicles,
  traced,
  withinSearchBudget,
  writeSearchPageLine,
} from '@/lib/catalog';
import { toCatalogueItem } from '@/lib/catalogue-item';
import { bodyFacetValue, facetsFromApi, modelKey, type Facets } from '@/lib/facets';
import { displayState } from '@/lib/image-display-db';
import { resolveSpecLabel, specLabel, type SpecKind } from '@/lib/spec-labels';
import { ASSET_CARS, isDisplayed } from '@/lib/image-display';
import {
  PAGE_SIZE,
  SEARCH_CATEGORIES,
  apiQuery,
  hasActiveFilters,
  pageHref,
  pageWindow,
  modelValue,
  parseSearchFilters,
  powerThresholds,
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
 * The facets (makes, models, years, bodies, fuels, transmissions, drivetrains,
 * seats, doors, categories, strongest stated power) are read from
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
  /* Reassigned only when a page past the end is recovered to the last page,
     the way the catalogue page already answers the same link. */
  let filters: SearchFilters = parseSearchFilters(await searchParams);
  setRequestLocale(locale);
  const t = await getTranslations('search');
  /* The category options carry the catalogue tabs' own labels, so the two
     pages name one category one way. */
  const cars = await getTranslations('cars');
  const ui = await getTranslations('ui');
  const states = await getTranslations('states');

  const active = hasActiveFilters(filters);
  /* One id per render that actually searches, and no id when the page is idle: an idle
     page makes no request, so it has nothing to tie together and nothing to log. */
  const trace = active ? newSearchTrace(randomBytes(4).toString('hex')) : null;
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
    /* The controls and the filtered list are two independent requests, so they run
       together: awaiting one and then the other spends their sum, and on a slow API that
       sum is what the visitor waits. The 5000 ms ceiling is enforced here with a race
       rather than on the fetch, because Next drops the signal on its cache-revalidation
       path, so a signal is not a time guarantee. A failure or a timeout in either request
       still means "unavailable": controls over no rows are not a catalogue. */
    const [catalogueResponse, answer] = await withinSearchBudget(
      Promise.all([
        trace
          ? traced(
              trace,
              'facets',
              () => getCatalogueFacets(),
              (v) => v.makes.length + v.models.length,
            )
          : getCatalogueFacets(),
        trace
          ? traced(
              trace,
              'vehicles',
              () => queryVehicles(apiQuery(filters)),
              (v) => v.items.length,
            )
          : Promise.resolve(null),
      ]),
      trace ?? newSearchTrace('00000000'),
    );
    const catalogue = facetsFromApi(catalogueResponse);
    facets = {
      ...catalogue,
      makes: [...catalogue.makes].sort((a, b) => a.name.localeCompare(b.name)),
      models: [...catalogue.models].sort((a, b) => a.name.localeCompare(b.name)),
      years: [...catalogue.years].sort((a, b) => b - a),
      bodies: catalogue.bodies.filter((body) => bodyFacetValue(body) !== null),
    };
    if (answer) {
      items = answer.items.map((v) => toCatalogueItem(v, display));
      total = answer.total;
      /* A page past the end is recovered rather than reported as no matches:
         the catalogue page already renders its last page for the same link,
         and this page clamped the pager to that page while showing the empty
         state over it. The address bar keeps what the visitor asked for. */
      const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (!items.length && total > 0 && filters.page > lastPage) {
        const lastFilters = { ...filters, page: lastPage };
        const last = trace
          ? await traced(
              trace,
              'vehicles',
              () => queryVehicles(apiQuery(lastFilters)),
              (v) => v.items.length,
            )
          : await queryVehicles(apiQuery(lastFilters));
        items = last.items.map((v) => toCatalogueItem(v, display));
        total = last.total;
        filters = lastFilters;
      }
    }
  } catch (error) {
    unavailable = true;
    timedOut = error instanceof ApiTimeoutError;
  }
  /* The page's own line, written last so it seals the snapshot: whatever was logged for
     this render came before it. Idle renders write nothing at all. */
  const resultsState: 'ready' | 'empty' | 'unavailable' = unavailable
    ? 'unavailable'
    : items.length === 0
      ? 'empty'
      : 'ready';
  if (trace) {
    writeSearchPageLine(
      trace,
      resultsState,
      unavailable ? (timedOut ? 'timeout' : 'error') : null,
      total,
      items.length,
    );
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
  /* Only the categories a row actually matches, in the catalogue tabs' order,
     and only power thresholds the strongest stated car reaches: an empty
     facet renders no control below. */
  const categoryOptions = SEARCH_CATEGORIES.filter((category) =>
    (facets?.categories ?? []).includes(category),
  );
  const powerOptions = powerThresholds(facets?.maxPower ?? null);
  const sorts = ['make', 'year-desc', 'year-asc', 'power-desc', 'weight-asc'] as const;
  const sortLabel: Record<(typeof sorts)[number], string> = {
    make: ui('sortMake'),
    'year-desc': ui('sortYearNew'),
    'year-asc': ui('sortYearOld'),
    'power-desc': ui('sortPower'),
    'weight-asc': ui('sortLightest'),
  };

  /* Option values are the record's own words ("suv", "petrol", "fwd"); the
     form prints the site's approved label for them, the way the catalogue
     rail, the cards and the car page do. Values never change, and a value
     with no approved label prints itself. Transmission stays the record's
     free text, per the spec-labels ruling. */
  const specText = (kind: SpecKind, value: string) =>
    resolveSpecLabel(specLabel(kind, value, locale === 'ar' ? 'ar' : 'en'), ui)?.text ?? value;

  /* The count in this locale's plural form, the catalogue's own rule: one
     fixed "{count} نتيجة" read wrong for one, two and three-to-ten results
     alike. Zero, one and two carry no numeral in Arabic. */
  const countForm = {
    zero: 'countZero',
    one: 'countOne',
    two: 'countTwo',
    few: 'countFew',
    many: 'countMany',
    other: 'count',
  }[new Intl.PluralRules(locale).select(total)] as
    'countZero' | 'countOne' | 'countTwo' | 'countFew' | 'countMany' | 'count';
  const countLine =
    countForm === 'countZero' || countForm === 'countOne' || countForm === 'countTwo'
      ? t(countForm)
      : t(countForm, { count: total });

  const resultsRegion = unavailable ? (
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
            <Link className="pager-step" rel="prev" href={pageHref(locale, filters, current - 1)}>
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
            <Link className="pager-step" rel="next" href={pageHref(locale, filters, current + 1)}>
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
  );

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
          <SearchAutocomplete
            id="vision-search"
            name="q"
            defaultValue={filters.q}
            placeholder={ui('searchPlaceholder')}
            maxLength={64}
            dir="auto"
            /* Like the home page: make/model suggestions load lazily from
               the suggestions endpoint on first focus instead of being
               serialized into this page for every visitor. The facets
               above still drive the filter controls themselves. */
            suggestions={[]}
            lazySuggestionsUrl="/api/search/suggestions"
            makeLabel={ui('searchMake')}
            modelLabel={ui('searchModel')}
            recentLabel={ui('recentSearches')}
            clearLabel={ui('clearRecentSearches')}
            clearInputLabel={ui('clearSearchInput')}
            removeRecentLabel={ui('removeRecentSearch')}
            keyboardHintsLabel={ui('searchKeyboardHints')}
            noSuggestionsLabel={ui('searchNoSuggestions')}
            viewAllLabel={ui('searchViewAll')}
            viewAllHref={`/${locale}/cars`}
            makeDetailTemplate={ui('searchMakeModels')}
          />
        </label>
        <label className="secbar-field">
          <span>{ui('searchMake')}</span>
          <select name="make" defaultValue={filters.make}>
            <option value="">{ui('anyMake')}</option>
            {/* A value the URL asked for stays visible even when the facets no
                longer list it, so the control matches the results shown. The
                newer fields below already did this; make, model, year, body,
                fuel and transmission showed "any" over a filtered list. */}
            {filters.make !== '' && !(facets?.makes ?? []).some((m) => m.slug === filters.make) ? (
              <option value={filters.make}>{filters.make}</option>
            ) : null}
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
            {filters.model !== '' &&
            (filters.make === '' || !modelsByMake.some((m) => m.slug === filters.model)) ? (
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
        {/* A year window, like the catalogue rail: either end may stay open,
            and a legacy exact-year link arrives with both ends at that year. */}
        {(
          [
            ['yearFrom', t('yearFrom'), filters.yearFrom],
            ['yearTo', t('yearTo'), filters.yearTo],
          ] as const
        ).map(([name, label, value]) => (
          <label className="secbar-field" key={name}>
            <span>{label}</span>
            <select name={name} defaultValue={value}>
              <option value="">{t('anyYear')}</option>
              {value !== '' && !(facets?.years ?? []).includes(Number(value)) ? (
                <option value={value}>{value}</option>
              ) : null}
              {(facets?.years ?? []).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="secbar-field">
          <span>{ui('searchBody')}</span>
          <select name="body" defaultValue={filters.body}>
            <option value="">{ui('anyBody')}</option>
            {filters.body !== '' && !(facets?.bodies ?? []).includes(filters.body) ? (
              <option value={filters.body}>{specText('body', filters.body)}</option>
            ) : null}
            {(facets?.bodies ?? []).map((b) => (
              <option key={b} value={b}>
                {specText('body', b)}
              </option>
            ))}
          </select>
        </label>
        <label className="secbar-field">
          <span>{t('fuelLabel')}</span>
          <select name="fuel" defaultValue={filters.fuel}>
            <option value="">{t('anyFuel')}</option>
            {filters.fuel !== '' && !(facets?.fuels ?? []).includes(filters.fuel) ? (
              <option value={filters.fuel}>{specText('fuel', filters.fuel)}</option>
            ) : null}
            {(facets?.fuels ?? []).map((f) => (
              <option key={f} value={f}>
                {specText('fuel', f)}
              </option>
            ))}
          </select>
        </label>
        <label className="secbar-field">
          <span>{t('transmissionLabel')}</span>
          <select name="transmission" defaultValue={filters.transmission}>
            <option value="">{t('anyTransmission')}</option>
            {filters.transmission !== '' &&
            !(facets?.transmissions ?? []).includes(filters.transmission) ? (
              <option value={filters.transmission}>{filters.transmission}</option>
            ) : null}
            {(facets?.transmissions ?? []).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
        {/* Drivetrain, seats, doors, category and minimum power narrow only
            when the catalogue states them: a facet with no values renders no
            control at all, and a value the URL asked for stays visible even
            if the facet no longer lists it, so the control always matches
            the results shown. */}
        {(facets?.drivetrains.length ?? 0) > 0 || filters.drivetrain !== '' ? (
          <label className="secbar-field">
            <span>{t('drivetrainLabel')}</span>
            <select name="drivetrain" defaultValue={filters.drivetrain}>
              <option value="">{t('anyDrivetrain')}</option>
              {filters.drivetrain !== '' &&
              !(facets?.drivetrains ?? []).includes(filters.drivetrain) ? (
                <option value={filters.drivetrain}>{specText('drive', filters.drivetrain)}</option>
              ) : null}
              {(facets?.drivetrains ?? []).map((d) => (
                <option key={d} value={d}>
                  {specText('drive', d)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {(facets?.seats.length ?? 0) > 0 || filters.minSeats > 0 ? (
          <label className="secbar-field">
            <span>{t('seatsLabel')}</span>
            <select name="minSeats" defaultValue={filters.minSeats || ''}>
              <option value="">{t('anySeats')}</option>
              {filters.minSeats > 0 && !(facets?.seats ?? []).includes(filters.minSeats) ? (
                <option value={filters.minSeats}>{filters.minSeats}+</option>
              ) : null}
              {(facets?.seats ?? []).map((n) => (
                <option key={n} value={n}>
                  {n}+
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {(facets?.doors.length ?? 0) > 0 || filters.doors > 0 ? (
          <label className="secbar-field">
            <span>{t('doorsLabel')}</span>
            <select name="doors" defaultValue={filters.doors || ''}>
              <option value="">{t('anyDoors')}</option>
              {filters.doors > 0 && !(facets?.doors ?? []).includes(filters.doors) ? (
                <option value={filters.doors}>{filters.doors}</option>
              ) : null}
              {(facets?.doors ?? []).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {categoryOptions.length > 0 || filters.category !== '' ? (
          <label className="secbar-field">
            <span>{t('categoryLabel')}</span>
            <select name="category" defaultValue={filters.category}>
              <option value="">{t('anyCategory')}</option>
              {filters.category !== '' && !categoryOptions.includes(filters.category) ? (
                <option value={filters.category}>
                  {cars(`cats.${filters.category}` as 'cats.all')}
                </option>
              ) : null}
              {categoryOptions.map((category) => (
                <option key={category} value={category}>
                  {cars(`cats.${category}` as 'cats.all')}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {powerOptions.length > 0 || filters.minPower > 0 ? (
          <label className="secbar-field">
            <span>{t('minPowerLabel')}</span>
            <select name="minPower" defaultValue={filters.minPower || ''}>
              <option value="">{t('anyPower')}</option>
              {filters.minPower > 0 && !powerOptions.includes(filters.minPower) ? (
                <option value={filters.minPower}>
                  {filters.minPower}+ {ui('unitHp')}
                </option>
              ) : null}
              {powerOptions.map((power) => (
                <option key={power} value={power}>
                  {power}+ {ui('unitHp')}
                </option>
              ))}
            </select>
          </label>
        ) : null}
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
        {unavailable ? states('unavailableTitle') : active ? countLine : t('idleCount')}
      </p>

      {/* One element carries the request id and the state, and only when a search
          actually ran: an idle page makes no request, so it has neither. display:contents
          keeps it out of the layout, and it carries no role — the state block inside is
          already the announced region. */}
      {active && trace ? (
        <div
          data-search-request={trace.rid}
          data-search-state={resultsState}
          style={{ display: 'contents' }}
        >
          {resultsRegion}
        </div>
      ) : (
        resultsRegion
      )}
    </PageShell>
  );
}

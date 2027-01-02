'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { StateBlock } from '@/components/StateBlock';
import { SearchAutocomplete } from '@/components/SearchAutocomplete';
import { VehicleCard } from '@/components/VehicleCard';
import type { CatalogueItem } from '@/lib/catalogue-item';
import type { Facets } from '@/lib/facets';
import { BODY_CHIP_KEYS, bodyChipLabel, bodyChipText, type BodyChipKey } from '@/lib/body-chip';
import {
  catalogueHref,
  cataloguePageHref,
  CATALOGUE_PAGE_SIZE,
  hasActiveFilters,
  GEARBOX_VISIBLE,
  powerSliderCeiling,
  LABEL_FOR_SORT,
  SORT_FOR_LABEL,
  toCatalogueParams,
  visibleGearboxes,
  visibleMakes,
  withFilter,
  withSelectedValues,
  type CatalogueFilters,
  type CatalogueSortLabel,
} from '@/lib/catalogue-filters';
import { pageWindow } from '@/lib/search-filters';
import {
  compareHref,
  MAX_COMPARE_CARS,
  parseCompareTray,
  toggleCompareTray,
  type CompareTrayEntry,
} from '@/lib/car-actions';
import { resolveSpecLabel, specLabel, type SpecKind } from '@/lib/spec-labels';

export type { CatalogueItem };

export type CompletenessMap = Record<string, { filled: number; total: number }>;

/** The count line's form per plural category. Each form is its own message key, so
 *  the message files stay plain text; Intl.PluralRules picks the category for the
 *  locale, which is why Arabic has zero, one and two and English does not. */
const COUNT_FORM = {
  zero: 'countZero',
  one: 'countOne',
  two: 'countTwo',
  few: 'countFew',
  many: 'countMany',
  other: 'count',
} as const;

type Props = {
  locale: string;
  items: CatalogueItem[];
  /** How many rows the whole filtered set holds, from the API. */
  total: number;
  /** The values the controls offer, from the catalogue itself. */
  facets: Facets;
  /** The state the URL asked for, already parsed and resolved. */
  filters: CatalogueFilters;
  /** True when the URL named a brand this catalogue cannot name. */
  unresolvedMake: boolean;
  /** Whether the record allows the catalogue's pictures (order 027). The page
   *  decides it from the database and hands the grid the decision, never the record. */
  displayed: boolean;
  completeness?: CompletenessMap;
};

/** The power slider's ceiling is `powerSliderCeiling(filters.minPower, facets.maxPower)`,
 *  computed where the slider renders: the label under the rail reads the same
 *  number, so a slider that moves cannot disagree with the text beside it,
 *  and a minimum past the usual ceiling stays reachable instead of pinned. */

const CATEGORY_TABS = ['all', 'sports', 'suv', 'electric', 'luxury', 'sporty', 'hybrid'] as const;

/** The catalogue: a filter rail, category tabs, a sorted grid and pagination.
 *
 *  Nothing here filters a list. The URL is the state: a filter is a link or a form
 *  field, a change navigates, and the server answers with one page of the rows that
 *  matched. What stays in this component is what changes only what the page looks
 *  like: the rail's open panel, the "show more" brand list and the box that narrows
 *  that list. */
export function CarsBrowser({
  locale,
  items,
  total,
  facets,
  filters,
  unresolvedMake,
  displayed,
}: Props) {
  const t = useTranslations('cars');
  const search = useTranslations('search');
  const ui = useTranslations('ui');
  const states = useTranslations('states');
  const router = useRouter();

  /* UI-only state: none of it changes which cars come back. */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [makesOpen, setMakesOpen] = useState(false);
  const [brandQ, setBrandQ] = useState('');
  const [power, setPower] = useState(filters.minPower);
  /* The URL is the state: Back/forward or a shared link must move the slider
     too, not leave it showing the previous visit's value. */
  useEffect(() => setPower(filters.minPower), [filters.minPower]);
  const [gearsOpen, setGearsOpen] = useState(false);

  /* Compare tray (design 10): selection survives paging/filtering within
     the session only — no account, no tracking, labels are what the card
     showed. Starts empty so SSR and first paint agree; storage is read
     after mount. The favorites half of design 10 stays undrawn until a
     real favorites API exists. */
  const [tray, setTray] = useState<CompareTrayEntry[]>([]);
  useEffect(() => {
    /* Re-read on mount, Back/forward restore (pageshow) and refocus: the
       tray is shared with the other surface, and a page restored with its
       old state must not write that stale selection over a newer one. */
    const readTray = () => {
      try {
        setTray(parseCompareTray(window.sessionStorage.getItem('vision:compare-tray')));
      } catch {
        /* storage unavailable: the tray still works for this page */
      }
    };
    readTray();
    window.addEventListener('pageshow', readTray);
    window.addEventListener('focus', readTray);
    return () => {
      window.removeEventListener('pageshow', readTray);
      window.removeEventListener('focus', readTray);
    };
  }, []);
  const updateTray = (updater: (current: CompareTrayEntry[]) => CompareTrayEntry[]) => {
    let current = tray;
    try {
      current = parseCompareTray(window.sessionStorage.getItem('vision:compare-tray'));
    } catch {
      /* storage unavailable: fall back to this page's state */
    }
    const next = updater(current);
    setTray(next);
    try {
      window.sessionStorage.setItem('vision:compare-tray', JSON.stringify(next));
    } catch {
      /* as above */
    }
  };

  const pages = Math.max(1, Math.ceil(total / CATALOGUE_PAGE_SIZE));
  const current = Math.min(filters.page, pages);
  const maxPower = powerSliderCeiling(filters.minPower, facets.maxPower);

  /* The badge counts every filter the URL carries, not a subset of them. */
  const activeFilters =
    [
      filters.q,
      filters.make,
      filters.model,
      ...filters.bodyLike,
      ...filters.fuelAny,
      ...filters.transmissionAny,
      ...filters.drivetrainAny,
    ].filter(Boolean).length +
    (filters.minSeats > 0 ? 1 : 0) +
    (filters.doors > 0 ? 1 : 0) +
    (filters.category ? 1 : 0) +
    (filters.yearFrom ? 1 : 0) +
    (filters.yearTo ? 1 : 0) +
    (filters.minPower > 0 ? 1 : 0);

  const makes = useMemo(
    () => [...facets.makes].sort((a, b) => a.name.localeCompare(b.name)),
    [facets.makes],
  );
  const years = useMemo(() => [...facets.years].sort((a, b) => b - a), [facets.years]);
  /* Search first, then collapse: slicing before filtering hid every brand
     past the first six from the brand search box. Collapsed, the chosen
     brand stays on screen past the first six, by the gearbox rule: a
     selection from a shared link must show as chosen somewhere in the rail. */
  const matchingMakes = makes.filter((make) =>
    make.name.toLowerCase().includes(brandQ.trim().toLowerCase()),
  );
  const shownMakes = brandQ.trim() ? matchingMakes : visibleMakes(makes, filters.make, makesOpen);
  /* Design 2.8: the model filter follows the chosen make. A model slug is
     unique only inside its brand, so models of other brands are never
     offered here, and changing the make clears the model below. */
  const makeModels = filters.make
    ? facets.models
        .filter((model) => model.makeSlug === filters.make)
        .sort((a, b) => a.name.localeCompare(b.name))
    : [];

  /* The search keeps every filter it is not changing, and drops the page: the
     result set it produced no longer exists. */
  const searchParams = toCatalogueParams({ ...filters, q: '', page: 1 });
  /* The count line, in the form this locale uses for this number: Arabic says
     "لا سيارات", "سيارة واحدة" and "سيارتان" without a numeral, English always
     shows it. Each form is a message of its own, so nothing here is text. */
  const countForm = COUNT_FORM[new Intl.PluralRules(locale).select(total)];
  const countLine =
    countForm === 'countZero'
      ? t('countZero')
      : countForm === 'countOne'
        ? t('countOne')
        : countForm === 'countTwo'
          ? t('countTwo')
          : countForm === 'countFew'
            ? t('countFew', { count: total })
            : countForm === 'countMany'
              ? t('countMany', { count: total })
              : t('count', { count: total });

  const go = (next: CatalogueFilters) => router.push(catalogueHref(locale, next));
  /* A value in the URL is whatever the visitor wrote; the option the page offers is
     the folded one (the facets answer is lowercase). The comparison folds case, so
     an old link still shows its choice as chosen, and a click removes it instead of
     adding a second spelling. The URL itself is never rewritten: only this
     comparison folds. */
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const chosen = (values: string[], value: string) => values.some((item) => same(item, value));
  const toggle = (values: string[], value: string): string[] =>
    chosen(values, value) ? values.filter((item) => !same(item, value)) : [...values, value];
  /* Filter values are the record's own words ("petrol", "fwd"); the rail
     prints the site's approved label for them, the way the cards and the
     car page already do. The value sent in the URL never changes, and a
     value with no approved label prints itself. */
  const specText = (kind: SpecKind, value: string) =>
    resolveSpecLabel(specLabel(kind, value, locale === 'ar' ? 'ar' : 'en'), ui)?.text ?? value;
  const asked = hasActiveFilters(filters) || unresolvedMake;
  /* Every group offers its facet's values plus any chosen value the facet no
     longer lists, and renders while either exists: an active filter keeps
     its control on screen to unchoose it from, and a group with nothing to
     offer and nothing chosen renders no empty heading. The search page
     already keeps an asked-for value visible the same way. */
  const fuelOptions = withSelectedValues(facets.fuels, filters.fuelAny, same);
  const transmissionOptions = withSelectedValues(
    facets.transmissions,
    filters.transmissionAny,
    same,
  );
  const gearboxes = visibleGearboxes(transmissionOptions, filters.transmissionAny, gearsOpen);
  const drivetrainOptions = withSelectedValues(facets.drivetrains, filters.drivetrainAny, same);
  const seatOptions = withSelectedValues(
    facets.seats,
    filters.minSeats > 0 ? [filters.minSeats] : [],
  ).sort((a, b) => a - b);
  const doorOptions = withSelectedValues(
    facets.doors,
    filters.doors > 0 ? [filters.doors] : [],
  ).sort((a, b) => a - b);
  /* A model the chosen make's list does not carry — a stale link, or a model
     asked for without a make — still shows as the chosen entry, named from
     the facets when they know it and by its slug when they do not. */
  const modelOptions =
    filters.model && !makeModels.some((model) => model.slug === filters.model)
      ? [
          ...makeModels,
          {
            slug: filters.model,
            name:
              facets.models.find((model) => model.slug === filters.model)?.name ?? filters.model,
            makeSlug: filters.make,
            makeName: '',
          },
        ]
      : makeModels;

  /* Brand strip and body tiles, from the facets the page already loaded:
     makes ranked by how many of their models the catalogue carries, body
     values the filter itself can answer. Text tiles only — no invented
     logos and no category photograph of a car that is not that category. */
  const modelCountByMake = new Map<string, number>();
  for (const model of facets.models)
    modelCountByMake.set(model.makeSlug, (modelCountByMake.get(model.makeSlug) ?? 0) + 1);
  const stripMakes = [...makes]
    .sort(
      (a, b) =>
        (modelCountByMake.get(b.slug) ?? 0) - (modelCountByMake.get(a.slug) ?? 0) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 9);
  const bodyTiles = (facets.bodies.length ? facets.bodies : [...BODY_CHIP_KEYS]).slice(0, 6);
  /* Quick chips name cars the catalogue really carries: the reference's
     examples when they exist here, otherwise the first models of the
     widest makes. SUV/electric are the category filter's own values. */
  const quickModels = (() => {
    const wanted = ['BMW M4', 'Tesla Model 3', 'Toyota Land Cruiser'];
    const found = wanted
      .map((name) =>
        facets.models.find(
          (model) => `${model.makeName} ${model.name}`.toLowerCase() === name.toLowerCase(),
        ),
      )
      .filter(Boolean) as typeof facets.models;
    if (found.length >= 2) return found.slice(0, 3);
    const seen = new Set<string>();
    const picked: typeof facets.models = [];
    for (const make of stripMakes) {
      const model = facets.models.find((m) => m.makeSlug === make.slug);
      if (model && !seen.has(model.makeSlug)) {
        seen.add(model.makeSlug);
        picked.push(model);
      }
      if (picked.length >= 3) break;
    }
    return picked;
  })();

  return (
    <>
      <div className="cat-top">
        <form
          className="cat-search cat-searchbar"
          action={`/${locale}/cars`}
          method="get"
          role="search"
        >
          {[...searchParams.entries()].map(([name, value], index) => (
            <input key={`${name}-${index}`} type="hidden" name={name} value={value} />
          ))}
          <label className="cat-searchbar-field">
            <span className="sr-only">{ui('searchLabel')}</span>
            {/* Instant suggestions from the facets already loaded for the
                filters (design 11): real makes and make+model names only,
                no extra request and no invented entries. The API's own
                64-character limit for `q` is preserved. */}
            <SearchAutocomplete
              id="vision-catalogue-search"
              name="q"
              defaultValue={filters.q}
              placeholder={ui('searchPlaceholder')}
              maxLength={64}
              dir="auto"
              suggestions={[
                ...facets.makes.map((make) => ({
                  value: make.name,
                  label: make.name,
                  group: 'make' as const,
                  detail: t('makeModels', {
                    count: facets.models.filter((model) => model.makeSlug === make.slug).length,
                  }),
                })),
                ...facets.models.map((model) => ({
                  value: `${model.makeName} ${model.name}`,
                  label: `${model.makeName} ${model.name}`,
                  group: 'model' as const,
                  detail: model.makeName,
                })),
              ]}
              viewAllLabel={ui('searchViewAll')}
              viewAllHref={`/${locale}/cars`}
              makeLabel={ui('searchMake')}
              modelLabel={ui('searchModel')}
              recentLabel={ui('recentSearches')}
              clearLabel={ui('clearRecentSearches')}
              clearInputLabel={ui('clearSearchInput')}
              removeRecentLabel={ui('removeRecentSearch')}
              keyboardHintsLabel={ui('searchKeyboardHints')}
              noSuggestionsLabel={ui('searchNoSuggestions')}
            />
          </label>
          <button type="submit" className="btn primary cat-search-go">
            {ui('search')}
          </button>
        </form>
        <div className="cat-top-right">
          <p className="cat-showing" role="status" aria-live="polite" aria-atomic="true">
            {countLine}
          </p>
          <label className="cat-sort">
            <span>{ui('sortLabel')}</span>
            <select
              value={LABEL_FOR_SORT[filters.sort]}
              onChange={(event) =>
                go(
                  withFilter(filters, {
                    sort: SORT_FOR_LABEL[event.target.value as CatalogueSortLabel],
                  }),
                )
              }
            >
              <option value="featured">{ui('sortDefault')}</option>
              <option value="power">{ui('sortPower')}</option>
              <option value="year">{ui('sortYearNew')}</option>
              <option value="yearOld">{ui('sortYearOld')}</option>
              <option value="lightest">{ui('sortLightest')}</option>
            </select>
          </label>
        </div>
      </div>

      <nav className="cat-quick" aria-label={t('quickSearch')}>
        {quickModels.map((model) => (
          <Link
            key={`${model.makeSlug}:${model.slug}`}
            href={catalogueHref(
              locale,
              withFilter(filters, { q: `${model.makeName} ${model.name}`, make: '', model: '' }),
            )}
          >
            <bdi>
              {model.makeName} {model.name}
            </bdi>
          </Link>
        ))}
        <Link
          href={catalogueHref(locale, withFilter(filters, { category: 'suv' }))}
          aria-current={filters.category === 'suv' ? 'page' : undefined}
        >
          <bdi>{t('cats.suv')}</bdi>
        </Link>
        <Link
          href={catalogueHref(locale, withFilter(filters, { category: 'electric' }))}
          aria-current={filters.category === 'electric' ? 'page' : undefined}
        >
          {t('cats.electric')}
        </Link>
      </nav>

      {stripMakes.length ? (
        <section className="cat-strip" aria-labelledby="cat-strip-makes">
          <div className="cat-strip-head">
            <h2 id="cat-strip-makes">{t('browseMake')}</h2>
            <Link href={`/${locale}/cars#cat-filters`}>{ui('searchViewAll')}</Link>
          </div>
          <ul className="cat-brand-tiles">
            {stripMakes.map((make) => (
              <li key={make.slug}>
                <Link
                  href={catalogueHref(
                    locale,
                    withFilter(filters, {
                      make: filters.make === make.slug ? '' : make.slug,
                      model: '',
                    }),
                  )}
                  aria-current={filters.make === make.slug ? 'true' : undefined}
                  className={filters.make === make.slug ? 'on' : undefined}
                >
                  <b dir="auto">{make.name}</b>
                  <small>{t('makeModels', { count: modelCountByMake.get(make.slug) ?? 0 })}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {bodyTiles.length ? (
        <section className="cat-strip" aria-labelledby="cat-strip-bodies">
          <div className="cat-strip-head">
            <h2 id="cat-strip-bodies">{t('browseBody')}</h2>
            <Link href={`/${locale}/cars#cat-filters`}>{ui('searchViewAll')}</Link>
          </div>
          <ul className="cat-body-tiles">
            {bodyTiles.map((body) => (
              <li key={body}>
                <Link
                  href={catalogueHref(
                    locale,
                    withFilter(filters, { bodyLike: toggle(filters.bodyLike, body) }),
                  )}
                  aria-current={chosen(filters.bodyLike, body) ? 'true' : undefined}
                  className={chosen(filters.bodyLike, body) ? 'on' : undefined}
                >
                  <svg
                    className="ico"
                    viewBox="0 0 24 24"
                    width="22"
                    height="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M3 15l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5M4 15h16v4H4zM7 19v2M17 19v2" />
                  </svg>
                  <b>
                    <bdi>{specText('body', body)}</bdi>
                  </b>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className={`cat${filtersOpen ? ' filters-open' : ''}`}>
        <button
          type="button"
          className="cat-filter-toggle"
          aria-expanded={filtersOpen}
          aria-controls="cat-filters"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <span>{ui('filtersTitle')}</span>
          {activeFilters > 0 ? <b className="cat-filter-count">{activeFilters}</b> : null}
        </button>
        <aside className="cat-rail" id="cat-filters" aria-label={t('title')}>
          <div className="cat-rail-head">
            <h2>{ui('filtersTitle')}</h2>
            <Link className="cat-reset" href={`/${locale}/cars`}>
              {ui('clearFilters')}
            </Link>
          </div>

          <nav className="cat-group" aria-label={t('make')}>
            <h3>{t('make')}</h3>
            <label className="cat-brandsearch">
              <input
                type="search"
                value={brandQ}
                onChange={(event) => setBrandQ(event.target.value)}
                placeholder={t('brandSearch')}
                aria-label={t('brandSearch')}
                dir="auto"
              />
            </label>
            <ul className="cat-check2">
              {shownMakes.map((make) => (
                <li key={make.slug}>
                  <Link
                    className={filters.make === make.slug ? 'on' : ''}
                    aria-current={filters.make === make.slug ? 'true' : undefined}
                    href={catalogueHref(
                      locale,
                      withFilter(filters, {
                        make: filters.make === make.slug ? '' : make.slug,
                        model: '',
                      }),
                    )}
                  >
                    <span className="cat-box" aria-hidden="true" />
                    {make.name}
                  </Link>
                </li>
              ))}
            </ul>
            {brandQ.trim() && matchingMakes.length === 0 ? (
              <p className="cat-note" role="status">
                {t('brandNoMatch')}
              </p>
            ) : null}
            {makes.length > 6 && !brandQ.trim() ? (
              <button
                type="button"
                className="cat-more"
                aria-expanded={makesOpen}
                onClick={() => setMakesOpen((v) => !v)}
              >
                {makesOpen ? ui('showLess') : ui('showMore')}
              </button>
            ) : null}
          </nav>

          {modelOptions.length > 0 ? (
            <nav className="cat-group" aria-label={search('modelLabel')}>
              <h3>{search('modelLabel')}</h3>
              <ul className="cat-check2">
                {modelOptions.map((model) => (
                  <li key={`${model.makeSlug}:${model.slug}`}>
                    <Link
                      className={filters.model === model.slug ? 'on' : ''}
                      aria-current={filters.model === model.slug ? 'true' : undefined}
                      href={catalogueHref(
                        locale,
                        withFilter(filters, {
                          model: filters.model === model.slug ? '' : model.slug,
                        }),
                      )}
                    >
                      <span className="cat-box" aria-hidden="true" />
                      {model.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          <div className="cat-group">
            <h3>{ui('searchBody')}</h3>
            <ul className="cat-check2">
              {BODY_CHIP_KEYS.map((key) => (
                <li key={key}>
                  <Link
                    className={chosen(filters.bodyLike, key) ? 'on' : ''}
                    aria-current={chosen(filters.bodyLike, key) ? 'true' : undefined}
                    href={catalogueHref(
                      locale,
                      withFilter(filters, { bodyLike: toggle(filters.bodyLike, key) }),
                    )}
                  >
                    <span className="cat-box" aria-hidden="true" />
                    <span>{bodyChipText(bodyChipLabel(key, ui))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="cat-group">
            <h3>{t('yearTitle')}</h3>
            <div className="cat-years">
              <select
                value={filters.yearFrom}
                onChange={(event) => go(withFilter(filters, { yearFrom: event.target.value }))}
                aria-label={t('yearFrom')}
              >
                <option value="">{t('yearFrom')}</option>
                {/* A year the URL asked for stays visible even when the facets
                    no longer list it, so the control matches the results. */}
                {filters.yearFrom && !years.includes(Number(filters.yearFrom)) ? (
                  <option value={filters.yearFrom}>{filters.yearFrom}</option>
                ) : null}
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
              <span>{t('yearTo')}</span>
              <select
                value={filters.yearTo}
                onChange={(event) => go(withFilter(filters, { yearTo: event.target.value }))}
                aria-label={t('yearTo')}
              >
                <option value="">{t('yearTo')}</option>
                {/* A year the URL asked for stays visible even when the facets
                    no longer list it, so the control matches the results. */}
                {filters.yearTo && !years.includes(Number(filters.yearTo)) ? (
                  <option value={filters.yearTo}>{filters.yearTo}</option>
                ) : null}
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {fuelOptions.length > 0 ? (
            <div className="cat-group">
              <h3>{t('fuelTitle')}</h3>
              <ul className="cat-check2">
                {fuelOptions.map((fuel) => (
                  <li key={fuel}>
                    <Link
                      className={chosen(filters.fuelAny, fuel) ? 'on' : ''}
                      aria-current={chosen(filters.fuelAny, fuel) ? 'true' : undefined}
                      href={catalogueHref(
                        locale,
                        withFilter(filters, { fuelAny: toggle(filters.fuelAny, fuel) }),
                      )}
                    >
                      <span className="cat-box" aria-hidden="true" />
                      <span>
                        <bdi>{specText('fuel', fuel)}</bdi>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {transmissionOptions.length > 0 ? (
            <div className="cat-group">
              <h3>{t('transTitle')}</h3>
              <ul className="cat-check2">
                {gearboxes.map((gear) => (
                  <li key={gear}>
                    <Link
                      className={chosen(filters.transmissionAny, gear) ? 'on' : ''}
                      aria-current={chosen(filters.transmissionAny, gear) ? 'true' : undefined}
                      href={catalogueHref(
                        locale,
                        withFilter(filters, {
                          transmissionAny: toggle(filters.transmissionAny, gear),
                        }),
                      )}
                    >
                      <span className="cat-box" aria-hidden="true" />
                      <span>
                        <bdi>{specText('transmission', gear)}</bdi>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {transmissionOptions.length > GEARBOX_VISIBLE ? (
                <button
                  type="button"
                  className="cat-more"
                  aria-expanded={gearsOpen}
                  onClick={() => setGearsOpen((v) => !v)}
                >
                  {gearsOpen ? ui('showLess') : ui('showMore')}
                </button>
              ) : null}
            </div>
          ) : null}

          {drivetrainOptions.length > 0 ? (
            <div className="cat-group">
              <h3>{search('drivetrainLabel')}</h3>
              <ul className="cat-check2">
                {drivetrainOptions.map((drive) => (
                  <li key={drive}>
                    <Link
                      className={chosen(filters.drivetrainAny, drive) ? 'on' : ''}
                      aria-current={chosen(filters.drivetrainAny, drive) ? 'true' : undefined}
                      href={catalogueHref(
                        locale,
                        withFilter(filters, {
                          drivetrainAny: toggle(filters.drivetrainAny, drive),
                        }),
                      )}
                    >
                      <span className="cat-box" aria-hidden="true" />
                      <span>
                        <bdi>{specText('drive', drive)}</bdi>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {seatOptions.length > 0 ? (
            <div className="cat-group">
              <h3>{search('seatsLabel')}</h3>
              <ul className="cat-check2">
                {seatOptions.map((n) => (
                  <li key={n}>
                    <Link
                      className={filters.minSeats === n ? 'on' : ''}
                      aria-current={filters.minSeats === n ? 'true' : undefined}
                      href={catalogueHref(
                        locale,
                        withFilter(filters, { minSeats: filters.minSeats === n ? 0 : n }),
                      )}
                    >
                      <span className="cat-box" aria-hidden="true" />
                      <span dir="ltr">{n}+</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {doorOptions.length > 0 ? (
            <div className="cat-group">
              <h3>{search('doorsLabel')}</h3>
              <ul className="cat-check2">
                {doorOptions.map((n) => (
                  <li key={n}>
                    <Link
                      className={filters.doors === n ? 'on' : ''}
                      aria-current={filters.doors === n ? 'true' : undefined}
                      href={catalogueHref(
                        locale,
                        withFilter(filters, { doors: filters.doors === n ? 0 : n }),
                      )}
                    >
                      <span className="cat-box" aria-hidden="true" />
                      <span dir="ltr">{n}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="cat-group">
            <h3>{t('powerTitle')}</h3>
            <input
              className="cat-range"
              type="range"
              min={0}
              max={maxPower}
              step={10}
              value={power}
              onChange={(event) => setPower(Number(event.target.value))}
              /* Commit only a changed value: a click on the thumb, or
                 tabbing through the slider, used to navigate to the same
                 address and reload the page. Blur commits too, for a drag
                 released outside the rail. */
              onPointerUp={(event) => {
                const next = Number(event.currentTarget.value);
                if (next !== filters.minPower) go(withFilter(filters, { minPower: next }));
              }}
              /* Arrow keys adjust without navigating on every press
                 (which reloaded the page and dropped focus); Enter or
                 blur commits the chosen value. */
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                const next = Number(event.currentTarget.value);
                if (next !== filters.minPower) go(withFilter(filters, { minPower: next }));
              }}
              onBlur={(event) => {
                const next = Number(event.currentTarget.value);
                if (next !== filters.minPower) go(withFilter(filters, { minPower: next }));
              }}
              aria-label={t('powerTitle')}
            />
            <p className="cat-range-ends" dir="ltr">
              <span>{power === 0 ? `0 ${ui('unitHp')}` : `${power}+ ${ui('unitHp')}`}</span>
              <span>
                {maxPower} {ui('unitHp')}
              </span>
            </p>
          </div>

          <button
            type="button"
            className="btn primary cat-apply"
            onClick={() => setFiltersOpen(false)}
          >
            {t('apply')}
          </button>

          {/* The coverage note names the whole catalogue, so it only prints
              when nothing is filtered: `total` is the filtered count, and
              calling a filtered count the catalogue's coverage is false. */}
          {!asked ? <p className="cat-note">{ui('coverageNote', { count: total })}</p> : null}
        </aside>

        <div className="cat-main">
          {activeFilters > 0 ? (
            <div className="cat-active-chips" aria-label={ui('filtersTitle')}>
              {[
                ...(filters.q ? [{ key: 'q', label: filters.q, patch: { q: '' } }] : []),
                ...(filters.make
                  ? [
                      {
                        key: 'make',
                        label: makes.find((m) => m.slug === filters.make)?.name ?? filters.make,
                        patch: { make: '', model: '' },
                      },
                    ]
                  : []),
                ...(filters.model
                  ? [
                      {
                        key: 'model',
                        label:
                          modelOptions.find((m) => m.slug === filters.model)?.name ?? filters.model,
                        patch: { model: '' },
                      },
                    ]
                  : []),
                ...(filters.category
                  ? [
                      {
                        key: 'category',
                        label: t(`cats.${filters.category}` as 'cats.all'),
                        patch: { category: '' as const },
                      },
                    ]
                  : []),
                ...filters.bodyLike.map((v) => ({
                  key: `body-${v}`,
                  label: (BODY_CHIP_KEYS as readonly string[]).includes(v.toLowerCase())
                    ? bodyChipText(bodyChipLabel(v.toLowerCase() as BodyChipKey, ui))
                    : specText('body', v),
                  patch: { bodyLike: toggle(filters.bodyLike, v) },
                })),
                ...filters.fuelAny.map((v) => ({
                  key: `fuel-${v}`,
                  label: specText('fuel', v),
                  patch: { fuelAny: toggle(filters.fuelAny, v) },
                })),
                ...filters.transmissionAny.map((v) => ({
                  key: `trans-${v}`,
                  label: specText('transmission', v),
                  patch: { transmissionAny: toggle(filters.transmissionAny, v) },
                })),
                ...filters.drivetrainAny.map((v) => ({
                  key: `drive-${v}`,
                  label: specText('drive', v),
                  patch: { drivetrainAny: toggle(filters.drivetrainAny, v) },
                })),
                ...(filters.minSeats > 0
                  ? [
                      {
                        key: 'seats',
                        label: `${search('seatsLabel')} ${filters.minSeats}+`,
                        patch: { minSeats: 0 },
                      },
                    ]
                  : []),
                ...(filters.doors > 0
                  ? [
                      {
                        key: 'doors',
                        label: `${search('doorsLabel')} ${filters.doors}`,
                        patch: { doors: 0 },
                      },
                    ]
                  : []),
                ...(filters.yearFrom
                  ? [
                      {
                        key: 'yf',
                        label: `${search('yearFrom')} ${filters.yearFrom}`,
                        patch: { yearFrom: '' },
                      },
                    ]
                  : []),
                ...(filters.yearTo
                  ? [
                      {
                        key: 'yt',
                        label: `${search('yearTo')} ${filters.yearTo}`,
                        patch: { yearTo: '' },
                      },
                    ]
                  : []),
                ...(filters.minPower > 0
                  ? [
                      {
                        key: 'power',
                        label: `${filters.minPower}+ ${ui('unitHp')}`,
                        patch: { minPower: 0 },
                      },
                    ]
                  : []),
              ].map((chip) => (
                <Link
                  key={chip.key}
                  className="cat-chip"
                  href={catalogueHref(locale, withFilter(filters, chip.patch))}
                  aria-label={`${ui('clearFilters')}: ${chip.label}`}
                >
                  <bdi>{chip.label}</bdi> <span aria-hidden="true">×</span>
                </Link>
              ))}
              <Link className="cat-chip cat-chip-clear" href={`/${locale}/cars`}>
                {ui('clearFilters')}
              </Link>
            </div>
          ) : null}
          <div className="tabs cat-tabs" aria-label={t('title')}>
            {CATEGORY_TABS.map((key) => (
              <Link
                key={key}
                aria-current={
                  filters.category === key || (key === 'all' && !filters.category)
                    ? 'page'
                    : undefined
                }
                className="tab"
                href={catalogueHref(
                  locale,
                  withFilter(filters, { category: key === 'all' ? '' : key }),
                )}
              >
                {t(`cats.${key}` as 'cats.all')}
              </Link>
            ))}
          </div>

          {items.length === 0 ? (
            asked ? (
              <StateBlock
                kind="search"
                title={states('noResultsTitle')}
                body={states('noResultsBody')}
                actions={
                  <Link className="btn ghost" href={`/${locale}/cars`}>
                    {states('clearFilters')}
                  </Link>
                }
              />
            ) : (
              <StateBlock
                kind="empty"
                title={states('emptyCarsTitle')}
                body={states('emptyCarsBody')}
              />
            )
          ) : (
            <>
              <ul className="vehgrid cat-grid">
                {items.map((item, index) => {
                  const selected = tray.some((entry) => entry.id === item.id);
                  return (
                    <VehicleCard
                      key={item.id}
                      locale={locale}
                      item={item}
                      displayed={displayed}
                      priority={index === 0}
                      compare={{
                        selected,
                        disabled: !selected && tray.length >= MAX_COMPARE_CARS,
                        onToggle: () =>
                          updateTray((current) =>
                            toggleCompareTray(current, {
                              id: item.id,
                              label: [item.year, item.make, item.model, item.trim]
                                .filter(Boolean)
                                .join(' '),
                              ...(item.photo?.src ? { photo: item.photo.src } : {}),
                            }),
                          ),
                      }}
                    />
                  );
                })}
              </ul>
              {items.some((item) => item.photo) ? (
                <p className="grid-note">{ui('illustrative')}</p>
              ) : null}
            </>
          )}

          {tray.length ? (
            <section className="catalogue-compare-tray" aria-labelledby="catalogue-compare-title">
              <div>
                <h2 id="catalogue-compare-title">
                  {t('compareTrayTitle')} ({tray.length}/{MAX_COMPARE_CARS})
                </h2>
                <ul className="catalogue-compare-chips">
                  {tray.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        className="catalogue-compare-chip"
                        aria-label={`${t('compareRemove')}: ${entry.label}`}
                        onClick={() => updateTray((current) => toggleCompareTray(current, entry))}
                      >
                        {entry.photo ? (
                          <img
                            className="catalogue-compare-thumb"
                            src={entry.photo}
                            alt=""
                            width={44}
                            height={28}
                            loading="lazy"
                          />
                        ) : null}
                        <bdi>{entry.label}</bdi>
                        <span aria-hidden="true">×</span>
                      </button>
                    </li>
                  ))}
                  {/* Design 10's empty slots: the tray shows its full
                      capacity, each empty slot a way back to the list. */}
                  {Array.from({ length: MAX_COMPARE_CARS - tray.length }, (_, i) => (
                    <li key={`empty-${i}`}>
                      <Link className="catalogue-compare-chip" href={`/${locale}/cars`}>
                        {t('compareAddCar')}
                      </Link>
                    </li>
                  ))}
                </ul>
                {tray.length < 2 ? <p>{t('compareNeedTwo')}</p> : null}
                {tray.length >= MAX_COMPARE_CARS ? <p>{t('compareFull')}</p> : null}
              </div>
              <div className="garage-actions">
                <button type="button" className="btn ghost" onClick={() => updateTray(() => [])}>
                  {t('compareClear')}
                </button>
                {tray.length >= 2 ? (
                  <Link
                    className="btn primary"
                    href={compareHref(
                      locale,
                      tray.map((entry) => entry.id),
                    )}
                  >
                    {t('compareNow')}
                  </Link>
                ) : (
                  <button type="button" className="btn primary" disabled>
                    {t('compareNow')}
                  </button>
                )}
              </div>
            </section>
          ) : null}

          {pages > 1 ? (
            <nav className="pager" aria-label={ui('pageLabel')}>
              {current > 1 ? (
                <Link className="pager-step" href={cataloguePageHref(locale, filters, current - 1)}>
                  {ui('prevPage')}
                </Link>
              ) : (
                <button type="button" className="pager-step" disabled>
                  {ui('prevPage')}
                </button>
              )}
              {pageWindow(current, pages).map((number, index) =>
                number === 0 ? (
                  <span key={`gap-${index}`} className="pager-gap" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <Link
                    key={number}
                    className="pager-num"
                    aria-current={number === current ? 'page' : undefined}
                    href={cataloguePageHref(locale, filters, number)}
                  >
                    {number}
                  </Link>
                ),
              )}
              {current < pages ? (
                <Link className="pager-step" href={cataloguePageHref(locale, filters, current + 1)}>
                  {ui('nextPage')}
                </Link>
              ) : (
                <button type="button" className="pager-step" disabled>
                  {ui('nextPage')}
                </button>
              )}
            </nav>
          ) : null}
        </div>
      </div>
    </>
  );
}

export default CarsBrowser;

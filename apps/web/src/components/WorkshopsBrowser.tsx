'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { StateBlock } from '@/components/StateBlock';
import { foldSearchText } from '@/lib/search-fold';
import {
  BRANDS,
  PAGE_SIZE,
  PRESENT_SERVICES,
  SERVICE_CATEGORIES,
  citiesOf,
  phoneHref,
  placeLabel,
  placeSearchTerms,
  type Workshop,
} from '@/lib/workshops';
import {
  EMPTY_WORKSHOP_FILTERS,
  WORKSHOP_QUERY_MAX,
  canonicalWorkshopPageQuery,
  parseWorkshopSearch,
  workshopFiltersQuery,
  type InvalidWorkshopFilter,
  type ParsedWorkshopFilters,
  type WorkshopFilters,
} from '@/lib/workshop-filters';

/**
 * The workshops directory: the reference's frame around the collected rows.
 *
 * Every control filters the real list and the count is the number of rows that
 * pass, so nothing on the page can claim a workshop that is not in the data.
 * The collection carries no rating, no review count, no distance and no
 * photograph, so the card draws none of them and the rail offers only the
 * service categories some row actually carries.
 */
/** The pages worth a button: the ends, and a window around the current one. */
function pageWindow(current: number, pages: number): number[] {
  const wanted = new Set([1, pages, current - 1, current, current + 1]);
  return [...wanted].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
}

/**
 * Rewrite a non-canonical `page` parameter in place (`page=1`, `page=002`,
 * `page=-3`, a page past the ceiling) to the spelling the server redirects
 * to. replaceState, never push: normalizing the address is not a step the
 * visitor took, so it must not become a history entry the back button has
 * to cross, and every other parameter and the hash ride along untouched.
 */
function normalizeWorkshopPageInAddress() {
  const canonical = canonicalWorkshopPageQuery(window.location.search);
  if (canonical === null) return;
  const url = `${window.location.pathname}${canonical ? `?${canonical}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', url);
}

/** The service tags a card may draw: a category outside the taxonomy has
    no label in either language, so it is left off the card the same way
    the detail page leaves it off, instead of asking for a missing message. */
function knownServices(workshop: Workshop) {
  return workshop.services.filter((s) => SERVICE_CATEGORIES.includes(s));
}

function sameFilters(a: WorkshopFilters, b: WorkshopFilters): boolean {
  return (
    a.city === b.city &&
    a.brand === b.brand &&
    a.query === b.query &&
    a.page === b.page &&
    a.services.length === b.services.length &&
    a.services.every((s, i) => s === b.services[i])
  );
}

function sameInvalid(
  a: readonly InvalidWorkshopFilter[],
  b: readonly InvalidWorkshopFilter[],
): boolean {
  return (
    a.length === b.length &&
    a.every((entry, i) => entry.field === b[i].field && entry.value === b[i].value)
  );
}

export function WorkshopsBrowser({
  workshops,
  initial,
}: {
  workshops: Workshop[];
  /* Parsed on the server from the address, so a shared filtered link (and
     an unknown filter value in it) is in the first HTML, not after
     hydration. */
  initial: ParsedWorkshopFilters;
}) {
  const t = useTranslations('pages.workshops');
  const locale = useLocale();
  /* A country's name is a message, not a column: the rows carry the ISO code the
     source states, and the label beside it is written in the visitor's language.
     There is no country filter: the site publishes Egypt only (order 060 WP55), so
     a picker over a list of one country narrows nothing and offers a choice that
     does not exist. */
  const countryNames = useTranslations('country');
  const countryName = (code: string) => (countryNames.has(code) ? countryNames(code) : code);
  const [filters, setFilters] = useState<WorkshopFilters>(initial.filters);
  const [invalid, setInvalid] = useState<InvalidWorkshopFilter[]>(initial.invalid);
  const [mapNote, setMapNote] = useState(false);
  const { city, brand, query, services, page } = filters;

  const cities = useMemo(() => citiesOf(workshops), [workshops]);

  /* The filters live in the address: a filtered view can be shared, and
     back returns to the previous filter set. Discrete choices push a
     history entry; typing replaces it, so back is not one entry per
     keystroke. Native history, not the router — the rows are already here,
     and a router navigation would refetch the whole directory to narrow a
     list the browser holds. */
  const apply = (
    next: WorkshopFilters,
    mode: 'push' | 'replace' = 'push',
    nextInvalid: InvalidWorkshopFilter[] = invalid,
  ) => {
    /* Re-applying the state already shown — the current page's own button,
       reset over an untouched directory — is not a step: pushing it would
       leave a history entry the back button crosses without anything on
       screen changing. The address is still normalized, in place. */
    if (sameFilters(next, filters) && sameInvalid(nextInvalid, invalid)) {
      normalizeWorkshopPageInAddress();
      return;
    }
    setFilters(next);
    setInvalid(nextInvalid);
    /* Parameters the directory does not own (a tracking parameter on a
       shared link) and the hash survive a filter change; only the five
       filter parameters are rewritten, in their canonical spelling. */
    const params = new URLSearchParams(window.location.search);
    for (const key of ['q', 'city', 'brand', 'service', 'page']) params.delete(key);
    for (const [key, value] of new URLSearchParams(workshopFiltersQuery(next, nextInvalid))) {
      params.append(key, value);
    }
    const qs = params.toString();
    const url = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    if (mode === 'push') window.history.pushState(null, '', url);
    else window.history.replaceState(null, '', url);
  };

  /* The server already redirects a non-canonical page parameter, so this
     covers the addresses it never saw: a client-side arrival, a restored
     history entry, an entry written before this normalization existed. */
  useEffect(() => {
    normalizeWorkshopPageInAddress();
  }, []);

  useEffect(() => {
    const onPopState = () => {
      normalizeWorkshopPageInAddress();
      const parsed = parseWorkshopSearch(window.location.search, {
        services: SERVICE_CATEGORIES,
        cities,
        brands: BRANDS,
      });
      setFilters(parsed.filters);
      setInvalid(parsed.invalid);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [cities]);

  /* A known category no published row carries has no checkbox in the rail,
     so without this notice it would narrow the directory to nothing with
     no visible reason and no way back but editing the address. */
  const hiddenServices = services.filter((s) => !PRESENT_SERVICES.includes(s));

  const results = useMemo(() => {
    /* An unknown filter value matches nothing, by name, until reset: the
       alternative — dropping it and showing the whole directory — presents
       an unfiltered list as if the shared filter had applied. */
    if (invalid.length) return [];
    const q = foldSearchText(query);
    return workshops.filter((w) => {
      if (city && w.city !== city) return false;
      if (brand && w.brand !== brand) return false;
      if (services.length && !services.every((s) => w.services.includes(s))) return false;
      if (q) {
        const hay = [
          w.name,
          w.nameAr ?? '',
          w.brand,
          /* The operator is stated on the card's detail page («Toyota
             Egypt», «GB Ghabbour Auto»): searching it must find the
             workshops it runs, not only the brand they carry. */
          w.operator ?? '',
          ...placeSearchTerms(w.city),
          w.district ?? '',
          w.street ?? '',
          ...w.servicesStated,
          /* The placeholder promises searching by service: the known
             categories' translated names belong in the haystack, not
             only the raw English the rows stated. */
          ...w.services.map((service) => t(`service.${service}`)),
        ];
        const folded = foldSearchText(hay.join(' '));
        /* Every word, any order («القاهرة تويوتا» finds the Toyota
           workshop in Cairo), like community and parts search. */
        if (!q.split(/\s+/).every((word) => folded.includes(word))) return false;
      }
      return true;
    });
  }, [workshops, city, brand, query, services, invalid, t]);

  const pages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = results.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const reset = () => apply(EMPTY_WORKSHOP_FILTERS, 'push', []);

  return (
    <>
      {/* Named fields and a GET action, so the filter row still filters
          with no JavaScript: the server parses the same query string the
          browser writes. With JS the submit is intercepted as before. */}
      <form
        id="ws-filter-form"
        className="ws-filters"
        method="get"
        action={`/${locale}/workshops`}
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 1) apply({ ...filters, page: 1 });
        }}
      >
        <label className="ws-field">
          <span>{t('city')}</span>
          <select
            name="city"
            value={city}
            onChange={(e) =>
              /* Choosing a city answers an unknown one in the address:
                 keeping that invalid entry would match nothing on screen
                 while the written address (the chosen city first) parses
                 back to results on reload or share. */
              apply(
                { ...filters, city: e.target.value, page: 1 },
                'push',
                invalid.filter((entry) => entry.field !== 'city'),
              )
            }
          >
            <option value="">{t('anyCity')}</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {placeLabel(c, locale)}
              </option>
            ))}
          </select>
        </label>
        <label className="ws-field ws-field-sm">
          <span>{t('brand')}</span>
          <select
            name="brand"
            value={brand}
            onChange={(e) =>
              apply(
                { ...filters, brand: e.target.value, page: 1 },
                'push',
                invalid.filter((entry) => entry.field !== 'brand'),
              )
            }
          >
            <option value="">{t('anyBrand')}</option>
            {/* A row with no brand stated must not add a second empty
                option beside «any brand». */}
            {BRANDS.filter(Boolean).map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <label className="ws-search">
          <span className="sr-only">{t('search')}</span>
          <input
            type="search"
            name="q"
            value={query}
            maxLength={WORKSHOP_QUERY_MAX}
            onChange={(e) => apply({ ...filters, query: e.target.value, page: 1 }, 'replace')}
            placeholder={t('searchPlaceholder')}
          />
        </label>
        {hiddenServices.map((s) => (
          <input key={s} type="hidden" name="service" value={s} />
        ))}
        <button className="btn primary ws-go" type="submit">
          {t('searchButton')}
        </button>
        <p className="ws-count" aria-live="polite">
          <b dir="ltr">{results.length}</b> <span>{t('countLabel')}</span>
        </p>
        <button
          className="btn ghost ws-map"
          type="button"
          aria-expanded={mapNote}
          onClick={() => setMapNote((v) => !v)}
        >
          {t('viewOnMap')}
        </button>
      </form>
      {invalid.length || hiddenServices.length ? (
        <p className="ws-note" role="alert">
          {invalid.map((entry) => (
            <span key={`${entry.field}-${entry.value}`}>
              {t('invalidFilter', { value: entry.value })}{' '}
            </span>
          ))}
          {hiddenServices.map((s) => (
            <span key={s}>{t('serviceNoWorkshops', { value: t(`service.${s}`) })} </span>
          ))}
          <a
            className="ws-reset"
            href={`/${locale}/workshops`}
            onClick={(e) => {
              e.preventDefault();
              reset();
            }}
          >
            {t('reset')}
          </a>
        </p>
      ) : null}
      {mapNote ? (
        <ul className="ws-note">
          {visible
            .filter((w) => w.lat !== null && w.lng !== null)
            .map((w) => (
              <li key={w.id}>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${w.lat},${w.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {locale === 'ar' && w.nameAr ? w.nameAr : w.name} — {t('directions')}
                </a>
              </li>
            ))}
          {visible.every((w) => w.lat === null || w.lng === null) ? <li>{t('mapNote')}</li> : null}
        </ul>
      ) : null}

      <div className="ws-layout">
        <aside className="ws-rail" aria-label={t('railTitle')}>
          <div className="ws-rail-head">
            <h2>{t('railTitle')}</h2>
            <a
              className="ws-reset"
              href={`/${locale}/workshops`}
              onClick={(e) => {
                e.preventDefault();
                reset();
              }}
            >
              {t('reset')}
            </a>
          </div>
          <div className="ws-group" role="group" aria-labelledby="wsg-services">
            <h3 id="wsg-services">{t('groupServices')}</h3>
            {PRESENT_SERVICES.map((s) => (
              <label key={s} className="ws-check">
                <input
                  type="checkbox"
                  form="ws-filter-form"
                  name="service"
                  value={s}
                  checked={services.includes(s)}
                  onChange={() =>
                    apply({
                      ...filters,
                      services: services.includes(s)
                        ? services.filter((v) => v !== s)
                        : [...services, s],
                      page: 1,
                    })
                  }
                />
                <span>{t(`service.${s}`)}</span>
              </label>
            ))}
          </div>
          <p className="ws-note">{t('railNote')}</p>
        </aside>

        <div className="ws-results">
          {visible.length ? (
            <ul className="ws-grid">
              {visible.map((w) => (
                <li key={w.id}>
                  <article className="ws-card">
                    <div className="ws-card-body">
                      {w.brand ? (
                        <p className="ws-card-badge">
                          <span>{w.brand}</span>
                        </p>
                      ) : null}
                      <h3 dir="auto">{locale === 'ar' && w.nameAr ? w.nameAr : w.name}</h3>
                      <p className="ws-card-place" dir="auto">
                        {[
                          w.district,
                          placeLabel(w.city, locale),
                          w.countryCode ? countryName(w.countryCode) : '',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                      {w.street ? (
                        <p className="ws-card-place" dir="auto">
                          {w.street}
                        </p>
                      ) : null}
                      {knownServices(w).length ? (
                        <p className="ws-card-tags">
                          {knownServices(w).map((s) => (
                            <span key={s}>{t(`service.${s}`)}</span>
                          ))}
                        </p>
                      ) : null}
                      {w.hours ? (
                        <p className="ws-card-slot">{t('hours', { hours: w.hours })}</p>
                      ) : null}
                      {w.phone ? (
                        <p className="ws-card-slot">
                          {phoneHref(w.phone) ? (
                            <a href={phoneHref(w.phone) as string} dir="ltr">
                              {w.phone}
                            </a>
                          ) : (
                            <span dir="ltr">{w.phone}</span>
                          )}
                        </p>
                      ) : null}
                      <div className="ws-card-actions">
                        <Link className="btn primary" href={`/${locale}/workshops/${w.id}`}>
                          {t('viewProfile')}
                        </Link>
                        <a
                          className="btn ghost"
                          href={w.sourceUrl}
                          target="_blank"
                          rel="nofollow noopener noreferrer"
                        >
                          {t('viewSource')}
                        </a>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <div className="ws-empty">
              {workshops.length ? (
                /* A filter with no match is not an empty directory: saying
                   «no workshops published» over 158 published rows is false. */
                <StateBlock
                  kind="search"
                  title={t('noMatch.title')}
                  body={t('noMatch.body')}
                  actions={
                    <a
                      className="btn ghost"
                      href={`/${locale}/workshops`}
                      onClick={(e) => {
                        e.preventDefault();
                        reset();
                      }}
                    >
                      {t('reset')}
                    </a>
                  }
                />
              ) : (
                <>
                  <StateBlock kind="empty" title={t('state.title')} body={t('state.body')} />
                  <p className="sect-note">{t('stateNote')}</p>
                </>
              )}
            </div>
          )}

          {pages > 1 ? (
            <nav className="ws-pager" aria-label={t('pagerLabel')}>
              {current === 1 ? (
                <span className="btn ghost" aria-disabled="true">
                  {t('previous')}
                </span>
              ) : (
                <a
                  className="btn ghost"
                  rel="prev"
                  href={`/${locale}/workshops?${workshopFiltersQuery({ ...filters, page: current - 1 }, invalid)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    apply({ ...filters, page: current - 1 });
                  }}
                >
                  {t('previous')}
                </a>
              )}
              <ol>
                {pageWindow(current, pages).map((n, i, all) => (
                  <li key={n}>
                    {i > 0 && n - all[i - 1] > 1 ? <span className="ws-gap">…</span> : null}
                    <a
                      className={n === current ? 'ws-page ws-page-on' : 'ws-page'}
                      aria-current={n === current ? 'page' : undefined}
                      href={`/${locale}/workshops${n > 1 || workshopFiltersQuery({ ...filters, page: n }, invalid) ? `?${workshopFiltersQuery({ ...filters, page: n }, invalid)}` : ''}`}
                      onClick={(e) => {
                        e.preventDefault();
                        apply({ ...filters, page: n });
                      }}
                    >
                      {n}
                    </a>
                  </li>
                ))}
              </ol>
              {current === pages ? (
                <span className="btn ghost" aria-disabled="true">
                  {t('next')}
                </span>
              ) : (
                <a
                  className="btn ghost"
                  rel="next"
                  href={`/${locale}/workshops?${workshopFiltersQuery({ ...filters, page: current + 1 }, invalid)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    apply({ ...filters, page: current + 1 });
                  }}
                >
                  {t('next')}
                </a>
              )}
            </nav>
          ) : null}
        </div>
      </div>
    </>
  );
}

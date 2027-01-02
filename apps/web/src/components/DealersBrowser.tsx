'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { StateBlock } from '@/components/StateBlock';
import { foldSearchText } from '@/lib/search-fold';
import { telHref } from '@/lib/phone';
import {
  approvedDealers,
  DEALER_KINDS,
  PAGE_SIZE,
  dealerBrands,
  dealerCities,
  type Dealer,
  type DealerKind,
} from '@/lib/dealers-shared';

/** The pages worth a button: the ends, and a window around the current one. */
function pageWindow(current: number, pages: number): number[] {
  const wanted = new Set([1, pages, current - 1, current, current + 1]);
  return [...wanted].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
}

/**
 * The dealer directory: the reference's frame around the collected rows.
 *
 * Same rules as the workshops page: the count is the number of rows that pass,
 * the kind filter is the reference's dealership type, and nothing the
 * collection does not carry (rating, distance, photograph, stock count) is
 * drawn.
 */
export function DealersBrowser({ dealers }: { dealers: Dealer[] }) {
  const t = useTranslations('pages.dealers');
  /* A country's name is a message, not a column: the rows carry the ISO code the
     source states, and the label beside it is written in the visitor's language. */
  const countryNames = useTranslations('country');
  const countryName = (code: string) => (countryNames.has(code) ? countryNames(code) : code);
  const [city, setCity] = useState('');
  const [brand, setBrand] = useState('');
  const [kind, setKind] = useState<DealerKind | 'all'>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const cities = useMemo(() => dealerCities(dealers), [dealers]);
  const brands = useMemo(() => dealerBrands(dealers), [dealers]);

  const results = useMemo(() => {
    const q = foldSearchText(query);
    /* Approval gate: unapproved collected rows never render and never count,
       even if a caller passes the full collected list. */
    return approvedDealers(dealers).filter((d) => {
      if (city && d.city !== city) return false;
      if (brand && d.brand !== brand) return false;
      if (kind !== 'all' && d.kind !== kind) return false;
      if (q) {
        const folded = foldSearchText(
          [d.name, d.nameAr ?? '', d.brand, d.group ?? '', d.city ?? '', d.street ?? ''].join(' '),
        );
        /* Every word, any order («القاهرة تويوتا» finds the Toyota
           workshop in Cairo), like community and parts search. */
        if (!q.split(/\s+/).every((word) => folded.includes(word))) return false;
      }
      return true;
    });
  }, [dealers, city, brand, kind, query]);

  const reset = () => {
    setCity('');
    setBrand('');
    setKind('all');
    setQuery('');
    setPage(1);
  };

  const pages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = results.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <>
      <form
        className="ws-filters dl-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
        }}
      >
        <label className="ws-field">
          <span>{t('city')}</span>
          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{t('anyCity')}</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="ws-field">
          <span>{t('kindLabel')}</span>
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as DealerKind | 'all');
              setPage(1);
            }}
          >
            <option value="all">{t('kindAll')}</option>
            {DEALER_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`kind.${k}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="ws-field ws-field-sm">
          <span>{t('brand')}</span>
          <select
            value={brand}
            onChange={(e) => {
              setBrand(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{t('anyBrand')}</option>
            {brands.map((b) => (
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
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={t('searchPlaceholder')}
          />
        </label>
        <button className="btn primary ws-go" type="submit">
          {t('searchButton')}
        </button>
        <p className="ws-count" aria-live="polite">
          <b dir="ltr">{results.length}</b> <span>{t('countLabel')}</span>
        </p>
      </form>

      <div className="ws-layout">
        <aside className="ws-rail" aria-label={t('railTitle')}>
          <div className="ws-rail-head">
            <h2>{t('railTitle')}</h2>
            <button
              type="button"
              className="ws-reset"
              onClick={() => {
                setCity('');
                setBrand('');
                setKind('all');
                setQuery('');
                setPage(1);
              }}
            >
              {t('reset')}
            </button>
          </div>
          <div className="ws-group" role="group" aria-labelledby="dlg-kind">
            <h3 id="dlg-kind">{t('groupKind')}</h3>
            <label className="ws-check">
              <input
                type="radio"
                name="dl-kind"
                checked={kind === 'all'}
                onChange={() => {
                  setKind('all');
                  setPage(1);
                }}
              />
              <span>{t('kindAll')}</span>
            </label>
            {DEALER_KINDS.map((k) => (
              <label key={k} className="ws-check">
                <input
                  type="radio"
                  name="dl-kind"
                  checked={kind === k}
                  onChange={() => {
                    setKind(k);
                    setPage(1);
                  }}
                />
                <span>{t(`kind.${k}`)}</span>
              </label>
            ))}
          </div>
          <div className="ws-group" role="group" aria-labelledby="dlg-brands">
            <h3 id="dlg-brands">{t('groupBrands')}</h3>
            {brands.map((b) => (
              <label key={b} className="ws-check">
                <input
                  type="radio"
                  name="dl-brand"
                  checked={brand === b}
                  onChange={() => {
                    setBrand(b);
                    setPage(1);
                  }}
                  onClick={() => {
                    /* Clicking the already-checked radio fires no change
                       event, so clearing the brand filter lives here. */
                    if (brand === b) {
                      setBrand('');
                      setPage(1);
                    }
                  }}
                />
                <span>{b}</span>
              </label>
            ))}
          </div>
          <p className="ws-note">{t('railNote')}</p>
        </aside>

        <div className="ws-results">
          {visible.length ? (
            <ul className="ws-grid">
              {visible.map((d) => (
                <li key={d.id}>
                  <article className="ws-card">
                    <div className="ws-card-media dl-card-media" aria-hidden="true">
                      <span>{d.sourceName}</span>
                    </div>
                    <div className="ws-card-body">
                      <p className="ws-card-badge">
                        {d.brand ? <span>{d.brand}</span> : null}
                        <span className="ws-card-rating">{t(`kind.${d.kind}`)}</span>
                      </p>
                      <h3 dir="auto">{d.name}</h3>
                      <p className="ws-card-place" dir="auto">
                        {[d.district, d.city, d.countryCode ? countryName(d.countryCode) : '']
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                      {d.street ? (
                        <p className="ws-card-place" dir="auto">
                          {d.street}
                        </p>
                      ) : null}
                      {d.services.length ? (
                        <p className="ws-card-tags">
                          {d.services.map((s) => (
                            <span key={s}>{t(`service.${s}`)}</span>
                          ))}
                        </p>
                      ) : null}
                      {d.hours ? (
                        <p className="ws-card-slot">{t('hours', { hours: d.hours })}</p>
                      ) : null}
                      {d.phone ? (
                        <p className="ws-card-slot">
                          {telHref(d.phone) ? (
                            <a href={telHref(d.phone) as string} dir="ltr">
                              {d.phone}
                            </a>
                          ) : (
                            <span dir="ltr">{d.phone}</span>
                          )}
                        </p>
                      ) : null}
                      <div className="ws-card-actions">
                        <a
                          className="btn ghost"
                          href={d.sourceUrl}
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
              {approvedDealers(dealers).length ? (
                <StateBlock
                  kind="search"
                  title={t('noMatch.title')}
                  body={t('noMatch.body')}
                  actions={
                    <button type="button" className="btn ghost" onClick={reset}>
                      {t('reset')}
                    </button>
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
              <button
                type="button"
                className="btn ghost"
                disabled={current === 1}
                onClick={() => setPage(current - 1)}
              >
                {t('previous')}
              </button>
              <ol>
                {pageWindow(current, pages).map((n, i, all) => (
                  <li key={n}>
                    {i > 0 && n - all[i - 1] > 1 ? <span className="ws-gap">…</span> : null}
                    <button
                      type="button"
                      className={n === current ? 'ws-page ws-page-on' : 'ws-page'}
                      aria-current={n === current ? 'page' : undefined}
                      onClick={() => setPage(n)}
                    >
                      {n}
                    </button>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                className="btn ghost"
                disabled={current === pages}
                onClick={() => setPage(current + 1)}
              >
                {t('next')}
              </button>
            </nav>
          ) : null}
        </div>
      </div>
    </>
  );
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { StateBlock } from '@/components/StateBlock';
import { VehicleCard } from '@/components/VehicleCard';
import type { DisplayState } from '@/lib/image-display';
import type { CatalogueItem } from '@/lib/catalogue-item';

export type { CatalogueItem };

export type CompletenessMap = Record<string, { filled: number; total: number }>;

/* The search the home hero submits lands here as plain query parameters, so the
   result page is a real URL a visitor can share or reload. */
export type UrlFilters = { q: string; body: string; market: string; price: string };

type Props = {
  locale: string;
  items: CatalogueItem[];
  makes: string[];
  activeMake: string | null;
  urlFilters: UrlFilters;
  /** The display state the page read from the database (order 027). */
  display: DisplayState;
  completeness?: CompletenessMap;
};

const PAGE_SIZE = 6;

/** The power slider's ceiling. The label under the rail reads the same number, so a
 *  slider that moves cannot disagree with the text beside it. */
const MAX_POWER = 700;

/* 1 2 3 4 … 12, the way the reference paginates a 12-page catalogue. */
function pageWindow(current: number, pages: number): number[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const out = new Set<number>([1, pages, current, current - 1, current + 1]);
  const list = [...out].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out2: number[] = [];
  let prev = 0;
  for (const n of list) {
    if (prev && n - prev > 1) out2.push(0);
    out2.push(n);
    prev = n;
  }
  return out2;
}

function bodyOf(v: CatalogueItem): string {
  return (v.bodyStyle ?? '').toLowerCase();
}

/** The catalogue: a filter rail on the reading side, category tabs, a sorted grid and
 *  pagination, laid out the way the owner's reference screens lay it out.
 *
 *  Every filter here works on the list the API returned. Nothing is invented: a car with
 *  no photograph shows its name instead of a picture, and a filter that matches nothing
 *  shows the empty state with a way back. */
export function CarsListView({ locale, items, makes, activeMake, urlFilters, display }: Props) {
  const t = useTranslations('cars');
  const ui = useTranslations('ui');
  const states = useTranslations('states');
  const [query, setQuery] = useState('');
  const [bodies, setBodies] = useState<string[]>([]);
  const [year, setYear] = useState('all');
  const [sort, setSort] = useState('featured');
  const [page, setPage] = useState(1);
  const [market, setMarket] = useState('all');
  /* On a phone the rail is a panel behind this switch, not a block the reader has
     to scroll past before reaching the first car. It is open on desktop by CSS,
     where the switch is hidden. */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [makesOpen, setMakesOpen] = useState(false);
  const [cat, setCat] = useState('all');
  const [fuel, setFuel] = useState<string[]>([]);
  const [gear, setGear] = useState<string[]>([]);
  const [minPower, setMinPower] = useState(0);
  const [brandQ, setBrandQ] = useState('');
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');

  const years = useMemo(
    () =>
      [...new Set(items.map((v) => v.year).filter((y): y is number => y != null))].sort(
        (a, b) => b - a,
      ),
    [items],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = activeMake ? items.filter((v) => v.make.toLowerCase() === activeMake) : items;
    if (q) {
      rows = rows.filter((v) => `${v.make} ${v.model} ${v.trim ?? ''}`.toLowerCase().includes(q));
    }
    if (bodies.length) rows = rows.filter((v) => bodies.some((b) => bodyOf(v).includes(b)));
    if (cat === 'suv') rows = rows.filter((v) => bodyOf(v).includes('suv'));
    if (cat === 'sports') rows = rows.filter((v) => (v.segment ?? '') === 'sports');
    if (cat === 'luxury') rows = rows.filter((v) => (v.segment ?? '') === 'luxury');
    if (cat === 'electric') rows = rows.filter((v) => /electric/i.test(v.fuelType ?? ''));
    if (cat === 'sporty') rows = rows.filter((v) => /sport/i.test(v.segment ?? ''));
    if (cat === 'hybrid') rows = rows.filter((v) => /hybrid/i.test(v.fuelType ?? ''));
    if (fuel.length) rows = rows.filter((v) => fuel.includes(v.fuelType ?? ''));
    if (gear.length) rows = rows.filter((v) => gear.includes(v.transmission ?? ''));
    if (minPower > 0) rows = rows.filter((v) => (v.powerHp ?? 0) >= minPower);
    /* A row that states no model year cannot answer a year filter: it is left
       out of a bounded search rather than treated as year zero. */
    if (yearFrom) rows = rows.filter((v) => v.year != null && v.year >= Number(yearFrom));
    if (yearTo) rows = rows.filter((v) => v.year != null && v.year <= Number(yearTo));
    if (priceMin) rows = rows.filter((v) => (v.priceValue ?? 0) >= Number(priceMin));
    if (priceMax)
      rows = rows.filter((v) => v.priceValue != null && v.priceValue <= Number(priceMax));
    if (market !== 'all') rows = rows.filter((v) => v.market === market);
    if (year !== 'all') rows = rows.filter((v) => v.year != null && String(v.year) === year);
    const sorted = [...rows];
    /* The catalogue's own order is by make, which puts a run of unpriced rows
       on page one. The default view surfaces the rows that carry a published
       price instead: a real figure beats an empty card, and nothing is filled in. */
    if (sort === 'featured') {
      sorted.sort((a, b) => Number(a.priceValue == null) - Number(b.priceValue == null));
    }
    if (sort === 'power') {
      sorted.sort((a, b) => (b.powerHp ?? 0) - (a.powerHp ?? 0));
    } else if (sort === 'year') {
      /* Newest first; a row with no stated year sorts last instead of being read
         as the oldest car in the catalogue. */
      sorted.sort((a, b) => (b.year ?? -Infinity) - (a.year ?? -Infinity));
    }
    return sorted;
  }, [
    items,
    activeMake,
    query,
    bodies,
    year,
    sort,
    market,
    cat,
    fuel,
    gear,
    minPower,
    yearFrom,
    yearTo,
    priceMin,
    priceMax,
  ]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  /* The hero's search writes q, body, market and price into the URL. They land
     after mount, like ?make=, so the prerendered HTML stays final; the ref stops
     a later keystroke in the field from being overwritten by the same URL. */
  const appliedUrl = useRef('');
  useEffect(() => {
    const key = `${urlFilters.q}|${urlFilters.body}|${urlFilters.market}`;
    if (key === appliedUrl.current) return;
    appliedUrl.current = key;
    if (urlFilters.q) setQuery(urlFilters.q);
    if (urlFilters.body) setBodies([urlFilters.body]);
    if (urlFilters.market) setMarket(urlFilters.market);
  }, [urlFilters]);

  useEffect(
    () => setPage(1),
    [
      query,
      bodies,
      year,
      sort,
      activeMake,
      market,
      cat,
      fuel,
      gear,
      minPower,
      yearFrom,
      yearTo,
      priceMin,
      priceMax,
    ],
  );

  const activeFilters =
    (activeMake ? 1 : 0) +
    (bodies.length ? 1 : 0) +
    (year !== 'all' ? 1 : 0) +
    (market !== 'all' ? 1 : 0) +
    (query ? 1 : 0);

  return (
    <>
      {/* The frame's top row: the search field with its button on the reading side,
          how many cars the catalogue actually holds, and the sort control. */}
      <div className="cat-top">
        <div className="cat-searchbar">
          <label className="cat-searchbar-field">
            <span className="sr-only">{ui('searchLabel')}</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={ui('searchPlaceholder')}
            />
          </label>
          <button type="button" className="btn primary cat-search-go" onClick={() => setPage(1)}>
            {ui('search')}
          </button>
        </div>
        <div className="cat-top-right">
          <p className="cat-showing">{t('count', { count: filtered.length })}</p>
          <label className="cat-sort">
            <span>{ui('sortLabel')}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="featured">{ui('sortDefault')}</option>
              <option value="power">{ui('sortPower')}</option>
              <option value="year">{ui('sortYearNew')}</option>
            </select>
          </label>
        </div>
      </div>
      <div className={`cat${filtersOpen ? ' filters-open' : ''}`}>
        <button
          type="button"
          className="cat-filter-toggle"
          aria-expanded={filtersOpen}
          aria-controls="cat-filters"
          onClick={() => setFiltersOpen((v) => !v)}
        >
          <span>{ui('filtersTitle')}</span>
          {activeFilters > 0 ? <b className="cat-filter-count">{activeFilters}</b> : null}
        </button>
        <aside className="cat-rail" id="cat-filters" aria-label={t('title')}>
          <div className="cat-rail-head">
            <h2>{ui('filtersTitle')}</h2>
            <Link
              className="cat-reset"
              href={`/${locale}/cars`}
              onClick={() => {
                setBodies([]);
                setMarket('all');
                setQuery('');
                setYear('all');
              }}
            >
              {ui('clearFilters')}
            </Link>
          </div>

          <nav className="cat-group" aria-label={t('make')}>
            <h3>{t('make')}</h3>
            <label className="cat-brandsearch">
              <input
                type="search"
                value={brandQ}
                onChange={(e) => setBrandQ(e.target.value)}
                placeholder={t('brandSearch')}
                aria-label={t('brandSearch')}
              />
            </label>
            <ul className="cat-check2">
              {(makesOpen ? makes : makes.slice(0, 6))
                .filter((m) => m.toLowerCase().includes(brandQ.trim().toLowerCase()))
                .map((m) => (
                  <li key={m}>
                    <Link
                      className={activeMake === m.toLowerCase() ? 'on' : ''}
                      href={`/${locale}/cars?make=${encodeURIComponent(m.toLowerCase())}`}
                    >
                      <span className="cat-box" aria-hidden="true" />
                      {m}
                    </Link>
                  </li>
                ))}
            </ul>
            {makes.length > 6 ? (
              <button type="button" className="cat-more" onClick={() => setMakesOpen((v) => !v)}>
                {makesOpen ? ui('showLess') : ui('showMore')}
              </button>
            ) : null}
          </nav>

          <div className="cat-group">
            <h3>{ui('searchBody')}</h3>
            <ul className="cat-check2">
              {(['coupe', 'suv', 'sedan', 'hatchback'] as const).map((key) => (
                <li key={key}>
                  <label>
                    <input
                      type="checkbox"
                      checked={bodies.includes(key)}
                      onChange={() =>
                        setBodies((cur) =>
                          cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key],
                        )
                      }
                    />
                    <span className="cat-box" aria-hidden="true" />
                    <span>{ui(`body_${key}` as 'body_coupe')}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>

          <div className="cat-group">
            <h3>{t('yearTitle')}</h3>
            <div className="cat-years">
              <select
                value={yearFrom}
                onChange={(e) => setYearFrom(e.target.value)}
                aria-label={t('yearFrom')}
              >
                <option value="">{t('yearFrom')}</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <span>{t('yearTo')}</span>
              <select
                value={yearTo}
                onChange={(e) => setYearTo(e.target.value)}
                aria-label={t('yearTo')}
              >
                <option value="">{t('yearTo')}</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="cat-group">
            <h3>{t('fuelTitle')}</h3>
            <ul className="cat-check2">
              {[...new Set(items.map((v) => v.fuelType).filter(Boolean) as string[])].map((f) => (
                <li key={f}>
                  <label>
                    <input
                      type="checkbox"
                      checked={fuel.includes(f)}
                      onChange={() =>
                        setFuel((cur) =>
                          cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f],
                        )
                      }
                    />
                    <span className="cat-box" aria-hidden="true" />
                    <span>{f}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>

          <div className="cat-group">
            <h3>{t('transTitle')}</h3>
            <ul className="cat-check2">
              {[...new Set(items.map((v) => v.transmission).filter(Boolean) as string[])]
                .slice(0, 4)
                .map((g) => (
                  <li key={g}>
                    <label>
                      <input
                        type="checkbox"
                        checked={gear.includes(g)}
                        onChange={() =>
                          setGear((cur) =>
                            cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g],
                          )
                        }
                      />
                      <span className="cat-box" aria-hidden="true" />
                      <span dir="ltr">{g}</span>
                    </label>
                  </li>
                ))}
            </ul>
          </div>

          <div className="cat-group">
            <h3>{t('powerTitle')}</h3>
            <input
              className="cat-range"
              type="range"
              min={0}
              max={MAX_POWER}
              step={10}
              value={minPower}
              onChange={(e) => setMinPower(Number(e.target.value))}
              aria-label={t('powerTitle')}
            />
            <p className="cat-range-ends" dir="ltr">
              <span>{minPower === 0 ? `0 ${ui('unitHp')}` : `${minPower}+ ${ui('unitHp')}`}</span>
              <span>
                {MAX_POWER} {ui('unitHp')}
              </span>
            </p>
          </div>

          <div className="cat-group">
            <h3>{t('priceTitle')}</h3>
            <div className="cat-years">
              <input
                type="number"
                inputMode="numeric"
                value={priceMin}
                onChange={(e) => setPriceMin(e.target.value)}
                placeholder={t('priceMin')}
                aria-label={t('priceMin')}
              />
              <span>{t('yearTo')}</span>
              <input
                type="number"
                inputMode="numeric"
                value={priceMax}
                onChange={(e) => setPriceMax(e.target.value)}
                placeholder={t('priceMax')}
                aria-label={t('priceMax')}
              />
            </div>
          </div>

          <button
            type="button"
            className="btn primary cat-apply"
            onClick={() => setFiltersOpen(false)}
          >
            {t('apply')}
          </button>

          <p className="cat-note">{ui('coverageNote', { models: items.length })}</p>
        </aside>

        <div className="cat-main">
          <div className="tabs cat-tabs" role="tablist" aria-label={t('title')}>
            {(['all', 'sports', 'suv', 'electric', 'luxury', 'sporty', 'hybrid'] as const).map(
              (key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={cat === key}
                  className="tab"
                  onClick={() => setCat(key)}
                >
                  {t(`cats.${key}` as 'cats.all')}
                </button>
              ),
            )}
          </div>

          {/* A price band can be asked for and cannot be applied: no vehicle in the
            catalogue carries a price yet. The list is not narrowed, and the page
            says why instead of showing an empty grid that would read as "nothing
            matches". */}
          {urlFilters.price ? <p className="cat-notice">{ui('priceNote')}</p> : null}

          {filtered.length === 0 ? (
            items.length === 0 ? (
              <StateBlock
                kind="empty"
                title={states('emptyCarsTitle')}
                body={states('emptyCarsBody')}
              />
            ) : (
              <StateBlock
                kind="search"
                title={states('noResultsTitle')}
                body={states('noResultsBody')}
                actions={
                  <Link
                    className="btn ghost"
                    href={`/${locale}/cars`}
                    onClick={() => {
                      setQuery('');
                      setBodies([]);
                      setYear('all');
                    }}
                  >
                    {states('clearFilters')}
                  </Link>
                }
              />
            )
          ) : (
            <>
              <ul className="vehgrid cat-grid">
                {visible.map((v) => (
                  <VehicleCard key={v.id} locale={locale} item={v} display={display} />
                ))}
              </ul>
              {visible.some((v) => v.photo) ? (
                <p className="grid-note">{ui('illustrative')}</p>
              ) : null}
            </>
          )}

          {pages > 1 ? (
            <nav className="pager" aria-label={ui('pageLabel')}>
              <button
                type="button"
                className="pager-step"
                onClick={() => setPage(current - 1)}
                disabled={current === 1}
              >
                {ui('prevPage')}
              </button>
              {pageWindow(current, pages).map((n, i) =>
                n === 0 ? (
                  <span key={`gap-${i}`} className="pager-gap" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <button
                    key={n}
                    type="button"
                    className="pager-num"
                    aria-current={n === current ? 'page' : undefined}
                    onClick={() => setPage(n)}
                  >
                    {n}
                  </button>
                ),
              )}
              <button
                type="button"
                className="pager-step"
                onClick={() => setPage(current + 1)}
                disabled={current === pages}
              >
                {ui('nextPage')}
              </button>
            </nav>
          ) : null}
        </div>
      </div>
    </>
  );
}

function readMake(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('make');
}

function readUrlFilters(): UrlFilters {
  if (typeof window === 'undefined') return { q: '', body: '', market: '', price: '' };
  const p = new URLSearchParams(window.location.search);
  return {
    q: p.get('q') ?? '',
    body: p.get('body') ?? '',
    market: p.get('market') ?? '',
    price: p.get('price') ?? '',
  };
}

/** Applies the ?make= filter without useSearchParams. The hook suspends during prerender, which
 *  forces a Suspense boundary whose fallback is what ships in the HTML; React then replaces that
 *  whole subtree at hydration, and the replacement is charged to the largest-contentful paint of
 *  the first card heading. Reading the query after mount keeps the prerendered HTML final.
 *  The first client render is unfiltered, matching the HTML, so hydration never mismatches; the
 *  filter lands on the next paint. */
export default function CarsBrowser(props: Omit<Props, 'activeMake' | 'urlFilters'>) {
  const [make, setMake] = useState<string | null>(null);
  const [urlFilters, setUrlFilters] = useState<UrlFilters>({
    q: '',
    body: '',
    market: '',
    price: '',
  });

  // Runs after every render (a soft navigation re-renders this component), so clicking a make link
  // updates the filter. The comparison is what keeps it from looping: readUrlFilters builds a new
  // object every call, so handing that object straight to setState changed state on every render,
  // re-rendered, and ran this effect again - an endless loop that kept the page from ever going
  // network-idle (and so kept the axe job on /ar/cars and /en/cars waiting until its 120 s timeout).
  useEffect(() => {
    setMake(readMake());
    const next = readUrlFilters();
    setUrlFilters((cur) =>
      cur.q === next.q &&
      cur.body === next.body &&
      cur.market === next.market &&
      cur.price === next.price
        ? cur
        : next,
    );
  });

  useEffect(() => {
    const sync = () => {
      setMake(readMake());
      setUrlFilters(readUrlFilters());
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  return <CarsListView {...props} activeMake={make} urlFilters={urlFilters} />;
}

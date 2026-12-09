'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Badge, LevelBadge } from '@gap/ui';
import { StateBlock } from '@/components/StateBlock';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { vehiclePhoto } from '@/lib/vehicle-photos';
import { filterByMake } from '@/lib/car-filter';
import type { VehicleSummary } from '@/lib/api';

export type CompletenessMap = Record<string, { filled: number; total: number }>;

/** A summary plus the three engine numbers the design prints on every card. They come from
 *  the car's own detail record; a car whose record does not carry one shows a dash. */
export type CatalogueItem = VehicleSummary & {
  powerHp: number | null;
  torqueNm: number | null;
  displacementCc: number | null;
  /* Read on the compare board only. */
  cylinders?: number | null;
  wheelbaseMm?: number | null;
  /* Dimensions are only read on the compare board; the catalogue grid leaves them off. */
  lengthMm?: number | null;
  widthMm?: number | null;
  heightMm?: number | null;
};

/* The search the home hero submits lands here as plain query parameters, so the
   result page is a real URL a visitor can share or reload. */
export type UrlFilters = { q: string; body: string; market: string; price: string };

type Props = {
  locale: string;
  items: CatalogueItem[];
  makes: string[];
  activeMake: string | null;
  urlFilters: UrlFilters;
  completeness?: CompletenessMap;
};

const PAGE_SIZE = 9;

function bodyOf(v: CatalogueItem): string {
  return (v.bodyStyle ?? '').toLowerCase();
}

/** The catalogue: a filter rail on the reading side, category tabs, a sorted grid and
 *  pagination, laid out the way the owner's reference screens lay it out.
 *
 *  Every filter here works on the list the API returned. Nothing is invented: a car with
 *  no photograph shows its name instead of a picture, and a filter that matches nothing
 *  shows the empty state with a way back. */
export function CarsListView({
  locale,
  items,
  makes,
  activeMake,
  urlFilters,
  completeness,
}: Props) {
  const t = useTranslations('cars');
  const ui = useTranslations('ui');
  const states = useTranslations('states');
  const [query, setQuery] = useState('');
  const [body, setBody] = useState('all');
  const [year, setYear] = useState('all');
  const [sort, setSort] = useState('featured');
  const [page, setPage] = useState(1);
  const [market, setMarket] = useState('all');
  /* On a phone the rail is a panel behind this switch, not a block the reader has
     to scroll past before reaching the first car. It is open on desktop by CSS,
     where the switch is hidden. */
  const [filtersOpen, setFiltersOpen] = useState(false);

  const years = useMemo(
    () => [...new Set(items.map((v) => v.year))].sort((a, b) => b - a),
    [items],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = filterByMake(items, activeMake);
    if (q) {
      rows = rows.filter((v) => `${v.make} ${v.model} ${v.trim}`.toLowerCase().includes(q));
    }
    if (body !== 'all') rows = rows.filter((v) => bodyOf(v).includes(body));
    if (market !== 'all') rows = rows.filter((v) => v.market === market);
    if (year !== 'all') rows = rows.filter((v) => String(v.year) === year);
    const sorted = [...rows];
    if (sort === 'power') {
      sorted.sort((a, b) => (b.powerHp ?? 0) - (a.powerHp ?? 0));
    } else if (sort === 'year') {
      sorted.sort((a, b) => b.year - a.year);
    }
    return sorted;
  }, [items, activeMake, query, body, year, sort, market]);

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
    if (urlFilters.body) setBody(urlFilters.body);
    if (urlFilters.market) setMarket(urlFilters.market);
  }, [urlFilters]);

  useEffect(() => setPage(1), [query, body, year, sort, activeMake, market]);

  const activeFilters =
    (activeMake ? 1 : 0) +
    (body !== 'all' ? 1 : 0) +
    (year !== 'all' ? 1 : 0) +
    (market !== 'all' ? 1 : 0) +
    (query ? 1 : 0);

  return (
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
              setBody('all');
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
          <Link className={activeMake === null ? 'on' : ''} href={`/${locale}/cars`}>
            {t('all')}
          </Link>
          {makes.map((m) => (
            <Link
              key={m}
              className={activeMake === m.toLowerCase() ? 'on' : ''}
              href={`/${locale}/cars?make=${encodeURIComponent(m.toLowerCase())}`}
            >
              {m}
            </Link>
          ))}
        </nav>

        <div className="cat-group">
          <h3>{ui('filterBody')}</h3>
          {['all', 'coupe', 'suv', 'sedan', 'hatchback'].map((key) => (
            <label key={key} className="cat-radio">
              <input
                type="radio"
                name="body"
                checked={body === key}
                onChange={() => setBody(key)}
              />
              <span>{key === 'all' ? t('all') : ui(`body_${key}` as 'body_coupe')}</span>
            </label>
          ))}
        </div>

        <div className="cat-group">
          <h3>{ui('filterYear')}</h3>
          <label className="cat-radio">
            <input
              type="radio"
              name="year"
              checked={year === 'all'}
              onChange={() => setYear('all')}
            />
            <span>{t('all')}</span>
          </label>
          {years.map((y) => (
            <label key={y} className="cat-radio">
              <input
                type="radio"
                name="year"
                checked={year === String(y)}
                onChange={() => setYear(String(y))}
              />
              <span dir="ltr">{y}</span>
            </label>
          ))}
        </div>

        <p className="cat-note">{ui('coverageNote', { models: items.length })}</p>
      </aside>

      <div className="cat-main">
        <label className="cat-search">
          <span className="sr-only">{ui('searchLabel')}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={ui('searchPlaceholder')}
          />
        </label>

        <div className="tabs cat-tabs" role="tablist" aria-label={ui('filterBody')}>
          {['all', 'coupe', 'suv', 'sedan', 'hatchback'].map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={body === key}
              className="tab"
              onClick={() => setBody(key)}
            >
              {key === 'all' ? t('all') : ui(`body_${key}` as 'body_coupe')}
            </button>
          ))}
        </div>

        {/* A price band can be asked for and cannot be applied: no vehicle in the
            catalogue carries a price yet. The list is not narrowed, and the page
            says why instead of showing an empty grid that would read as "nothing
            matches". */}
        {urlFilters.price ? <p className="cat-notice">{ui('priceNote')}</p> : null}

        <div className="cat-bar">
          <p className="cat-count">{t('count', { count: filtered.length })}</p>
          <label className="cat-sort">
            <span>{ui('sortLabel')}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="featured">{ui('sortDefault')}</option>
              <option value="power">{ui('sortPower')}</option>
              <option value="year">{ui('sortYearNew')}</option>
            </select>
          </label>
        </div>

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
                    setBody('all');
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
              {visible.map((v) => {
                const c = completeness?.[`${v.make.toLowerCase()}|${v.model.toLowerCase()}`];
                return (
                  <li className="vehcard" key={v.id}>
                    <Link className="card vehcard-media" href={`/${locale}/cars/${v.id}`}>
                      <VehiclePhoto
                        photo={vehiclePhoto(v)}
                        alt={`${v.year} ${v.make} ${v.model}`}
                        make={v.make}
                        model={v.model}
                        missingLabel={ui('noImage')}
                      />
                    </Link>
                    <div className="vehcard-body">
                      <p className="vehcard-badges">
                        <span dir="ltr">{v.year}</span>
                        {v.bodyStyle ? <span>{v.bodyStyle}</span> : null}
                      </p>
                      <h2>
                        <Link href={`/${locale}/cars/${v.id}`}>
                          <bdi>
                            {v.make} {v.model}
                          </bdi>
                        </Link>
                      </h2>
                      <p className="vehcard-trim">
                        <bdi>{v.trim}</bdi>
                      </p>
                      <ul className="vehcard-specs">
                        <li>
                          <b dir="ltr">{v.powerHp ?? '—'}</b>
                          <span>hp</span>
                        </li>
                        <li>
                          <b dir="ltr">{v.torqueNm ?? '—'}</b>
                          <span>Nm</span>
                        </li>
                        <li>
                          <b dir="ltr">{v.displacementCc ?? '—'}</b>
                          <span>cc</span>
                        </li>
                      </ul>
                      <p className="vehcard-price">{ui('priceUnavailable')}</p>
                      <div className="vehcard-foot">
                        <LevelBadge
                          level={v.contentLevel}
                          label={t('level', { level: v.contentLevel })}
                        />
                        <Badge tone="verified">{t('verified')}</Badge>
                        {c ? (
                          <span className="spec-count" dir="ltr">
                            {c.filled}/{c.total} {t('specsComplete')}
                          </span>
                        ) : null}
                      </div>
                      <Link className="btn ghost vehcard-cta" href={`/${locale}/cars/${v.id}`}>
                        {ui('viewDetails')}
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
            {visible.some((v) => vehiclePhoto(v)) ? (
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
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                className="pager-num"
                aria-current={n === current ? 'page' : undefined}
                onClick={() => setPage(n)}
              >
                {n}
              </button>
            ))}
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

  // Runs after every render (a soft navigation re-renders this component), and setState with an
  // unchanged value is a no-op, so clicking a make link updates the filter without a loop.
  useEffect(() => {
    setMake(readMake());
    setUrlFilters(readUrlFilters());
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

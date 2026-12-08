'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { filterByMake } from '@/lib/car-filter';
import { countKey } from '@/lib/plural';
import { PHOTO_META } from '@/lib/photo-meta';
import type { VehicleSummary } from '@/lib/api';
import type { PhotoCredit } from '@/lib/car-photos';
import { FavoriteButton } from './werks/FavoriteButton';

export type CompletenessMap = Record<string, { filled: number; total: number }>;

type Props = {
  locale: string;
  items: VehicleSummary[];
  makes: string[];
  activeMake: string | null;
  completeness?: CompletenessMap;
  /** The cars the owner's own mockup shows, cut from it; every other car has no
   *  photograph and keeps the text-only card. */
  photos?: Record<string, string>;
  /** The credit a sourced picture carries, keyed by vehicle id. */
  credits?: Record<string, PhotoCredit>;
};

type Sort = 'newest' | 'oldest' | 'name';
type Chip = 'recent' | 'lowKm' | 'sport' | 'family' | 'economy';

/* A chip narrows the list by what the record actually carries: the year is a
   real field, and the three body-style chips match the bodyStyle string the API
   returns. Mileage is not recorded anywhere yet, so that chip is drawn disabled
   instead of pretending to filter. */
const BODY_MATCH: Record<Exclude<Chip, 'recent' | 'lowKm'>, RegExp> = {
  sport: /coup|convert|roadster|sport/i,
  family: /suv|van|wagon|mpv|crossover/i,
  economy: /sedan|hatch|compact/i,
};

/* The chip says "under five years", so the window has to follow the clock rather
   than a year typed into the file. */
const THIS_YEAR = new Date().getFullYear();
const RECENT_FROM = THIS_YEAR - 4;

function matchesChip(v: VehicleSummary, chip: Chip): boolean {
  if (chip === 'recent') return v.year >= RECENT_FROM;
  if (chip === 'lowKm') return true;
  const body = v.bodyStyle ?? '';
  return BODY_MATCH[chip].test(body);
}

export function CarsListView({
  locale,
  items,
  makes,
  activeMake,
  completeness,
  photos,
  credits,
}: Props) {
  const t = useTranslations('cars');
  const [model, setModel] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('newest');
  const [chips, setChips] = useState<Chip[]>([]);

  const byMake = filterByMake(items, activeMake);

  const models = useMemo(() => {
    const list = byMake.map((v) => v.model);
    return [...new Set(list)].sort((a, b) => a.localeCompare(b));
  }, [byMake]);

  const shown = useMemo(() => {
    let list = byMake;
    if (model) list = list.filter((v) => v.model === model);
    if (chips.length) list = list.filter((v) => chips.every((c) => matchesChip(v, c)));
    const sorted = [...list];
    if (sort === 'newest') sorted.sort((a, b) => b.year - a.year || a.make.localeCompare(b.make));
    else if (sort === 'oldest')
      sorted.sort((a, b) => a.year - b.year || a.make.localeCompare(b.make));
    else sorted.sort((a, b) => `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`));
    return sorted;
  }, [byMake, model, chips, sort]);

  const chipLabels: Record<Chip, string> = {
    recent: t('chipRecent'),
    lowKm: t('chipLowKm'),
    sport: t('chipSport'),
    family: t('chipFamily'),
    economy: t('chipEconomy'),
  };

  function toggleChip(c: Chip) {
    if (c === 'lowKm') return;
    setChips((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  }

  /* The applied filters are shown as chips that can be taken off one at a time.
     A filter the visitor cannot see is a filter that leaves them lost, which is the
     one thing the owner asked this page not to do. */
  function setMakeParam(value: string | null) {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set('make', value);
    else url.searchParams.delete('make');
    window.history.replaceState(null, '', url.toString());
    window.dispatchEvent(new PopStateEvent('popstate'));
  }

  return (
    <>
      {/* The filter card sits over the bottom of the hero band, as in the
          reference. Only الماركة and الموديل have data behind them today, so the
          four controls the records do not fill are drawn disabled with the
          reason spelled out rather than opening an empty menu. */}
      <form className="cat-filters" id="filters" role="search">
        <div className="cat-row">
          <div className="cat-field">
            <label htmlFor="f-make">{t('brand')}</label>
            <select
              id="f-make"
              value={activeMake ?? ''}
              onChange={(e) => {
                setModel(null);
                setMakeParam(e.target.value || null);
              }}
            >
              <option value="">{t('allBrands')}</option>
              {makes.map((m) => (
                <option key={m} value={m.toLowerCase()}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="cat-field">
            <label htmlFor="f-model">{t('model')}</label>
            <select
              id="f-model"
              value={model ?? ''}
              onChange={(e) => setModel(e.target.value || null)}
              disabled={models.length === 0}
            >
              <option value="">{t('allModels')}</option>
              {models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="cat-field">
            <label htmlFor="f-fuel">{t('fuel')}</label>
            <select id="f-fuel" disabled title={t('noData')}>
              <option>{t('allFuels')}</option>
            </select>
            <span className="cat-why">{t('noDataShort')}</span>
          </div>

          <div className="cat-field">
            <label htmlFor="f-trans">{t('transmission')}</label>
            <select id="f-trans" disabled title={t('noData')}>
              <option>{t('allTrans')}</option>
            </select>
            <span className="cat-why">{t('noDataShort')}</span>
          </div>
        </div>

        <div className="cat-quick">
          <span className="cat-quick-label">{t('quick')}</span>
          {(Object.keys(chipLabels) as Chip[]).map((c) => (
            <button
              key={c}
              type="button"
              className="cat-chip"
              aria-pressed={c === 'lowKm' ? undefined : chips.includes(c)}
              aria-disabled={c === 'lowKm' ? true : undefined}
              title={c === 'lowKm' ? t('noMileage') : undefined}
              onClick={() => toggleChip(c)}
            >
              {chipLabels[c]}
            </button>
          ))}
        </div>

        {activeMake || model ? (
          <div className="cat-applied">
            <span className="cat-applied-label">{t('applied')}</span>
            {activeMake ? (
              <button
                type="button"
                className="v-chip"
                data-on="true"
                onClick={() => {
                  setModel(null);
                  setMakeParam(null);
                }}
                aria-label={`${t('removeFilter')}: ${activeMake}`}
              >
                {activeMake} <span aria-hidden="true">✕</span>
              </button>
            ) : null}
            {model ? (
              <button
                type="button"
                className="v-chip"
                data-on="true"
                onClick={() => setModel(null)}
                aria-label={`${t('removeFilter')}: ${model}`}
              >
                {model} <span aria-hidden="true">✕</span>
              </button>
            ) : null}
            <button
              type="button"
              className="cat-clear"
              onClick={() => {
                setModel(null);
                setMakeParam(null);
              }}
            >
              {t('clearAll')}
            </button>
          </div>
        ) : null}
      </form>

      <div className="cat-bar">
        <span className="cat-count">
          {t(countKey('showCount', locale, shown.length), { count: shown.length })}
        </span>
        <label className="cat-sort">
          {t('sortBy')}
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="newest">{t('sortNewest')}</option>
            <option value="oldest">{t('sortOldest')}</option>
            <option value="name">{t('sortName')}</option>
          </select>
        </label>
      </div>

      <div id="cat-results">
        {shown.length === 0 ? (
          <p className="cat-empty">{t('empty')}</p>
        ) : (
          <ul className="cat-grid">
            {shown.map((v, i) => {
              const photo = photos?.[v.id];
              const c = completeness?.[`${v.make.toLowerCase()}|${v.model.toLowerCase()}`];
              const credit = credits?.[v.id];
              const href = `/${locale}/cars/${v.id}`;
              return (
                <li key={v.id}>
                  <article className="v-card">
                    <div className="v-card-media">
                      <Link prefetch={false} href={href} className="v-card-media-link">
                        {photo ? (
                          <picture>
                            {PHOTO_META[photo] ? (
                              <source type="image/webp" srcSet={PHOTO_META[photo].webp} />
                            ) : null}
                            {/* The whole car stays in frame: the box fits the picture
                                rather than cropping it, which is the rule the owner set
                                for every car photograph on the site. */}
                            <img
                              src={photo}
                              alt={`${v.make} ${v.model} ${v.year || ''}`.trim()}
                              width={PHOTO_META[photo]?.w}
                              height={PHOTO_META[photo]?.h}
                              loading={i < 4 ? 'eager' : 'lazy'}
                              fetchPriority={i === 0 ? 'high' : 'auto'}
                              decoding="async"
                            />
                          </picture>
                        ) : (
                          <span className="v-card-nophoto">{t('noPhotoYet')}</span>
                        )}
                      </Link>
                      <FavoriteButton
                        car={{
                          id: v.id,
                          make: v.make,
                          model: v.model,
                          year: v.year,
                          trim: v.trim,
                          photo,
                        }}
                        labelSave={t('save')}
                        labelSaved={t('saved')}
                      />
                    </div>
                    <div className="v-card-body">
                      <h2 className="v-card-name">
                        <Link prefetch={false} href={href}>
                          <bdi>
                            {v.year ? `${v.year} ` : ''}
                            {v.make} {v.model}
                          </bdi>
                        </Link>
                      </h2>
                      {v.trim ? (
                        /* "MODEL-LEVEL" is the dataset's own placeholder for a row
                           the source published only at model level, with no trim.
                           It stays in the data; on the card it reads as a sentence. */
                        <p
                          className="v-card-trim"
                          dir={v.trim === 'MODEL-LEVEL' ? undefined : 'ltr'}
                        >
                          {v.trim === 'MODEL-LEVEL' ? t('modelLevel') : v.trim}
                        </p>
                      ) : null}
                      <ul className="v-card-chips">
                        <li
                          className="v-chip"
                          data-tone={v.verificationStatus === 'sourced' ? 'ok' : undefined}
                        >
                          {v.verificationStatus === 'sourced' ? t('sourced') : t('needsSource')}
                        </li>
                        {v.bodyStyle ? <li className="v-chip">{v.bodyStyle}</li> : null}
                        {c ? (
                          <li className="v-card-count">
                            <bdi dir="ltr">
                              {c.filled}/{c.total}
                            </bdi>{' '}
                            {t('specsComplete')}
                          </li>
                        ) : null}
                      </ul>
                      {photo ? <p className="v-card-note">{t('photoRepresentsModel')}</p> : null}
                      {credit ? (
                        /* CC BY-SA asks for the author, the licence and a link to
                           each. The licence name is the link, so the line stays one
                           line instead of repeating the name beside its own link. */
                        <p className="v-card-credit">
                          {t('photoBy', { author: credit.author })}{' '}
                          <a
                            href={credit.licenseUrl ?? credit.sourceUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                          >
                            {credit.license}
                          </a>{' '}
                          <a href={credit.sourceUrl} target="_blank" rel="noreferrer noopener">
                            {t('photoSource')}
                          </a>
                        </p>
                      ) : null}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

function readMake(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('make');
}

/** Applies the ?make= filter without useSearchParams. The hook suspends during prerender, which
 *  forces a Suspense boundary whose fallback is what ships in the HTML; React then replaces that
 *  whole subtree at hydration, and the replacement is charged to the largest-contentful paint of
 *  the first card heading. Reading the query after mount keeps the prerendered HTML final.
 *  The first client render is unfiltered, matching the HTML, so hydration never mismatches; the
 *  filter lands on the next paint. */
export default function CarsBrowser(props: Omit<Props, 'activeMake'>) {
  const [make, setMake] = useState<string | null>(null);

  // Runs after every render (a soft navigation re-renders this component), and setState with an
  // unchanged value is a no-op, so clicking a make link updates the filter without a loop.
  useEffect(() => {
    setMake(readMake());
  });

  useEffect(() => {
    const sync = () => setMake(readMake());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  return <CarsListView {...props} activeMake={make} />;
}

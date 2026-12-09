import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Badge, LevelBadge } from '@gap/ui';
import type { VehicleFacets, VehicleSummary } from '@/lib/api';

export type CarsFilters = {
  q: string;
  make: string;
  model: string;
  market: string;
  bodyStyle: string;
  fuel: string;
  transmission: string;
  drivetrain: string;
  yearFrom: string;
  yearTo: string;
  sort: string;
};

export const emptyFilters: CarsFilters = {
  q: '',
  make: '',
  model: '',
  market: '',
  bodyStyle: '',
  fuel: '',
  transmission: '',
  drivetrain: '',
  yearFrom: '',
  yearTo: '',
  sort: '',
};

/** The query string for a set of filters, with empty values dropped: a filter that was not
 *  chosen is not in the URL, so a shared link carries only what the visitor actually asked. */
export function carsHref(locale: string, filters: CarsFilters, page = 1): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set('page', String(page));
  const qs = params.toString();
  return `/${locale}/cars${qs ? `?${qs}` : ''}`;
}

type Props = {
  locale: string;
  items: VehicleSummary[];
  facets: VehicleFacets;
  filters: CarsFilters;
  total: number;
  page: number;
  pages: number;
};

/** The catalogue: a GET form (so it works without JavaScript and every state is a URL),
 *  the values it can offer read from the catalogue, and a card whose numbers come from the
 *  row itself. */
export async function CarsBrowser({ locale, items, facets, filters, total, page, pages }: Props) {
  const t = await getTranslations('cars');
  const select = (
    name: keyof CarsFilters,
    label: string,
    options: { value: string; label: string }[],
  ) => (
    <label className="filter-field">
      <span>{label}</span>
      <select name={name} defaultValue={filters[name]}>
        <option value="">{t('anyValue')}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );

  const models = facets.models.filter((m) => !filters.make || m.makeSlug === filters.make);

  return (
    <>
      <form className="filters" method="get" action={`/${locale}/cars`} role="search">
        <label className="filter-field filter-search">
          <span>{t('search')}</span>
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            placeholder={t('searchPlaceholder')}
            maxLength={80}
          />
        </label>
        {select(
          'market',
          t('market'),
          facets.markets.map((m) => ({ value: m.code, label: m.name })),
        )}
        {select(
          'make',
          t('make'),
          facets.brands.map((b) => ({ value: b.slug, label: b.name })),
        )}
        {select(
          'model',
          t('model'),
          models.map((m) => ({ value: m.slug, label: m.name })),
        )}
        {select(
          'bodyStyle',
          t('bodyStyle'),
          facets.bodyStyles.map((v) => ({ value: v, label: v })),
        )}
        {select(
          'fuel',
          t('fuel'),
          facets.fuels.map((v) => ({ value: v, label: v })),
        )}
        {select(
          'transmission',
          t('transmission'),
          facets.transmissions.map((v) => ({ value: v, label: v })),
        )}
        {select(
          'drivetrain',
          t('drivetrain'),
          facets.drivetrains.map((v) => ({ value: v, label: v })),
        )}
        <label className="filter-field">
          <span>{t('yearFrom')}</span>
          <input
            type="number"
            name="yearFrom"
            inputMode="numeric"
            min={1900}
            max={2100}
            defaultValue={filters.yearFrom}
          />
        </label>
        <label className="filter-field">
          <span>{t('yearTo')}</span>
          <input
            type="number"
            name="yearTo"
            inputMode="numeric"
            min={1900}
            max={2100}
            defaultValue={filters.yearTo}
          />
        </label>
        {select('sort', t('sort'), [
          { value: 'alphabetical', label: t('sortAlphabetical') },
          { value: 'relevance', label: t('sortRelevance') },
        ])}
        <div className="filter-actions">
          <button type="submit">{t('apply')}</button>
          <Link className="badge" href={`/${locale}/cars`}>
            {t('clear')}
          </Link>
        </div>
      </form>

      <p data-results-total={total}>{t('count', { count: total })}</p>

      {items.length === 0 ? (
        <div className="empty" data-empty="true">
          <p>
            <strong>{t('emptyTitle')}</strong>
          </p>
          <p>{t('emptyHint')}</p>
          <Link className="badge" href={`/${locale}/cars`}>
            {t('clear')}
          </Link>
        </div>
      ) : (
        <ul className="grid">
          {items.map((v) => (
            <li key={v.id}>
              <Link className="card" href={`/${locale}/cars/${v.id}`} data-car-card={v.id}>
                <h2 style={{ margin: 0 }}>
                  <bdi>
                    {v.make} {v.model}
                  </bdi>
                </h2>
                <p style={{ margin: '4px 0' }}>
                  <bdi>{v.year ?? t('yearUnknown')}</bdi>
                  {' · '}
                  <bdi>{v.marketName}</bdi>
                  {' · '}
                  <bdi>{v.fuel ?? t('fuelUnknown')}</bdi>
                </p>
                <LevelBadge level={v.contentLevel} label={t('level', { level: v.contentLevel })} />{' '}
                {/* The badge says what the row says. It is not printed for a row the
                    database does not mark verified. */}
                {v.verificationStatus === 'verified' && (
                  <Badge tone="verified" data-verified={v.id}>
                    {t('verified')}
                  </Badge>
                )}
                <p style={{ margin: '4px 0' }}>
                  <span data-spec-count={v.specCount}>{t('specs', { count: v.specCount })}</span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav className="pager" aria-label={t('pageOf', { page, pages })}>
          {page > 1 && (
            <Link className="badge" rel="prev" href={carsHref(locale, filters, page - 1)}>
              {t('previous')}
            </Link>
          )}
          <span>{t('pageOf', { page, pages })}</span>
          {page < pages && (
            <Link className="badge" rel="next" href={carsHref(locale, filters, page + 1)}>
              {t('next')}
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

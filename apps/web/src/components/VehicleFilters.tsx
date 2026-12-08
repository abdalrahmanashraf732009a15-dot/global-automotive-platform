import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { BrandSummary, VehicleFacets } from '@/lib/api';
import type { MarketSummary } from '@/lib/markets';
import { FUELS, SORTS, TRANSMISSIONS, type VehicleQuery } from '@/lib/vehicle-query';

type Props = {
  /** The route this form posts back to, for example /en/cars or /en/cars/market/eg. */
  basePath: string;
  query: VehicleQuery;
  brands: BrandSummary[];
  /** Omitted on a market page, where the market is the route and cannot be changed here. */
  markets?: MarketSummary[];
  /** The counts each filter offers, and the number of rows that publish no value for it. */
  facets?: VehicleFacets;
};

/**
 * The filters, as a plain GET form. Every field lands in the URL, the page reads the URL and
 * asks the API, so a filter works without JavaScript and a filtered list is a link someone can
 * send. The form submits to the same route it was rendered on, which keeps a market page inside
 * its market.
 *
 * The grid is one column on a phone and three from 1024 up (globals.css, .filters). Seven
 * controls on one line overflowed 390px in English and the whole page in Arabic; stacked
 * everywhere, the same form turned a desktop page into a phone layout. The breakpoint is the
 * fix for both, and it is the same form in both languages.
 */
/** The order a shopper expects shapes in, rather than the order the counts happen to sort to. */
const BODY_STYLE_ORDER = [
  'Sedan',
  'SUV',
  'Crossover',
  'Hatchback',
  'MPV',
  'Pickup',
  'Coupe',
  'Roadster',
];

/** One shape, one label, whatever case the row was imported with: the catalogue holds both
 *  "SUV" and "suv", and a shopper must not be offered the same body style twice. The API
 *  matches the filter case-insensitively, so the canonical value still finds both. */
const canonicalBodyStyle = (value: string): string => {
  const text = value.trim();
  const known = BODY_STYLE_ORDER.find((x) => x.toLowerCase() === text.toLowerCase());
  if (known) return known;
  return text ? text[0].toUpperCase() + text.slice(1).toLowerCase() : text;
};

export default function VehicleFilters({ basePath, query, brands, markets, facets }: Props) {
  const t = useTranslations('cars');
  const mergedBodyStyles = new Map<string, { value: string; count: number }>();
  for (const b of facets?.bodyStyle ?? []) {
    const value = canonicalBodyStyle(b.value);
    const key = value.toLowerCase();
    const prev = mergedBodyStyles.get(key);
    mergedBodyStyles.set(key, { value, count: (prev?.count ?? 0) + b.count });
  }
  const bodyStyles = [...mergedBodyStyles.values()].sort((a, b) => {
    const ia = BODY_STYLE_ORDER.indexOf(a.value);
    const ib = BODY_STYLE_ORDER.indexOf(b.value);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.value.localeCompare(b.value);
  });
  // A selected value that has no rows under the current filters still belongs in the list, or
  // the form would silently drop the filter the URL is carrying.
  if (
    query.bodyStyle &&
    !bodyStyles.some((b) => b.value.toLowerCase() === query.bodyStyle!.toLowerCase())
  ) {
    bodyStyles.push({ value: canonicalBodyStyle(query.bodyStyle), count: 0 });
  }
  const years = [...(facets?.year ?? [])].sort((a, b) => b.value - a.value);
  if (query.year !== undefined && !years.some((y) => y.value === query.year)) {
    years.push({ value: query.year, count: 0 });
  }
  const bodyStyleLabel = (value: string): string => {
    const canonical = canonicalBodyStyle(value);
    return t.has(`bodyStyle_${canonical}`) ? t(`bodyStyle_${canonical}`) : canonical;
  };
  return (
    <form
      method="get"
      action={basePath}
      role="search"
      aria-label={t('filters')}
      className="filters"
    >
      <p>
        <label htmlFor="q">{t('search')}</label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={query.q ?? ''}
          placeholder={t('searchPlaceholder')}
          maxLength={80}
        />
      </p>
      <p>
        <label htmlFor="make">{t('make')}</label>
        <select id="make" name="make" defaultValue={query.make ?? ''}>
          <option value="">{t('all')}</option>
          {brands.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
      </p>
      {markets ? (
        <p>
          <label htmlFor="market">{t('marketFilter')}</label>
          <select id="market" name="market" defaultValue={query.market ?? ''}>
            <option value="">{t('marketAll')}</option>
            {markets.map((m) => (
              <option key={m.code} value={m.code} disabled={!m.hasData}>
                {m.name}
              </option>
            ))}
          </select>
        </p>
      ) : null}
      <p>
        <label htmlFor="fuel">{t('fuel')}</label>
        <select id="fuel" name="fuel" defaultValue={query.fuel ?? ''}>
          <option value="">{t('fuelAny')}</option>
          {FUELS.map((f) => (
            <option key={f} value={f}>
              {t(`fuel_${f}`)}
            </option>
          ))}
        </select>
      </p>
      <p>
        <label htmlFor="transmission">{t('transmission')}</label>
        <select id="transmission" name="transmission" defaultValue={query.transmission ?? ''}>
          <option value="">{t('transmissionAny')}</option>
          {TRANSMISSIONS.map((x) => (
            <option key={x} value={x}>
              {t(`transmission_${x}`)}
            </option>
          ))}
        </select>
      </p>
      <p>
        <label htmlFor="bodyStyle">{t('bodyStyle')}</label>
        <select
          id="bodyStyle"
          name="bodyStyle"
          defaultValue={query.bodyStyle ? canonicalBodyStyle(query.bodyStyle) : ''}
        >
          <option value="">{t('bodyStyleAny')}</option>
          {bodyStyles.map((b) => (
            <option key={b.value} value={b.value}>
              {t('facetOption', { label: bodyStyleLabel(b.value), count: b.count })}
            </option>
          ))}
        </select>
        {facets && facets.bodyStyleMissing > 0 ? (
          <small className="facet-note">
            {t('bodyStyleMissing', { count: facets.bodyStyleMissing })}
          </small>
        ) : null}
      </p>
      <p>
        <label htmlFor="year">{t('year')}</label>
        <select id="year" name="year" defaultValue={query.year ?? ''}>
          <option value="">{t('yearAny')}</option>
          {years.map((y) => (
            <option key={y.value} value={y.value}>
              {t('facetOption', { label: String(y.value), count: y.count })}
            </option>
          ))}
        </select>
        {facets && facets.yearMissing > 0 ? (
          <small className="facet-note">{t('yearMissing', { count: facets.yearMissing })}</small>
        ) : null}
      </p>
      <p>
        <label htmlFor="sort">{t('sort')}</label>
        <select id="sort" name="sort" defaultValue={query.sort ?? 'relevance'}>
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {/* With no search term the API's relevance order is the make order, so the
                  option says what the list actually does instead of promising a ranking. */}
              {t(s === 'relevance' && !query.q ? 'sort_relevance_plain' : `sort_${s}`)}
            </option>
          ))}
        </select>
      </p>
      <p className="filters-actions">
        <button type="submit">{t('apply')}</button> <Link href={basePath}>{t('clear')}</Link>
      </p>
    </form>
  );
}

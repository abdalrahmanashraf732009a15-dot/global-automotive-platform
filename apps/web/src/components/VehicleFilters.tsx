import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { BrandSummary } from '@/lib/api';
import type { MarketSummary } from '@/lib/markets';
import { FUELS, SORTS, TRANSMISSIONS, type VehicleQuery } from '@/lib/vehicle-query';

type Props = {
  /** The route this form posts back to, for example /en/cars or /en/cars/market/eg. */
  basePath: string;
  query: VehicleQuery;
  brands: BrandSummary[];
  /** Omitted on a market page, where the market is the route and cannot be changed here. */
  markets?: MarketSummary[];
};

const field = { display: 'block', maxWidth: '22rem', width: '100%' } as const;

/**
 * The filters, as a plain GET form. Every field lands in the URL, the page reads the URL and
 * asks the API, so a filter works without JavaScript and a filtered list is a link someone can
 * send. The form submits to the same route it was rendered on, which keeps a market page inside
 * its market.
 *
 * One field per line, each label above its control. A single line of seven controls cannot fit
 * 390px in either direction, and in Arabic it did not fit 1440px either: the row overflowed the
 * page and the screenshot of it was clipped. Stacking costs nothing and reads the same in both
 * languages.
 */
export default function VehicleFilters({ basePath, query, brands, markets }: Props) {
  const t = useTranslations('cars');
  return (
    <form
      method="get"
      action={basePath}
      role="search"
      aria-label={t('filters')}
      style={{ maxWidth: '24rem' }}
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
          style={field}
        />
      </p>
      <p>
        <label htmlFor="make">{t('make')}</label>
        <select id="make" name="make" defaultValue={query.make ?? ''} style={field}>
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
          <select id="market" name="market" defaultValue={query.market ?? ''} style={field}>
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
        <select id="fuel" name="fuel" defaultValue={query.fuel ?? ''} style={field}>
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
        <select
          id="transmission"
          name="transmission"
          defaultValue={query.transmission ?? ''}
          style={field}
        >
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
        <input
          id="bodyStyle"
          name="bodyStyle"
          type="text"
          defaultValue={query.bodyStyle ?? ''}
          maxLength={40}
          style={field}
        />
      </p>
      <p>
        <label htmlFor="year">{t('year')}</label>
        <input
          id="year"
          name="year"
          type="number"
          inputMode="numeric"
          min={1900}
          max={2100}
          defaultValue={query.year ?? ''}
          style={field}
        />
      </p>
      <p>
        <label htmlFor="sort">{t('sort')}</label>
        <select id="sort" name="sort" defaultValue={query.sort ?? 'relevance'} style={field}>
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`sort_${s}`)}
            </option>
          ))}
        </select>
      </p>
      <p>
        <button type="submit">{t('apply')}</button> <Link href={basePath}>{t('clear')}</Link>
      </p>
    </form>
  );
}

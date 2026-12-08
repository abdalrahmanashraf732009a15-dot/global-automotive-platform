import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Badge } from '@gap/ui';
import type { StartingPrice, VehicleList, VehicleSummary } from '@/lib/api';
import { carCountLabel } from '@/lib/car-count';
import {
  currentPage,
  pageCount,
  vehicleHref,
  withPage,
  type VehicleQuery,
} from '@/lib/vehicle-query';

type Props = {
  locale: string;
  basePath: string;
  query: VehicleQuery;
  data: VehicleList;
};

/** A figure the source printed, in the currency it printed it in. Returns null when the row
 *  carries a currency but no amount, so the card shows nothing rather than a zero. */
function priceText(price: StartingPrice, locale: string): string | null {
  const amount = price.amountMin ?? price.amountMax;
  if (amount === null) return null;
  try {
    return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
      style: 'currency',
      currency: price.currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount} ${price.currency}`;
  }
}

/** The market names the catalogue serves, in Arabic. The database holds the English name
 *  only; a code with no Arabic name here falls back to the name the API sent. */
const MARKET_AR: Record<string, string> = {
  EG: 'مصر',
  SA: 'السعودية',
  AE: 'الإمارات',
  KW: 'الكويت',
  QA: 'قطر',
  BH: 'البحرين',
  OM: 'عمان',
  ME: 'الشرق الأوسط',
  DE: 'ألمانيا',
};

function marketLabel(locale: string, v: VehicleSummary): string {
  return locale === 'ar' ? (MARKET_AR[v.marketCode] ?? v.marketName) : v.marketName;
}

/** The name the reader's language wants: the Arabic name the manufacturer prints when the
 *  locale is Arabic and the row has one, the Latin name otherwise. A row with no Arabic name
 *  falls back to Latin rather than showing a gap. */
function carName(locale: string, v: VehicleSummary): string {
  const make = locale === 'ar' && v.makeNameAr ? v.makeNameAr : v.make;
  const model = locale === 'ar' && v.modelNameAr ? v.modelNameAr : v.model;
  return `${make} ${model}`;
}

/**
 * The list the API returned, rendered. The count is the API's total for the query, not the
 * number of cards on this page: the page holds `take` of them and the pager says where the rest
 * are.
 *
 * The headline is the car's name. The model year is a fact about the row, so it sits under the
 * name as a small line, and a row whose source publishes no year says so there instead of
 * putting "year not published" in the largest type on the card.
 */
export default function VehicleResults({ locale, basePath, query, data }: Props) {
  const t = useTranslations('cars');
  const page = currentPage(query);
  const pages = pageCount(data.total, data.take || query.take);

  return (
    <>
      <p>{carCountLabel(t, locale, data.total)}</p>
      {data.items.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <ul className="grid">
          {data.items.map((v) => {
            const price = v.startingPrice ? priceText(v.startingPrice, locale) : null;
            return (
              <li key={v.id}>
                <Link className="card" href={`/${locale}/cars/${v.id}`}>
                  <h2 style={{ margin: 0 }} dir="auto">
                    <bdi>{carName(locale, v)}</bdi>
                  </h2>
                  {/* Two markets can list the same car at different prices, so the card says
                      which market this row belongs to. */}
                  <p style={{ margin: '4px 0', fontSize: '0.85em' }} dir="auto">
                    <bdi>{marketLabel(locale, v)}</bdi>
                  </p>
                  {v.variant ? (
                    <p style={{ margin: '4px 0' }} dir="auto">
                      <bdi>{v.variant}</bdi>
                    </p>
                  ) : null}
                  <p style={{ margin: '4px 0', fontSize: '0.85em' }} dir="auto">
                    {v.year === null ? t('yearUnknown') : String(v.year)}
                  </p>
                  {v.verificationStatus === 'verified' ? (
                    <Badge tone="verified">{t('verified')}</Badge>
                  ) : (
                    <Badge tone="warning">{t('unverified')}</Badge>
                  )}{' '}
                  {/* A visitor reads how much of the sheet is published, not which internal
                      content level the row carries. */}
                  <span className="spec-count" dir="auto">
                    {t('specsPublished', { known: v.specsKnown, total: v.specsTotal })}
                  </span>
                  {price === null ? null : (
                    <p style={{ margin: '4px 0' }} dir="auto">
                      <bdi>{v.startingPrice?.isStarting ? t('priceFrom', { price }) : price}</bdi>
                    </p>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 ? (
        <nav className="pager" aria-label={t('pagination')}>
          {page > 1 ? (
            <Link href={vehicleHref(basePath, withPage(query, page - 1))}>{t('previous')}</Link>
          ) : null}{' '}
          <span>{t('page', { page, pages })}</span>{' '}
          {page < pages ? (
            <Link href={vehicleHref(basePath, withPage(query, page + 1))}>{t('next')}</Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Badge, LevelBadge } from '@gap/ui';
import type { StartingPrice, VehicleList } from '@/lib/api';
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

/**
 * The list the API returned, rendered. The count is the API's total for the query, not the
 * number of cards on this page: the page holds `take` of them and the pager says where the rest
 * are.
 */
export default function VehicleResults({ locale, basePath, query, data }: Props) {
  const t = useTranslations('cars');
  const page = currentPage(query);
  const pages = pageCount(data.total, data.take || query.take);

  return (
    <>
      <p>{t('count', { count: data.total })}</p>
      {data.items.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <ul className="grid">
          {data.items.map((v) => {
            const price = v.startingPrice ? priceText(v.startingPrice, locale) : null;
            return (
              <li key={v.id}>
                <Link className="card" href={`/${locale}/cars/${v.id}`}>
                  <h2 style={{ margin: 0 }}>
                    <bdi>
                      {v.year ?? t('yearUnknown')} {v.make} {v.model}
                    </bdi>
                  </h2>
                  <p style={{ margin: '4px 0' }}>
                    <bdi>{v.variant}</bdi>
                  </p>
                  <LevelBadge
                    level={v.contentLevel}
                    label={t('level', { level: v.contentLevel })}
                  />{' '}
                  <Badge tone="verified">{t('verified')}</Badge>{' '}
                  <span className="spec-count" dir="ltr">
                    {v.specsKnown}/{v.specsTotal} {t('specsComplete')}
                  </span>
                  {price === null ? null : (
                    <p style={{ margin: '4px 0' }}>
                      <bdi dir="ltr">
                        {v.startingPrice?.isStarting ? t('priceFrom', { price }) : price}
                      </bdi>
                    </p>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 ? (
        <nav aria-label={t('pagination')}>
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

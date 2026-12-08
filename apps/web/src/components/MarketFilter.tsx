import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { MarketSummary } from '@/lib/markets';

/**
 * The catalogue's market filter: plain links between statically generated pages, so it works
 * with JavaScript off and costs the current /cars page nothing.
 *
 * A market the catalogue has no rows for is still listed (the owner's scope is the seven) and
 * is marked as having no data yet, because a name in a filter is not coverage. The current
 * market is marked with aria-current rather than a different colour only.
 */
export async function MarketFilter({
  locale,
  markets,
  activeCode,
}: {
  locale: string;
  markets: MarketSummary[];
  activeCode: string | null;
}) {
  const t = await getTranslations('cars');
  const inScope = markets.filter((m) => m.inScope);
  return (
    <nav aria-label={t('marketFilter')} className="market-filter">
      <Link
        className="badge"
        href={`/${locale}/cars`}
        aria-current={activeCode ? undefined : 'page'}
      >
        {t('marketAll')}
      </Link>
      {inScope.map((m) => (
        <Link
          key={m.code}
          className="badge"
          href={`/${locale}/cars/market/${m.code.toLowerCase()}`}
          aria-current={activeCode === m.code ? 'page' : undefined}
          title={m.hasData ? undefined : t('marketNoData')}
        >
          {m.name}
          {m.hasData ? null : <span aria-hidden="true"> *</span>}
        </Link>
      ))}
      {inScope.some((m) => !m.hasData) ? (
        <p className="market-filter-note">{t('marketNoDataLegend')}</p>
      ) : null}
    </nav>
  );
}

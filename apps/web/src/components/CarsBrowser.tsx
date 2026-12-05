'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Badge, LevelBadge } from '@gap/ui';
import type { VehicleSummary } from '@/lib/api';

export type CompletenessMap = Record<string, { filled: number; total: number }>;

type Props = {
  locale: string;
  items: VehicleSummary[];
  makes: string[];
  activeMake: string | null;
  completeness?: CompletenessMap;
};

/** Pure presentational list: used by the server Suspense fallback (unfiltered)
 *  and by CarsBrowser after hydration (filters via ?make=). */
export function CarsListView({ locale, items, makes, activeMake, completeness }: Props) {
  const t = useTranslations('cars');
  const filtered = activeMake ? items.filter((v) => v.make.toLowerCase() === activeMake) : items;
  return (
    <>
      <p>{t('count', { count: filtered.length })}</p>
      <nav className="chips" aria-label={t('make')}>
        <Link className={activeMake ? 'badge' : 'badge is-active'} href={`/${locale}/cars`}>
          {t('all')}
        </Link>
        {makes.map((m) => (
          <Link
            key={m}
            className={activeMake === m.toLowerCase() ? 'badge is-active' : 'badge'}
            href={`/${locale}/cars?make=${encodeURIComponent(m.toLowerCase())}`}
          >
            {m}
          </Link>
        ))}
      </nav>
      {filtered.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <ul className="grid">
          {filtered.map((v) => (
            <li key={v.id}>
              <Link className="card" href={`/${locale}/cars/${v.id}`}>
                <h2 style={{ margin: 0 }}>
                  <bdi>
                    {v.year} {v.make} {v.model}
                  </bdi>
                </h2>
                <p style={{ margin: '4px 0' }}>
                  <bdi>{v.trim}</bdi>
                </p>
                <LevelBadge level={v.contentLevel} label={t('level', { level: v.contentLevel })} />{' '}
                <Badge tone="verified">{t('verified')}</Badge>
                {(() => {
                  const c = completeness?.[`${v.make.toLowerCase()}|${v.model.toLowerCase()}`];
                  if (!c) return null;
                  // Honest partial completeness: 11 of 34 fields, not a percentage that
                  // hides how much is missing.
                  return (
                    <>
                      {' '}
                      <span className="spec-count" dir="ltr">
                        {c.filled}/{c.total} {t('specsComplete')}
                      </span>
                    </>
                  );
                })()}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function CarsBrowser(props: Omit<Props, 'activeMake'>) {
  const make = useSearchParams().get('make');
  return <CarsListView {...props} activeMake={make} />;
}

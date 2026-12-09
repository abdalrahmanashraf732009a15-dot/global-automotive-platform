'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Badge, LevelBadge } from '@gap/ui';
import { StateBlock } from '@/components/StateBlock';
import { filterByMake } from '@/lib/car-filter';
import type { VehicleSummary } from '@/lib/api';

export type CompletenessMap = Record<string, { filled: number; total: number }>;

type Props = {
  locale: string;
  items: VehicleSummary[];
  makes: string[];
  activeMake: string | null;
  completeness?: CompletenessMap;
};

/** Pure presentational list: rendered on the server for the full list, and again after the
 *  ?make= filter is read on the client. */
export function CarsListView({ locale, items, makes, activeMake, completeness }: Props) {
  const t = useTranslations('cars');
  const states = useTranslations('states');
  const filtered = filterByMake(items, activeMake);
  return (
    <>
      <p>{t('count', { count: filtered.length })}</p>
      <nav aria-label={t('make')}>
        <Link className="badge" href={`/${locale}/cars`}>
          {t('all')}
        </Link>
        {makes.map((m) => (
          <Link
            key={m}
            className="badge"
            href={`/${locale}/cars?make=${encodeURIComponent(m.toLowerCase())}`}
          >
            {m}
          </Link>
        ))}
      </nav>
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
              <Link className="btn ghost" href={`/${locale}/cars`}>
                {states('clearFilters')}
              </Link>
            }
          />
        )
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

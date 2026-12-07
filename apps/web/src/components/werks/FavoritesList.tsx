'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { readSaved, removeSaved, SAVED_EVENT, type SavedCar } from '@/lib/favorites';

/* The saved cars, read from this browser. The list is empty on the server and
   filled after mount, because localStorage does not exist during prerender. */
export function FavoritesList({ locale }: { locale: string }) {
  const t = useTranslations('favorites');
  const [cars, setCars] = useState<SavedCar[] | null>(null);

  useEffect(() => {
    const sync = () => setCars(readSaved());
    sync();
    window.addEventListener(SAVED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SAVED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  if (cars === null) return null;

  if (cars.length === 0) {
    return (
      <div className="fav-empty">
        <p>{t('empty')}</p>
        <Link className="car-cta" href={`/${locale}/cars`}>
          {t('emptyCta')}
        </Link>
      </div>
    );
  }

  return (
    <ul className="cat-grid">
      {cars.map((v) => (
        <li key={v.id}>
          <article className="car-card">
            <div className="car-card-head">
              <button
                type="button"
                className="fav-btn"
                aria-label={t('remove')}
                onClick={() => removeSaved(v.id)}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M12 20.5s-7.5-4.6-7.5-9.6A4.4 4.4 0 0 1 12 8a4.4 4.4 0 0 1 7.5 2.9c0 5-7.5 9.6-7.5 9.6Z"
                    fill="currentColor"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
            {v.photo ? (
              <div className="car-media">
                <img src={v.photo} alt={`${v.make} ${v.model} ${v.year}`} loading="lazy" />
              </div>
            ) : null}
            <h2 className="car-name">
              <bdi>
                {v.make} {v.model}
              </bdi>
            </h2>
            <p className="car-year" dir="ltr">
              {v.year}
            </p>
            {v.trim ? (
              <ul className="car-specs">
                <li>
                  <bdi>{v.trim}</bdi>
                </li>
              </ul>
            ) : null}
            <Link className="car-cta" href={`/${locale}/cars/${v.id}`}>
              {t('details')}
            </Link>
          </article>
        </li>
      ))}
    </ul>
  );
}

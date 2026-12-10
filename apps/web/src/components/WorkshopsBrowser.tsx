'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { StateBlock } from '@/components/StateBlock';
import {
  CERTIFICATIONS,
  PAGE_SIZE,
  RADII_KM,
  SERVICE_CATEGORIES,
  SPECIALTIES,
  citiesOf,
  countriesOf,
  type Certification,
  type ServiceCategory,
  type Specialty,
  type Workshop,
} from '@/lib/workshops';

/**
 * The workshops directory: the reference's frame around whatever records exist.
 *
 * Every control here filters the real list, so with no records it honestly
 * returns nothing and the results area says so. Nothing is disabled, nothing
 * counts a workshop that is not there, and the pagination only appears once
 * there is more than one page of them.
 */
export function WorkshopsBrowser({ workshops }: { workshops: Workshop[] }) {
  const t = useTranslations('pages.workshops');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [radius, setRadius] = useState<string>('');
  const [query, setQuery] = useState('');
  const [services, setServices] = useState<ServiceCategory[]>([]);
  const [certification, setCertification] = useState<Certification | 'all'>('all');
  const [minRating, setMinRating] = useState(0);
  const [availability, setAvailability] = useState<string[]>([]);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [page, setPage] = useState(1);
  const [mapNote, setMapNote] = useState(false);

  const countries = useMemo(() => countriesOf(workshops), [workshops]);
  const cities = useMemo(() => citiesOf(workshops, country), [workshops, country]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workshops.filter((w) => {
      if (country && w.country !== country) return false;
      if (city && w.city !== city) return false;
      if (radius && w.distanceKm != null && w.distanceKm > Number(radius)) return false;
      if (services.length && !services.every((s) => w.services.includes(s))) return false;
      if (certification !== 'all' && w.certification !== certification) return false;
      if (minRating && (w.rating == null || w.rating < minRating)) return false;
      if (availability.includes('bookable') && !w.bookableOnline) return false;
      if (availability.includes('mobile') && !w.mobileService) return false;
      if (specialties.length && !specialties.every((s) => w.specialties.includes(s))) return false;
      if (q) {
        const hay = [w.name, w.city, w.district ?? '', w.street ?? '', ...w.services]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    workshops,
    country,
    city,
    radius,
    query,
    services,
    certification,
    minRating,
    availability,
    specialties,
  ]);

  const pages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = results.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const toggle = <T,>(list: T[], value: T, set: (next: T[]) => void) => {
    set(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const reset = () => {
    setCountry('');
    setCity('');
    setRadius('');
    setQuery('');
    setServices([]);
    setCertification('all');
    setMinRating(0);
    setAvailability([]);
    setSpecialties([]);
    setPage(1);
  };

  return (
    <>
      <form
        className="ws-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
        }}
      >
        <label className="ws-field">
          <span>{t('country')}</span>
          <select
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setCity('');
            }}
          >
            <option value="">{t('anyCountry')}</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="ws-field">
          <span>{t('city')}</span>
          <select value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">{t('anyCity')}</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="ws-field ws-field-sm">
          <span>{t('radius')}</span>
          <select value={radius} onChange={(e) => setRadius(e.target.value)}>
            <option value="">{t('anyRadius')}</option>
            {RADII_KM.map((r) => (
              <option key={r} value={r}>
                {t('radiusKm', { km: r })}
              </option>
            ))}
          </select>
        </label>
        <label className="ws-search">
          <span className="sr-only">{t('search')}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
          />
        </label>
        <button className="btn primary ws-go" type="submit">
          {t('searchButton')}
        </button>
        <p className="ws-count" aria-live="polite">
          <b dir="ltr">{results.length}</b> <span>{t('countLabel')}</span>
        </p>
        <button
          className="btn ghost ws-map"
          type="button"
          aria-expanded={mapNote}
          onClick={() => setMapNote((v) => !v)}
        >
          {t('viewOnMap')}
        </button>
      </form>
      {mapNote ? <p className="ws-note">{t('mapNote')}</p> : null}

      <div className="ws-layout">
        <aside className="ws-rail" aria-label={t('railTitle')}>
          <div className="ws-rail-head">
            <h2>{t('railTitle')}</h2>
            <button type="button" className="ws-reset" onClick={reset}>
              {t('reset')}
            </button>
          </div>

          <div className="ws-group" role="group" aria-labelledby="wsg-groupservices">
            <h3 id="wsg-groupservices">{t('groupServices')}</h3>
            {SERVICE_CATEGORIES.map((s) => (
              <label key={s} className="ws-check">
                <input
                  type="checkbox"
                  checked={services.includes(s)}
                  onChange={() => toggle(services, s, setServices)}
                />
                <span>{t(`service.${s}`)}</span>
              </label>
            ))}
          </div>

          <div className="ws-group" role="group" aria-labelledby="wsg-groupcertification">
            <h3 id="wsg-groupcertification">{t('groupCertification')}</h3>
            <label className="ws-check">
              <input
                type="radio"
                name="cert"
                checked={certification === 'all'}
                onChange={() => setCertification('all')}
              />
              <span>{t('certAll')}</span>
            </label>
            {CERTIFICATIONS.map((c) => (
              <label key={c} className="ws-check">
                <input
                  type="radio"
                  name="cert"
                  checked={certification === c}
                  onChange={() => setCertification(c)}
                />
                <span>{t(`cert.${c}`)}</span>
              </label>
            ))}
          </div>

          <div className="ws-group" role="group" aria-labelledby="wsg-groupratings">
            <h3 id="wsg-groupratings">{t('groupRatings')}</h3>
            {[4.5, 4, 3.5].map((r) => (
              <label key={r} className="ws-check">
                <input
                  type="radio"
                  name="rating"
                  checked={minRating === r}
                  onChange={() => setMinRating(minRating === r ? 0 : r)}
                />
                <span dir="ltr">{r}+</span>
              </label>
            ))}
          </div>

          <div className="ws-group" role="group" aria-labelledby="wsg-groupavailability">
            <h3 id="wsg-groupavailability">{t('groupAvailability')}</h3>
            <label className="ws-check">
              <input
                type="checkbox"
                checked={availability.includes('bookable')}
                onChange={() => toggle(availability, 'bookable', setAvailability)}
              />
              <span>{t('bookableOnline')}</span>
            </label>
            <label className="ws-check">
              <input
                type="checkbox"
                checked={availability.includes('mobile')}
                onChange={() => toggle(availability, 'mobile', setAvailability)}
              />
              <span>{t('mobileService')}</span>
            </label>
          </div>

          <div className="ws-group" role="group" aria-labelledby="wsg-groupspecialties">
            <h3 id="wsg-groupspecialties">{t('groupSpecialties')}</h3>
            {SPECIALTIES.map((s) => (
              <label key={s} className="ws-check">
                <input
                  type="checkbox"
                  checked={specialties.includes(s)}
                  onChange={() => toggle(specialties, s, setSpecialties)}
                />
                <span>{t(`specialty.${s}`)}</span>
              </label>
            ))}
          </div>
        </aside>

        <div className="ws-results">
          {visible.length ? (
            <ul className="ws-grid">
              {visible.map((w) => (
                <li key={w.id}>
                  <article className="ws-card">
                    <div className="ws-card-media">
                      {w.photoPath ? (
                        <img src={w.photoPath} alt="" width={640} height={400} loading="lazy" />
                      ) : (
                        <span className="ws-card-media-none" aria-hidden="true" />
                      )}
                    </div>
                    <div className="ws-card-body">
                      <p className="ws-card-badge">
                        <span>{t(`cert.${w.certification}`)}</span>
                        {w.rating != null ? (
                          <span className="ws-card-rating" dir="ltr">
                            {w.rating.toFixed(1)}
                            {w.reviewCount != null ? ` (${w.reviewCount})` : ''}
                          </span>
                        ) : null}
                      </p>
                      <h3>{w.name}</h3>
                      <p className="ws-card-place">
                        {[w.district, w.city, w.country].filter(Boolean).join(', ')}
                        {w.distanceKm != null ? ` · ${t('kmAway', { km: w.distanceKm })}` : ''}
                      </p>
                      <p className="ws-card-tags">
                        {w.services.slice(0, 3).map((s) => (
                          <span key={s}>{t(`service.${s}`)}</span>
                        ))}
                      </p>
                      {w.nextSlot ? (
                        <p className="ws-card-slot">{t('nextSlot', { slot: w.nextSlot })}</p>
                      ) : null}
                      <div className="ws-card-actions">
                        <a className="btn ghost" href={`/${w.slug}`}>
                          {t('viewProfile')}
                        </a>
                        {w.bookableOnline && w.bookingUrl ? (
                          <a className="btn primary" href={w.bookingUrl} rel="nofollow noopener">
                            {t('bookAppointment')}
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <div className="ws-empty">
              <StateBlock kind="empty" title={t('state.title')} body={t('state.body')} />
              <p className="sect-note">{t('stateNote')}</p>
            </div>
          )}

          {pages > 1 ? (
            <nav className="ws-pager" aria-label={t('pagerLabel')}>
              <button
                type="button"
                className="btn ghost"
                disabled={current === 1}
                onClick={() => setPage(current - 1)}
              >
                {t('previous')}
              </button>
              <ol>
                {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                  <li key={n}>
                    <button
                      type="button"
                      className={n === current ? 'ws-page ws-page-on' : 'ws-page'}
                      aria-current={n === current ? 'page' : undefined}
                      onClick={() => setPage(n)}
                    >
                      {n}
                    </button>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                className="btn ghost"
                disabled={current === pages}
                onClick={() => setPage(current + 1)}
              >
                {t('next')}
              </button>
            </nav>
          ) : null}
        </div>
      </div>
    </>
  );
}

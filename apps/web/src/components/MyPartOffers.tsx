'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { photoDisplayUrl, uploadedPhotoRef } from '@/lib/photo-url';

interface MyOffer {
  id: string;
  status: string;
  market_name: string;
  manufacturer: string;
  price_amount: string;
  currency_code: string;
  completeness: number;
  review_note: string | null;
  expires_at: string | null;
  photos?: { kind: string; url: string }[];
}

type Action = 'submit' | 'confirm-availability' | 'sold';

/** A published offer past its 30 days is out of search already, sweep or not. */
export function isPastWindow(offer: Pick<MyOffer, 'status' | 'expires_at'>, now = Date.now()) {
  return (
    offer.status === 'published' &&
    offer.expires_at !== null &&
    new Date(offer.expires_at).getTime() <= now
  );
}

/** The dealer's own offers with the lifecycle actions: submit a draft (or an
 *  expired offer) for review, «لسه متوفرة» confirm availability (restarts
 *  the 30-day clock), and «اتباعت» mark sold (terminal, confirmed first).
 *  Every action reports back: a silent button is a broken button. */
export function MyPartOffers() {
  const t = useTranslations('partsMarket');
  const locale = useLocale();
  const [offers, setOffers] = useState<MyOffer[] | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'signed-out' | 'error' | 'ready'>(
    'loading',
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyPhoto, setBusyPhoto] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/part-offers/my-offers');
      if (res.status === 401) {
        setLoadState('signed-out');
        return;
      }
      if (!res.ok) {
        setLoadState('error');
        return;
      }
      setOffers((await res.json()) as MyOffer[]);
      setLoadState('ready');
    } catch {
      setLoadState('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(offer: MyOffer, action: Action) {
    if (action === 'sold' && !window.confirm(t('soldConfirm'))) return;
    setBusyId(offer.id);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/part-offers/offer/${offer.id}/${action}`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!res.ok) {
        setError(t('actionError'));
        return;
      }
      if (action === 'confirm-availability') setNotice(t('confirmDone'));
      if (action === 'sold') setNotice(t('soldDone'));
      await load();
    } catch {
      setError(t('actionError'));
    } finally {
      setBusyId(null);
    }
  }

  /** حذف صورة من عرضي: deletes the uploaded file on the server (the API
   *  checks it is this dealer's photo and detaches it from the offer). */
  async function deletePhoto(url: string) {
    const ref = uploadedPhotoRef(url);
    if (!ref || busyPhoto) return;
    if (!window.confirm(t('deletePhotoConfirm'))) return;
    setBusyPhoto(url);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(ref.proxyUrl, {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!res.ok) throw new Error('delete');
      setNotice(t('photoDeleted'));
      await load();
    } catch {
      setError(t('photoDeleteError'));
    } finally {
      setBusyPhoto(null);
    }
  }

  /* Loading, signed-out, failure and a genuinely empty list are four
     different answers; collapsing them into a missing section told a
     dealer with offers that they had none whenever the API hiccuped. */
  if (loadState !== 'ready' || !offers || offers.length === 0) {
    return (
      <section>
        <h2>{t('myOffers')}</h2>
        {notice ? (
          <p role="status" aria-live="polite">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p role="alert" aria-live="assertive">
            {error}
          </p>
        ) : null}
        {loadState === 'loading' ? (
          <p role="status" aria-busy="true">
            {t('myOffersLoading')}
          </p>
        ) : loadState === 'signed-out' ? (
          <p>
            {t('myOffersSignIn')}{' '}
            <Link className="btn ghost" href={`/${locale}/sign-in?next=/${locale}/parts/my-offers`}>
              {t('signIn')}
            </Link>
          </p>
        ) : loadState === 'error' ? (
          <p role="alert">
            {t('myOffersLoadError')}{' '}
            <button type="button" onClick={() => void load()}>
              {t('retry')}
            </button>
          </p>
        ) : (
          <p>{t('myOffersEmpty')}</p>
        )}
      </section>
    );
  }
  const statusLabel = (offer: MyOffer, expired: boolean) =>
    expired
      ? t('expiredLabel')
      : offer.status === 'draft'
        ? t('offerStatusDraft')
        : offer.status === 'in_review'
          ? t('offerStatusInReview')
          : offer.status === 'published'
            ? t('offerStatusPublished')
            : offer.status === 'sold'
              ? t('offerStatusSold')
              : offer.status === 'suspended'
                ? t('offerStatusSuspended')
                : offer.status;
  const visibleOffers = offers.filter((offer) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'expired') return offer.status === 'expired' || isPastWindow(offer);
    return offer.status === statusFilter && !isPastWindow(offer);
  });
  return (
    <section className="market-card market-my-offers">
      <h2>{t('myOffers')}</h2>
      <p>
        {t('myOffersSummary', {
          total: offers.length,
          published: offers.filter((o) => o.status === 'published' && !isPastWindow(o)).length,
          inReview: offers.filter((o) => o.status === 'in_review').length,
          draft: offers.filter((o) => o.status === 'draft').length,
        })}
      </p>
      {notice ? (
        <p role="status" aria-live="polite">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" aria-live="assertive">
          {error}
        </p>
      ) : null}
      <label className="market-filter">
        {t('myOffersFilter')}
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">{t('allOffers')}</option>
          <option value="draft">{t('offerStatusDraft')}</option>
          <option value="in_review">{t('offerStatusInReview')}</option>
          <option value="published">{t('offerStatusPublished')}</option>
          <option value="sold">{t('offerStatusSold')}</option>
          <option value="suspended">{t('offerStatusSuspended')}</option>
          <option value="expired">{t('offerStatusExpired')}</option>
        </select>
      </label>
      <ul className="market-offer-list">
        {visibleOffers.map((offer) => {
          const pastWindow = isPastWindow(offer);
          const expired = offer.status === 'expired' || pastWindow;
          const busy = busyId === offer.id;
          return (
            <li className="market-offer-card" key={offer.id}>
              <strong>{offer.market_name}</strong> · {offer.manufacturer} · {offer.price_amount}{' '}
              {offer.currency_code} · {statusLabel(offer, expired)} ·{' '}
              {t('completeness', { score: offer.completeness })}
              {offer.expires_at && !expired
                ? ` · ${t('expires', { date: new Date(offer.expires_at).toLocaleDateString() })}`
                : ''}
              {offer.review_note ? ` · ${offer.review_note}` : ''}
              {offer.photos?.length ? (
                <span>
                  {offer.photos.map((photo) => (
                    <span key={photo.url}>
                      <img
                        src={photoDisplayUrl(photo.url)}
                        alt={photo.kind}
                        width={48}
                        height={48}
                        loading="lazy"
                      />
                      {uploadedPhotoRef(photo.url) && offer.status !== 'published' ? (
                        <button
                          type="button"
                          disabled={busyPhoto === photo.url}
                          onClick={() => void deletePhoto(photo.url)}
                        >
                          {busyPhoto === photo.url ? t('actionBusy') : t('deletePhoto')}
                        </button>
                      ) : null}
                    </span>
                  ))}
                </span>
              ) : null}
              {offer.status === 'published' && !pastWindow ? (
                <Link className="btn ghost" href={`/${locale}/parts/offers/${offer.id}`}>
                  {t('viewOffer')}
                </Link>
              ) : null}
              {offer.status === 'draft' ? (
                <button type="button" disabled={busy} onClick={() => act(offer, 'submit')}>
                  {busy ? t('actionBusy') : t('submitReview')}
                </button>
              ) : null}
              {expired ? (
                <>
                  <button type="button" disabled={busy} onClick={() => act(offer, 'submit')}>
                    {busy ? t('actionBusy') : t('reviewAgain')}
                  </button>
                  <button type="button" disabled={busy} onClick={() => act(offer, 'sold')}>
                    {busy ? t('actionBusy') : t('markSold')}
                  </button>
                </>
              ) : null}
              {offer.status === 'published' && !pastWindow ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act(offer, 'confirm-availability')}
                  >
                    {busy ? t('actionBusy') : t('confirmAvailability')}
                  </button>
                  <button type="button" disabled={busy} onClick={() => act(offer, 'sold')}>
                    {busy ? t('actionBusy') : t('markSold')}
                  </button>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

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
  const [offers, setOffers] = useState<MyOffer[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/part-offers/my-offers');
      setOffers(res.ok ? ((await res.json()) as MyOffer[]) : []);
    } catch {
      setOffers([]);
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

  if (!offers || offers.length === 0) return null;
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
      <ul>
        {offers.map((offer) => {
          const pastWindow = isPastWindow(offer);
          const expired = offer.status === 'expired' || pastWindow;
          const busy = busyId === offer.id;
          return (
            <li key={offer.id}>
              <strong>{offer.market_name}</strong> · {offer.manufacturer} · {offer.price_amount}{' '}
              {offer.currency_code} · {expired ? t('expiredLabel') : offer.status} ·{' '}
              {t('completeness', { score: offer.completeness })}
              {offer.expires_at && !expired
                ? ` · ${t('expires', { date: new Date(offer.expires_at).toLocaleDateString() })}`
                : ''}
              {offer.review_note ? ` · ${offer.review_note}` : ''}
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

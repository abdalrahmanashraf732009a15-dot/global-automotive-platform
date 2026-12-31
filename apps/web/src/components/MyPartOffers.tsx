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

/** The dealer's own offers with the three lifecycle actions: submit a draft
 *  for review, confirm availability (restarts the 30-day clock), mark sold. */
export function MyPartOffers() {
  const t = useTranslations('partsMarket');
  const [offers, setOffers] = useState<MyOffer[] | null>(null);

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

  async function act(id: string, action: 'submit' | 'confirm-availability' | 'sold') {
    await fetch(`/api/part-offers/offer/${id}/${action}`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    void load();
  }

  if (!offers || offers.length === 0) return null;
  return (
    <section>
      <h2>{t('myOffers')}</h2>
      <ul>
        {offers.map((offer) => (
          <li key={offer.id}>
            <strong>{offer.market_name}</strong> · {offer.manufacturer} · {offer.price_amount}{' '}
            {offer.currency_code} · {offer.status} ·{' '}
            {t('completeness', { score: offer.completeness })}
            {offer.expires_at
              ? ` · ${t('expires', { date: new Date(offer.expires_at).toLocaleDateString() })}`
              : ''}
            {offer.review_note ? ` · ${offer.review_note}` : ''}
            {offer.status === 'draft' || offer.status === 'expired' ? (
              <button type="button" onClick={() => act(offer.id, 'submit')}>
                {t('submitReview')}
              </button>
            ) : null}
            {offer.status === 'published' ? (
              <>
                <button type="button" onClick={() => act(offer.id, 'confirm-availability')}>
                  {t('confirmAvailability')}
                </button>
                <button type="button" onClick={() => act(offer.id, 'sold')}>
                  {t('markSold')}
                </button>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

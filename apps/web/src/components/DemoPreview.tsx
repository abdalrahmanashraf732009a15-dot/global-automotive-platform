'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { DEMO_OFFERS, demoDealerOffers } from '@/lib/demo-preview';

/**
 * Demo-preview surfaces (owner direction, 2027-01-02): the notifications
 * centre and the dealer dashboard, working on the labelled sample only.
 * State is in-memory for the visit; nothing is stored, sent or mixed
 * with real accounts, offers or events. Rendered only where
 * demoPreviewEnabled() is true, which production never is.
 */

type DemoTab = 'all' | 'offers' | 'community' | 'system';

export function DemoNotifications({ locale }: { locale: string }) {
  const v = useTranslations('vision');
  const [tab, setTab] = useState<DemoTab>('all');
  const [read, setRead] = useState<ReadonlySet<string>>(new Set());
  const [settings, setSettings] = useState<Record<string, boolean>>({
    offers: true,
    community: true,
    system: true,
  });
  const items = useMemo(
    () =>
      (['offers', 'community', 'system'] as const).flatMap((kind) =>
        [1, 2, 3].map((n) => ({
          id: `demo-notif-${kind}-${n}`,
          kind,
          title:
            kind === 'offers'
              ? v('demoNotifOfferTitle')
              : kind === 'community'
                ? v('demoNotifCommunityTitle')
                : v('demoNotifSystemTitle'),
          body:
            kind === 'offers'
              ? v('demoNotifOfferBody')
              : kind === 'community'
                ? v('demoNotifCommunityBody')
                : v('demoNotifSystemBody'),
        })),
      ),
    [v],
  );
  const visible = items.filter((item) => tab === 'all' || item.kind === tab);
  const unread = items.filter((item) => !read.has(item.id)).length;
  const tabs: [DemoTab, string][] = [
    ['all', v('visualNotificationsAll')],
    ['offers', v('visualNotificationsOffers')],
    ['community', v('visualNotificationsCommunity')],
    ['system', v('visualNotificationsSystem')],
  ];
  return (
    <>
      <p className="vv-demo-banner" role="note">
        <strong>{v('demoBannerTitle')}</strong> — {v('demoBannerBody')}
      </p>
      <div className="vv-tabs" role="tablist" aria-label={v('visualNotificationsTitle')}>
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? 'vv-tab is-on' : 'vv-tab'}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="btn ghost"
          onClick={() => setRead(new Set(items.map((item) => item.id)))}
        >
          {v('visualNotificationsMarkAll')}
        </button>
      </div>
      <div className="vv-notif-layout">
        <div className="vv-notif-list">
          <ul className="vv-card-grid">
            {visible.map((item) => (
              <li key={item.id}>
                <article className="vv-offer-card">
                  <span className="vv-demo-badge">{v('demoBadge')}</span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <div className="vv-card-foot">
                    <button
                      type="button"
                      className="btn ghost"
                      disabled={read.has(item.id)}
                      onClick={() => setRead(new Set(read).add(item.id))}
                    >
                      {v('visualNotificationsMarkAll')}
                    </button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </div>
        <aside className="vv-rail" aria-label={v('visualNotificationsSummary')}>
          <section className="vv-rail-card">
            <h2>{v('visualNotificationsSummary')}</h2>
            <p>
              {v('visualNotificationsUnread')}: {unread}
            </p>
            {tabs.slice(1).map(([key, label]) => (
              <p key={key}>
                {label}: {items.filter((i) => i.kind === key && !read.has(i.id)).length}
              </p>
            ))}
          </section>
          <section className="vv-rail-card" aria-label={v('visualNotificationsSettings')}>
            <h2>{v('visualNotificationsSettings')}</h2>
            {tabs.slice(1).map(([key, label]) => (
              <label key={key} className="vv-switch-row">
                {label}
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) => setSettings({ ...settings, [key]: e.target.checked })}
                />
              </label>
            ))}
          </section>
        </aside>
      </div>
      <p>
        <Link href={`/${locale}/parts`}>{v('visualBrowseParts')}</Link>
      </p>
    </>
  );
}

export function DemoDealerDashboard({ locale }: { locale: string }) {
  const v = useTranslations('vision');
  const market = useTranslations('partsMarket');
  const [dealerIndex, setDealerIndex] = useState(1);
  const [sold, setSold] = useState<ReadonlySet<string>>(new Set());
  const offers = demoDealerOffers(dealerIndex);
  return (
    <>
      <p className="vv-demo-banner" role="note">
        <strong>{v('demoBannerTitle')}</strong> — {v('demoBannerBody')}
      </p>
      <label>
        {v('demoDealerName', { n: dealerIndex })}
        <select
          value={dealerIndex}
          onChange={(e) => setDealerIndex(Number(e.target.value))}
          aria-label={v('demoDashboardTitle')}
        >
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {v('demoDealerName', { n })}
            </option>
          ))}
        </select>
      </label>
      <p aria-live="polite">
        {v('demoOffersFound', { count: offers.length })} · {DEMO_OFFERS.length}
      </p>
      <ul className="vv-card-grid">
        {offers.map((offer) => (
          <li key={offer.id}>
            <article className="vv-offer-card">
              <span className="vv-demo-badge">{v('demoBadge')}</span>
              <h3>
                <Link href={`/${locale}/parts/offers/${offer.id}`}>
                  {v('demoOfferName', {
                    type: v(`demoPartTypes.${offer.typeCode}` as never),
                    n: offer.variant,
                  })}
                </Link>
              </h3>
              <p>
                {offer.carBrand} {offer.carModel} {offer.yearFrom}–{offer.yearTo} ·{' '}
                {v(offer.cityKey as never)} · {market('quantity')}: {offer.quantity}
              </p>
              <div className="vv-card-foot">
                <button
                  type="button"
                  className="btn ghost"
                  aria-pressed={sold.has(offer.id)}
                  onClick={() => {
                    const next = new Set(sold);
                    if (next.has(offer.id)) next.delete(offer.id);
                    else next.add(offer.id);
                    setSold(next);
                  }}
                >
                  {market('sold')}
                </button>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </>
  );
}

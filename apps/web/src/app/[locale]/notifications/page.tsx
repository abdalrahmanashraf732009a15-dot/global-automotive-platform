import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { LockIcon, PageHero } from '@/components/ApprovedVisual';
import { DemoNotifications } from '@/components/DemoPreview';
import { demoPreviewEnabled } from '@/lib/demo-preview';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const v = await getTranslations({ locale, namespace: 'vision' });
  return {
    title: v('visualNotificationsTitle'),
    description: v('visualNotificationsLead'),
    robots: { index: false, follow: false },
  };
}

/**
 * Notifications centre (approved design 18): tabs, summary/settings rail and
 * the list frame, locked/empty by decision until accounts open. No invented
 * notification, count or toggle state is shown; every control is disabled.
 */
export default async function NotificationsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const v = await getTranslations('vision');
  if (demoPreviewEnabled()) {
    return (
      <PageShell>
        <PageHero title={v('visualNotificationsTitle')} lead={v('visualNotificationsLead')} />
        <DemoNotifications locale={locale} />
      </PageShell>
    );
  }
  const tabs = [
    v('visualNotificationsAll'),
    v('visualNotificationsOffers'),
    v('visualNotificationsCommunity'),
    v('visualNotificationsSystem'),
  ];
  const settings = [
    v('visualNotificationsOffers'),
    v('visualNotificationsCommunity'),
    v('visualNotificationsSystem'),
  ];

  return (
    <PageShell>
      <PageHero
        eyebrow={v('visualLockedBadge')}
        title={v('visualNotificationsTitle')}
        lead={v('visualNotificationsLead')}
        actions={
          <button type="button" className="btn ghost" disabled aria-disabled="true">
            {v('visualNotificationsMarkAll')}
          </button>
        }
      />
      <div className="vv-tabs" role="tablist" aria-label={v('visualNotificationsTitle')}>
        {tabs.map((tab, i) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={i === 0}
            disabled
            aria-disabled="true"
            className={i === 0 ? 'vv-tab is-on' : 'vv-tab'}
          >
            {tab}
          </button>
        ))}
      </div>
      <div className="vv-notif-layout">
        <div className="vv-notif-list">
          <section className="vv-lock-card" aria-label={v('visualNotificationsEmptyTitle')}>
            <span className="vv-lock-orb" aria-hidden="true">
              <LockIcon className="vv-ico vv-ico-lg" />
            </span>
            <h2>{v('visualNotificationsEmptyTitle')}</h2>
            <p>{v('visualNotificationsEmptyBody')}</p>
            <div className="vv-lock-actions">
              <Link className="btn primary" href={`/${locale}/cars`}>
                {v('visualBrowseCars')}
              </Link>
              <Link className="btn ghost" href={`/${locale}/parts`}>
                {v('visualBrowseParts')}
              </Link>
            </div>
          </section>
        </div>
        <aside className="vv-rail" aria-label={v('visualNotificationsSummary')}>
          <section className="vv-rail-card">
            <h2>{v('visualNotificationsSummary')}</h2>
            <p>{v('visualNotificationsUnread')}: —</p>
            {tabs.slice(1).map((tab) => (
              <p key={tab}>{tab}: —</p>
            ))}
          </section>
          <section className="vv-rail-card" aria-label={v('visualNotificationsSettings')}>
            <h2>{v('visualNotificationsSettings')}</h2>
            {settings.map((label) => (
              <p key={label} className="vv-switch-row" aria-disabled="true">
                {label}
                <span className="vv-switch" aria-hidden="true" />
              </p>
            ))}
            <p>{v('visualLockedNote')}</p>
          </section>
        </aside>
      </div>
    </PageShell>
  );
}

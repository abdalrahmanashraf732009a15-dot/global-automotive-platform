import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { apiWithAuth } from '@/lib/server-auth';
import { QualityDashboard } from './QualityDashboard';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';

/**
 * The admin dashboard, and the data-quality tab beside it.
 *
 * The quality view is a tab of this route rather than a route of its own on purpose: a new
 * route would need a baseline in `apps/web/bundle-budget.json`, and that file is the record of
 * a decision (order 042, part A) rather than something a feature branch edits. A tab is also
 * the honest shape for a second view of the same console. It is a link, not a client-side tab
 * widget, so it works with JavaScript off, every tab is reachable with Tab, and the route's
 * first-load JavaScript does not change.
 */
export default async function AdminDashboard({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { locale } = await params;
  const { tab } = await searchParams;
  const t = await getTranslations({ locale, namespace: 'admin' as never });
  const active = tab === 'quality' ? 'quality' : 'dashboard';

  const tabs = [
    { id: 'dashboard', href: `/${locale}/admin`, label: t('nav.dashboard' as never) },
    { id: 'quality', href: `/${locale}/admin?tab=quality`, label: t('nav.quality' as never) },
  ];

  return (
    <>
      <nav className="admin-tabs" aria-label={t('tabs.label' as never)}>
        {tabs.map((entry) => (
          <Link
            key={entry.id}
            href={entry.href}
            className="gap-tab"
            aria-current={active === entry.id ? 'page' : undefined}
          >
            {entry.label}
          </Link>
        ))}
      </nav>
      {active === 'quality' ? <QualityTab locale={locale} /> : <DashboardTab locale={locale} />}
    </>
  );
}

async function DashboardTab({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'admin.dashboard' as never });
  const users = await apiWithAuth('/admin/users?page=1&pageSize=1');
  const usersTotal = users.ok ? ((await users.json()) as { total: number }).total : null;
  const moderation = await apiWithAuth('/admin/moderation/items?page=1&pageSize=1');
  const moderationTotal = moderation.ok
    ? ((await moderation.json()) as { total: number }).total
    : null;
  return (
    <>
      <h1>{t('title' as never)}</h1>
      <div className="gap-card">
        <p>
          {t('usersTotal' as never)}: {usersTotal ?? '—'}
        </p>
        <p>
          {t('moderationTotal' as never)}: {moderationTotal ?? '—'}
        </p>
      </div>
    </>
  );
}

async function QualityTab({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'admin.quality' as never });
  return (
    <>
      <h1>{t('title' as never)}</h1>
      <p>{t('lede' as never)}</p>
      <QualityDashboard locale={locale} />
    </>
  );
}

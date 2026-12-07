import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { apiWithAuth } from '@/lib/server-auth';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';
export default async function AdminDashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'admin.dashboard' as never });
  const users = await apiWithAuth('/admin/users?page=1&pageSize=1');
  const usersTotal = users.ok ? ((await users.json()) as { total: number }).total : null;
  const moderation = await apiWithAuth('/admin/moderation/items?page=1&pageSize=1');
  const moderationTotal = moderation.ok
    ? ((await moderation.json()) as { total: number }).total
    : null;
  /* Two numbers and the way into each section. When the API does not answer, the card
     says so instead of showing a zero it cannot stand behind. */
  const cards = [
    {
      key: 'users',
      label: t('usersTotal' as never),
      value: usersTotal,
      href: `/${locale}/admin/users`,
      icon: 'M9 11a3.4 3.4 0 1 0 0-6.8A3.4 3.4 0 0 0 9 11M2.5 20c1-3.4 3.6-5.1 6.5-5.1s5.5 1.7 6.5 5.1M16.8 4.6a3 3 0 0 1 0 5.8M18 13.2c2 .6 3.3 2.2 4 4.6',
    },
    {
      key: 'moderation',
      label: t('moderationTotal' as never),
      value: moderationTotal,
      href: `/${locale}/admin/moderation`,
      icon: 'M12 3l7 3v6c0 4.2-3 7.3-7 9-4-1.7-7-4.8-7-9V6zM9 12l2 2 4-4',
    },
  ];
  return (
    <>
      <h1>{t('title' as never)}</h1>
      <ul className="adm-stats">
        {cards.map((c) => (
          <li key={c.key} className="adm-stat">
            <svg
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d={c.icon} />
            </svg>
            <span className="adm-stat-label">{c.label}</span>
            <strong className="adm-stat-value">{c.value ?? '—'}</strong>
            <Link prefetch={false} className="adm-stat-link" href={c.href}>
              {t('open' as never)}
            </Link>
          </li>
        ))}
      </ul>
      {usersTotal === null || moderationTotal === null ? (
        <p className="adm-note">{t('unavailable' as never)}</p>
      ) : null}
    </>
  );
}

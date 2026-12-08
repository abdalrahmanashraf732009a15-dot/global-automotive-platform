import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { apiWithAuth } from '@/lib/server-auth';
import { AdminNav, type AdminNavItem } from '@/components/AdminNav';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';
/**
 * Admin shell. Server-side session gate: anyone without a valid session goes to
 * the login page; a valid session without the admin role sees the forbidden state.
 */
export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'admin' as never });

  const res = await apiWithAuth('/admin/users?page=1&pageSize=1');
  if (res.status === 401) redirect(`/${locale}/login`);
  const forbidden = res.status === 403;

  const nav: AdminNavItem[] = [
    {
      href: `/${locale}/admin`,
      label: t('nav.dashboard' as never),
      icon: 'dashboard',
      exact: true,
    },
    { href: `/${locale}/admin/parts`, label: t('nav.parts' as never), icon: 'parts' },
    { href: `/${locale}/admin/users`, label: t('nav.users' as never), icon: 'users' },
    {
      href: `/${locale}/admin/moderation`,
      label: t('nav.moderation' as never),
      icon: 'moderation',
    },
  ];

  return (
    <div className="admin-shell">
      {/* Wide screens: the sidebar sits inside the page gutters, beside the content. */}
      <aside className="admin-sidebar">
        <AdminNav items={nav} label={t('nav.label' as never)} />
      </aside>
      <main className="admin-main">
        {/* Narrow screens: the same list opens from القائمة, and the content keeps the
            full width instead of being pushed off the screen by a sidebar. */}
        <details className="admin-drawer">
          <summary>
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
            <span>{t('nav.menu' as never)}</span>
          </summary>
          <AdminNav items={nav} label={t('nav.label' as never)} />
        </details>
        {forbidden ? (
          <p role="alert" className="gap-alert" data-tone="error">
            {t('forbidden' as never)}
          </p>
        ) : (
          <div className="adm-frame">{children}</div>
        )}
      </main>
    </div>
  );
}

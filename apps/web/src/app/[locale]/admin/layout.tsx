import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { apiWithAuth } from '@/lib/server-auth';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';
/**
 * Admin shell. Server-side session gate: anyone without a valid session goes to
 * the login page; a valid session without the admin role sees the forbidden state.
 *
 * The review console's six sections are tabs of the dashboard route (order 045),
 * so the sidebar links to `?tab=…` the way WP23's quality view does. A layout
 * cannot read the query string, so aria-current lives on the tab strip the page
 * renders; these links carry the same targets.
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

  const nav = [
    { href: `/${locale}/admin`, label: t('nav.dashboard' as never) },
    { href: `/${locale}/admin?tab=review`, label: t('nav.review' as never) },
    { href: `/${locale}/admin?tab=bulk`, label: t('nav.bulk' as never) },
    { href: `/${locale}/admin?tab=audit`, label: t('nav.audit' as never) },
    { href: `/${locale}/admin?tab=manufacturers`, label: t('nav.manufacturers' as never) },
    { href: `/${locale}/admin?tab=images`, label: t('nav.images' as never) },
    { href: `/${locale}/admin?tab=3d`, label: t('nav.models3d' as never) },
    { href: `/${locale}/admin/users`, label: t('nav.users' as never) },
    { href: `/${locale}/admin/moderation`, label: t('nav.moderation' as never) },
    // The quality view is a tab of the dashboard route, not a route of its own (order 044, WP23).
    { href: `/${locale}/admin?tab=quality`, label: t('nav.quality' as never) },
    { href: `/${locale}/admin/parts`, label: t('nav.parts' as never) },
  ];

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar" aria-label={t('nav.label' as never)}>
        <nav>
          <ul>
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href}>{n.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <main className="admin-main">
        {forbidden ? (
          <p role="alert" className="gap-alert" data-tone="error">
            {t('forbidden' as never)}
          </p>
        ) : (
          children
        )}
      </main>
    </div>
  );
}

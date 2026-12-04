import { getTranslations } from 'next-intl/server';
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

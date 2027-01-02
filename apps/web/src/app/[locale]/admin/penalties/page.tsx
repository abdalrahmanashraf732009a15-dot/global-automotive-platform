import { getTranslations } from 'next-intl/server';
import { isUuid } from '@/lib/penalties';
import { PenaltiesAdmin } from './PenaltiesAdmin';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';

/**
 * Penalties console. `?userId=<uuid>` (the moderation queue's author link)
 * prefills the issue form and the list filter; anything that is not a UUID
 * is ignored rather than sent to the API.
 */
export default async function AdminPenaltiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ userId?: string }>;
}) {
  const { locale } = await params;
  const { userId } = await searchParams;
  const t = await getTranslations({ locale, namespace: 'admin.penalties' as never });
  return (
    <>
      <h1>{t('title' as never)}</h1>
      <PenaltiesAdmin initialUserId={userId && isUuid(userId) ? userId : ''} />
    </>
  );
}

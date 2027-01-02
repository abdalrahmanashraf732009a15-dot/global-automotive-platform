import { getTranslations } from 'next-intl/server';
import { listPartTypes } from '@/lib/api';
import { PartsAdmin } from './PartsAdmin';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';

/**
 * واجهة إدارة قطع: the dealer-offer review queue (state/trust filters,
 * offer detail, approve/reject/suspend with a reason, decision log) plus
 * dealers awaiting approval. Part-type market names (بوجيهات، تيل فرامل…)
 * come from the API types list; if that read fails the queue still works
 * and falls back to the type code.
 */
export default async function AdminParts({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'admin.parts' as never });
  const types = await listPartTypes().catch(() => []);
  return (
    <>
      <h1>{t('title' as never)}</h1>
      <PartsAdmin types={types.map(({ code, nameAr, nameEn }) => ({ code, nameAr, nameEn }))} />
    </>
  );
}

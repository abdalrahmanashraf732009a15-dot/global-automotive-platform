import { getTranslations } from 'next-intl/server';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';
export default async function AdminParts({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'admin.parts' as never });
  return (
    <>
      <h1>{t('title' as never)}</h1>
      <p className="gap-alert" data-tone="info">
        {t('placeholder' as never)}
      </p>
    </>
  );
}

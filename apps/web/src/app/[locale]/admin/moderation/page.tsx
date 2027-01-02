import { getTranslations } from 'next-intl/server';
import { ModerationAdmin } from './ModerationAdmin';
import { OfferReportsAdmin } from './OfferReportsAdmin';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';
export default async function AdminModerationPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'admin.moderation' as never });
  return (
    <>
      <header className="vv-hero">
        <div className="vv-hero-copy">
          <h1>{t('title' as never)}</h1>
        </div>
      </header>
      <section className="market-card" aria-label={t('title' as never)}>
        <ModerationAdmin />
      </section>
      <section className="market-card" aria-label={t('title' as never)}>
        <OfferReportsAdmin />
      </section>
    </>
  );
}

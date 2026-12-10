import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';

/**
 * Community (design page 10).
 *
 * The nav now carries Community, so the route has to answer. The platform has no
 * member accounts and no posts yet, and inventing either would be a lie a visitor
 * could check; the page says what is true instead, and keeps the door open to the
 * catalogue and the studio while the section is closed.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.community' });
  return { title: t('title'), description: t('lead') };
}

export default async function Community({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'pages.community' });
  const nav = await getTranslations({ locale, namespace: 'werks.nav' });
  return (
    <PageShell>
      <h1>{t('title')}</h1>
      <p className="lead">{t('lead')}</p>
      <div style={{ marginTop: 'var(--gap-space-6)' }}>
        <StateBlock
          kind="unavailable"
          title={t('state.title')}
          body={t('state.body')}
          actions={
            <>
              <Link className="btn ghost" href={`/${locale}/cars`}>
                {nav('catalog')}
              </Link>
              <Link className="btn primary" href={`/${locale}/studio`}>
                {nav('studio')}
              </Link>
            </>
          }
        />
      </div>
    </PageShell>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.dealers' });
  return { title: t('title'), description: t('lead'), robots: { index: false, follow: true } };
}

/**
 * Dealers (design page 9).
 *
 * No dealer records exist, so there is no filter row, no map link and no empty
 * map: one honest empty state, and the structure a real dealer page will need.
 * The owner's audit of 2026-12-09 asked for exactly this, and for the page to
 * stay out of the index until it has a record to show.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.dealers');
  const state = t.raw('state') as { title: string; body: string };

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      <h1>{t('title')}</h1>
      <p className="lead">{t('lead')}</p>

      <div className="sect-main sect-solo">
        <StateBlock kind="empty" title={state.title} body={state.body} />
        <p className="sect-note">{t('stateNote')}</p>
        <div className="state-actions">
          <Link className="btn primary" href={`/${locale}/cars`}>
            {t('ctaCars')}
          </Link>
          <Link className="btn ghost" href={`/${locale}/studio`}>
            {t('ctaStudio')}
          </Link>
        </div>
      </div>
    </PageShell>
  );
}

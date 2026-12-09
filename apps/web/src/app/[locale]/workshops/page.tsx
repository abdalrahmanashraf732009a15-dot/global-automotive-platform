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
  const t = await getTranslations({ locale, namespace: 'pages.workshops' });
  return { title: t('title'), description: t('lead'), robots: { index: false, follow: true } };
}

/**
 * Workshops & Services (design page 6).
 *
 * There are no workshop records in the database, so the page carries one honest
 * empty state instead of a full search frame with zero counts behind it. The
 * owner's audit of 2026-12-09 is explicit: a search row and a filter rail filled
 * with zeros make a directory look built when it is not, and a disabled control
 * still reads as a promise. The structure that stays is the one a real record
 * would need: name, address, services and a source for each claim.
 *
 * The page is kept out of the index until it has something to show.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.workshops');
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

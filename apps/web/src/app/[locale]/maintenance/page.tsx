import type { Metadata } from 'next';
import Link from 'next/link';
import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';

/**
 * Approved design 12 (system error pages board): the maintenance state.
 *
 * This page only exists; nothing redirects visitors here automatically.
 * Sending traffic to it during real maintenance is an operational decision
 * for the reviewer, taken when maintenance actually happens — the page must
 * not claim the site is down while it is up, so it is noindex and unlinked
 * from navigation.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'states' });
  return { title: t('maintenanceTitle'), robots: { index: false, follow: false } };
}

export default async function Maintenance({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('states');
  const currentLocale = await getLocale();
  return (
    <PageShell>
      <StateBlock
        kind="unavailable"
        title={t('maintenanceTitle')}
        body={t('maintenanceBody')}
        actions={
          <>
            {/* Retry goes home, not back to this page: once maintenance ends
                a self-link would trap the visitor on the maintenance state. */}
            <Link className="btn primary" href={`/${currentLocale}`}>
              {t('retry')}
            </Link>
            <Link className="btn ghost" href={`/${currentLocale}/contact`}>
              {t('contact')}
            </Link>
            <Link className="btn ghost" href={`/${currentLocale}`}>
              {t('home')}
            </Link>
          </>
        }
        hint={t('maintenanceHint')}
      />
    </PageShell>
  );
}

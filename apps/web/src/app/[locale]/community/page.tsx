import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';
import { FEATURES } from '@/lib/features';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.community' });
  return { title: t('title'), description: t('lead') };
}

/**
 * Community (design page 10).
 *
 * The reference's frame: breadcrumb, title, a row of feed tabs, a search and
 * sort bar, a two-column feed and a rail of three ranking panels. There are no
 * member accounts, so there are no posts, creators or tags to put in any of it:
 * the frame keeps the reference's structure and every control that would sort
 * nothing stays inactive, with the reason stated once below the tabs. Nothing
 * on this page is invented, and no count is printed.
 */
export default async function Community({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  /* Community is deferred: with FEATURES.COMMUNITY off the address answers 404
     and no link points here. The page, its messages and its styles stay in the
     build until the scope opens. */
  if (!FEATURES.COMMUNITY) notFound();
  const t = await getTranslations({ locale, namespace: 'pages.community' });
  const nav = await getTranslations({ locale, namespace: 'werks.nav' });
  const tabs = t.raw('tabs') as string[];

  return (
    <PageShell>
      <p className="crumbs">
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('title')}</span>
      </p>
      <h1>
        VISION <span className="accent">{t('title')}</span>
      </h1>
      <p className="lead">{t('lead')}</p>

      <div className="tabs cm-tabs" role="tablist" aria-label={t('tabsLabel')}>
        {tabs.map((tab, i) => (
          <span key={tab} role="tab" aria-selected={i === 0} aria-disabled="true" className="tab">
            {tab}
          </span>
        ))}
      </div>
      <p className="cm-note">{t('closedNote')}</p>

      <div className="cm-body">
        <div className="cm-feed">
          <div className="cm-bar" aria-label={t('toolbarLabel')}>
            <label className="cm-search">
              <span className="sr-only">{t('search')}</span>
              <input type="search" placeholder={t('search')} disabled aria-disabled="true" />
            </label>
            <span className="cm-sort" aria-disabled="true">
              {t('sort')}
            </span>
            <span className="cm-filter" aria-disabled="true">
              {t('filter')}
            </span>
          </div>
          <h2 className="cm-h2">{t('feedTitle')}</h2>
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

        <aside className="cm-rail" aria-label={t('railTrending')}>
          {[t('railTrending'), t('railCreators'), t('railTags')].map((panel) => (
            <section className="cm-panel" key={panel}>
              <h3>{panel}</h3>
              <p className="cm-empty">{t('railEmpty')}</p>
            </section>
          ))}
        </aside>
      </div>
    </PageShell>
  );
}

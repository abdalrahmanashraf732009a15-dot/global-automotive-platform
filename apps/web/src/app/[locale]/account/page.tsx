import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.account' });
  return { title: t('title'), description: t('lead') };
}

/** Account settings (design page 11).
 *
 *  The design's frame: a rail of settings sections on the reading side and a card
 *  with a title, a direction line and the save actions on the other. The card
 *  carries an honest state instead of empty fields, because public accounts are not
 *  active: a form of blank inputs would promise a feature that does not exist. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.account');
  const groups = t.raw('groups') as { title: string; items: string[] }[];
  const state = t.raw('state') as { title: string; body: string };

  return (
    <PageShell>
      <p className="crumbs">
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('title')}</span>
      </p>
      <h1>{t('title')}</h1>
      <p className="lead">{t('lead')}</p>

      <div className="sect">
        <aside className="sect-rail" aria-label={t('railTitle')}>
          <h2>{t('railTitle')}</h2>
          {groups.map((g) => (
            <div className="sect-group" key={g.title}>
              <h3>{g.title}</h3>
              <ul>
                {g.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </div>
          ))}
          {t('railNote') ? <p className="sect-note">{t('railNote')}</p> : null}
        </aside>

        <div className="sect-main">
          <section className="set-card" aria-labelledby="set-profile">
            <header className="set-card-head">
              <div>
                <h2 id="set-profile">{t('cardTitle')}</h2>
                <p>{t('cardSub')}</p>
              </div>
              <button type="button" className="btn primary" disabled>
                {t('save')}
              </button>
            </header>
            <div className="set-card-body">
              <p className="set-state-title">{state.title}</p>
              <p className="set-state-body">{state.body}</p>
              <Link className="btn ghost" href={`/${locale}/login`}>
                {t('toLogin')}
              </Link>
            </div>
            <footer className="set-card-foot">
              <span className="btn ghost" aria-disabled="true">
                {t('cancel')}
              </span>
              <button type="button" className="btn primary" disabled>
                {t('save')}
              </button>
            </footer>
          </section>
        </div>
      </div>
    </PageShell>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { MyPenalties } from '@/components/MyPenalties';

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
  /* Excluded from Phase 1: kept as a reference, not indexed, nothing links here. */
  return { title: t('title'), description: t('lead'), robots: { index: false, follow: false } };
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
            </header>
            {/* No save, cancel or sign-in control sits here: accounts are out of
                Phase 1, and a button that cannot do anything reads as a broken
                product. The one action is a link to a page that exists. */}
            <div className="set-card-body">
              <p className="set-state-title">{state.title}</p>
              <p className="set-state-body">{state.body}</p>
              <Link className="btn ghost" href={`/${locale}/cars`}>
                {t('toCatalogue')}
              </Link>
            </div>
          </section>
          {/* A penalty is never silent: the signed-in user's own warnings,
              suspensions and bans, with reasons and expiry, from the real
              moderation API. Signed-out shows a sign-in prompt, not a list. */}
          <section className="set-card">
            <div className="set-card-body">
              <MyPenalties />
            </div>
          </section>
        </div>
      </div>
    </PageShell>
  );
}

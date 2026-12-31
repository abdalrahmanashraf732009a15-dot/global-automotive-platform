import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { MyPenalties } from '@/components/MyPenalties';
import { AccountSessionActions } from '@/components/AccountSessionActions';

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
  /* Personal page: not indexed. */
  return { title: t('title'), description: t('lead'), robots: { index: false, follow: false } };
}

/** Account settings (design page 11).
 *
 *  The design's frame: a rail of settings sections on the reading side and a card
 *  on the other. Accounts are real (sign-in/up, part offers, community), so the
 *  card carries the real session actions; profile editing is not built, so it
 *  shows no blank fields that would promise a feature that does not exist. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.account');
  const pen = await getTranslations('penalties');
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
            <div className="set-card-body">
              <p className="set-state-title">{state.title}</p>
              <p className="set-state-body">{state.body}</p>
              <AccountSessionActions
                locale={locale}
                labels={{
                  loading: t('sessionLoading'),
                  signIn: t('signIn'),
                  signUp: t('signUp'),
                  signOut: t('signOut'),
                  signingOut: t('signingOut'),
                  signOutFailed: t('signOutFailed'),
                  myOffers: t('myOffers'),
                  loadError: t('sessionLoadError'),
                  retry: t('retry'),
                }}
              />
              <p>
                <Link className="btn ghost" href={`/${locale}/garage`}>
                  {t('toGarage')}
                </Link>{' '}
                <Link className="btn ghost" href={`/${locale}/studio`}>
                  {t('toStudio')}
                </Link>{' '}
                <Link className="btn ghost" href={`/${locale}/cars`}>
                  {t('toCatalogue')}
                </Link>
              </p>
            </div>
          </section>
          {/* A penalty is never silent: the signed-in user's own warnings,
              suspensions and bans, with reasons and expiry, from the real
              moderation API. Signed-out shows a sign-in prompt, not a list. */}
          <section className="set-card">
            <div className="set-card-body">
              <MyPenalties
                locale={locale}
                labels={{
                  title: pen('title'),
                  lead: pen('lead'),
                  loading: pen('loading'),
                  empty: pen('empty'),
                  retry: pen('retry'),
                  signInPrompt: pen('signInPrompt'),
                  signIn: pen('signIn'),
                  activeBanner: pen.raw('activeBanner') as string,
                  level: {
                    warn: pen('level.warn'),
                    suspend: pen('level.suspend'),
                    ban: pen('level.ban'),
                  },
                  levelEffect: {
                    warn: pen('levelEffect.warn'),
                    suspend: pen('levelEffect.suspend'),
                    ban: pen('levelEffect.ban'),
                  },
                  status: {
                    active: pen('status.active'),
                    scheduled: pen('status.scheduled'),
                    expired: pen('status.expired'),
                    revoked: pen('status.revoked'),
                  },
                  reasonLabel: pen('reasonLabel'),
                  startsLabel: pen('startsLabel'),
                  expiresLabel: pen('expiresLabel'),
                  permanent: pen('permanent'),
                  revokedLabel: pen('revokedLabel'),
                  revokeReasonLabel: pen('revokeReasonLabel'),
                  errors: {
                    forbidden: pen('errors.forbidden'),
                    load: pen('errors.load'),
                  },
                }}
              />
            </div>
          </section>
        </div>
      </div>
    </PageShell>
  );
}

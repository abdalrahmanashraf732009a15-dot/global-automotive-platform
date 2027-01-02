import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { MyPenalties } from '@/components/MyPenalties';
import { AccountSessionActions } from '@/components/AccountSessionActions';
import { AccountProfile } from '@/components/AccountProfile';
import { publicRegistrationOpen, surfaceOpen } from '@/lib/surface-flags';
import { LockIcon, PageHero } from '@/components/ApprovedVisual';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

/* Surface/registration flags are deployment state, not build state: render
   per request so a branch-review build can never bake an open surface into
   a production response. The API and proxies remain the authority. */
export const dynamic = 'force-dynamic';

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
 *  The design's frame: a rail of settings sections on the reading side and
 *  cards on the other. The full profile (display name, handle, bio, country,
 *  units, language, visibility) is built behind the account surface flag:
 *  open on a branch review, hard-closed in production until the
 *  merge/publish decision, when this page states the closed reason instead
 *  of drawing fields that cannot save. Session actions, part offers and
 *  penalties are real either way. Rail items link to their section on this
 *  page; a section that is closed is plain text, never a dead link. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.account');
  const pen = await getTranslations('penalties');
  const groups = t.raw('groups') as { title: string; items: string[] }[];
  const state = t.raw('state') as { title: string; body: string };
  const profileOpen = surfaceOpen('account');
  const garageOpen = surfaceOpen('garage');
  /* Every rail item anchors to a section that exists on this page:
     profile/preferences/privacy live in the profile card (AccountProfile
     keeps those ids present in every state, exactly once each), session
     in its own card. While the account surface is closed the profile
     card shows the closed reason instead of the form, so only the
     session item stays a link and the rest are plain text, never dead
     links. Order matches the `groups` items in messages. */
  const sectionHrefs: string[] = [
    '#account-profile',
    '#account-session',
    '#account-preferences',
    '#account-privacy',
  ];
  const profileLabels = Object.fromEntries(
    [
      'profileLoading',
      'profileLoadError',
      'profileSignInPrompt',
      'signIn',
      'retry',
      'displayName',
      'handle',
      'handleHint',
      'bio',
      'country',
      'countryHint',
      'units',
      'unitsMetric',
      'unitsImperial',
      'localeLabel',
      'localeAr',
      'localeEn',
      'isPublic',
      'isPublicHint',
      'emailLabel',
      'rolesLabel',
      'saveProfile',
      'savingProfile',
      'profileSaved',
      'profileSaveError',
      'handleTaken',
      'displayNameRequired',
      'profileForbidden',
    ].map((k) => [k, t(k as never)]),
  );

  return (
    <PageShell>
      <p className="crumbs">
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('title')}</span>
      </p>
      <PageHero title={t('title')} lead={t('lead')} />

      <div className="sect vv-shell-layout">
        <aside className="sect-rail vv-side-card" aria-label={t('railTitle')}>
          <h2>{t('railTitle')}</h2>
          {groups.map((g) => (
            <div className="sect-group" key={g.title}>
              <h3>{g.title}</h3>
              <ul>
                {g.items.map((i, idx) => (
                  <li key={i}>
                    {sectionHrefs[idx] && (profileOpen || idx === 1) ? (
                      <a className="vv-side-link" href={sectionHrefs[idx]}>
                        {i}
                      </a>
                    ) : (
                      <span className="vv-side-link" aria-disabled="true">
                        {i} <LockIcon />
                      </span>
                    )}
                  </li>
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
            <div className="set-card-body" id="account-profile">
              {profileOpen ? (
                <AccountProfile locale={locale} labels={profileLabels} />
              ) : (
                <>
                  <p className="set-state-title">{t('closedTitle')}</p>
                  <p className="set-state-body">{t('closedBody')}</p>
                </>
              )}
            </div>
          </section>

          <section className="set-card" aria-labelledby="set-session">
            <header className="set-card-head">
              <div>
                <h2 id="set-session">{t('sessionTitle')}</h2>
                <p>{t('sessionSub')}</p>
              </div>
            </header>
            <div className="set-card-body" id="account-session">
              <p className="set-state-title">{state.title}</p>
              <p className="set-state-body">{state.body}</p>
              <AccountSessionActions
                locale={locale}
                registrationOpen={publicRegistrationOpen()}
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
                {garageOpen ? (
                  <>
                    <Link className="btn ghost" href={`/${locale}/garage`}>
                      {t('toGarage')}
                    </Link>{' '}
                  </>
                ) : null}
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

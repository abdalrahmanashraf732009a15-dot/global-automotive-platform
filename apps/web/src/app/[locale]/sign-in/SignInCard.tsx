'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { SignUpForm } from './SignUpForm';

/** The card half of the public sign-in screen.
 *
 *  It keeps the reference's two tabs, both fields, the remember line and the
 *  primary action, and every one of them is inert: there is no account system
 *  behind this page, so a field that accepted typing or a button that submitted
 *  would promise something that does not exist. The note under the fields says
 *  so in plain words, and the Sign Up tab answers with the same honesty instead
 *  of a form. */
export function SignInCard({
  locale,
  registrationOpen = false,
}: {
  locale: string;
  /** Whether the API has registration open (PUBLIC_REGISTRATION=open). The page reads
   *  it on the server; the card never guesses it. */
  registrationOpen?: boolean;
}) {
  const t = useTranslations('pages.signIn');
  const [tab, setTab] = useState<'login' | 'signup'>('login');

  return (
    <>
      <div className="auth-tabs" role="tablist" aria-label={t('cardTitle')}>
        <button
          type="button"
          role="tab"
          id="signin-tab-login"
          aria-selected={tab === 'login'}
          aria-controls="signin-panel"
          className={tab === 'login' ? 'auth-tab is-on' : 'auth-tab'}
          onClick={() => setTab('login')}
        >
          {t('tabLogin')}
        </button>
        <button
          type="button"
          role="tab"
          id="signin-tab-signup"
          aria-selected={tab === 'signup'}
          aria-controls="signin-panel"
          className={tab === 'signup' ? 'auth-tab is-on' : 'auth-tab'}
          onClick={() => setTab('signup')}
        >
          {t('tabSignup')}
        </button>
      </div>

      <div
        id="signin-panel"
        role="tabpanel"
        aria-labelledby={`signin-tab-${tab}`}
        className="auth-panel"
      >
        {tab === 'login' ? (
          <form
            className="auth-form"
            onSubmit={(e) => e.preventDefault()}
            aria-describedby="signin-note"
          >
            <label className="auth-lab">
              <span>{t('email')}</span>
              <input type="email" autoComplete="off" disabled aria-disabled="true" />
            </label>
            <label className="auth-lab">
              <span>{t('password')}</span>
              <input type="password" autoComplete="off" disabled aria-disabled="true" />
            </label>
            <label className="auth-remember">
              <input type="checkbox" disabled aria-disabled="true" />
              <span>{t('remember')}</span>
            </label>
            <button type="submit" className="btn primary" disabled aria-disabled="true">
              {t('submit')}
            </button>
          </form>
        ) : registrationOpen ? (
          <SignUpForm locale={locale} />
        ) : (
          <div className="auth-closed">
            <h3>{t('signupTitle')}</h3>
            <p>{t('signupBody')}</p>
          </div>
        )}
        {/* True of the login tab, whose fields are inert: nothing typed there is sent
            anywhere. On the sign-up tab of an open build it would be false, because
            that form does send. */}
        {tab === 'login' || !registrationOpen ? (
          <p className="auth-note" id="signin-note">
            {t('note')}
          </p>
        ) : null}
        <p className="auth-foot">
          <Link href={`/${locale}/cars`}>{t('back')}</Link>
        </p>
      </div>
    </>
  );
}

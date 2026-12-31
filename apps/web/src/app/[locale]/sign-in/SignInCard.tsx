'use client';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

/** The card half of the public sign-in screen.
 *
 *  It keeps the reference's two tabs, both fields, the remember line and the
 *  primary action, and every one of them is inert: there is no account system
 *  behind this page, so a field that accepted typing or a button that submitted
 *  would promise something that does not exist. The note under the fields says
 *  so in plain words, and the Sign Up tab answers with the same honesty instead
 *  of a form. */
export function SignInCard({ locale }: { locale: string }) {
  const t = useTranslations('pages.signIn');
  const v = useTranslations('vision');
  return (
    <>
      {/* Approved: sign-in and sign-up are separate pages, never stacked
          tabs. This card is sign-in only; the link below goes to the
          separate create-account page. */}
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
      <p className="auth-note" id="signin-note">
        {t('note')}
      </p>
      <p className="auth-switch">
        {v('authNoAccount')} <Link href={`/${locale}/sign-up`}>{v('authCreateAccount')}</Link>
      </p>
      <p className="auth-foot">
        <Link href={`/${locale}/cars`}>{t('back')}</Link>
      </p>
    </>
  );
}

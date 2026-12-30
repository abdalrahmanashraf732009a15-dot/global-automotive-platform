import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BrandMark } from '@/components/BrandMark';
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
  const t = await getTranslations({ locale, namespace: 'pages.signUp' });
  return { title: t('title'), description: t('lead'), robots: { index: false, follow: false } };
}

/** Sign up (design page 21), as a page of its own.
 *
 *  There is no account system behind this site: the API carries login, logout and
 *  refresh, and no register route, and no table to write a person into. So the page
 *  states that registration is closed, and every control is inert on the element
 *  itself — `disabled`, not styled to look disabled. Nothing here is a form: there
 *  is no <form> element, no action, no handler and no request, so a keystroke or an
 *  Enter has nowhere to go. The link at the foot is the only thing that responds,
 *  and it goes to sign-in. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  /* Sign-up is deferred: with FEATURES.SIGNUP off the address answers 404.
     Registration is not proven end to end, so the page does not stay reachable by
     URL. */
  if (!FEATURES.SIGNUP) notFound();
  const t = await getTranslations('pages.signUp');
  const f = await getTranslations('footer');

  return (
    <main className="auth">
      <aside className="auth-brand">
        <span className="auth-mark">
          <BrandMark />
        </span>
        <p className="crumbs auth-crumbs">
          <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        </p>
        <h1 className="auth-headline">
          <span>{t('panelLine1')}</span>
          <em>{t('panelLine2')}</em>
        </h1>
        <p className="auth-lede">{t('panelLede')}</p>
      </aside>

      <section className="auth-card" aria-labelledby="signup-title">
        <h2 id="signup-title">{t('cardTitle')}</h2>
        <p className="auth-sub">{t('cardSub')}</p>

        <div className="auth-closed">
          <h3>{t('closedTitle')}</h3>
          <p>{t('closedBody')}</p>
        </div>

        <div className="auth-form" aria-describedby="signup-closed">
          <label className="auth-lab">
            <span>{t('fullName')}</span>
            <input type="text" autoComplete="name" disabled aria-disabled="true" />
          </label>
          <label className="auth-lab">
            <span>{t('email')}</span>
            <input type="email" autoComplete="email" disabled aria-disabled="true" />
          </label>
          <label className="auth-lab">
            <span>{t('phone')}</span>
            <input type="tel" autoComplete="tel" disabled aria-disabled="true" />
          </label>
          <label className="auth-lab">
            <span>{t('password')}</span>
            <input type="password" autoComplete="new-password" disabled aria-disabled="true" />
          </label>
          <label className="auth-lab">
            <span>{t('confirmPassword')}</span>
            <input type="password" autoComplete="new-password" disabled aria-disabled="true" />
          </label>
          <label className="auth-remember">
            <input type="checkbox" disabled aria-disabled="true" />
            <span>{t('agree')}</span>
          </label>
          <button type="button" className="btn primary" disabled aria-disabled="true">
            {t('createAccount')}
          </button>
        </div>

        <p className="auth-note" id="signup-closed">
          {t('haveAccount')} <Link href={`/${locale}/sign-in`}>{t('signIn')}</Link>
        </p>

        <p className="auth-legal">
          <Link href={`/${locale}/terms`}>{f('terms')}</Link>
          <span aria-hidden="true">·</span>
          <Link href={`/${locale}/privacy`}>{f('privacy')}</Link>
        </p>
      </section>
    </main>
  );
}

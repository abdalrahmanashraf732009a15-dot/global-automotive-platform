import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { LoginForm } from './LoginForm';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';
export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'admin.login' as never });
  return (
    <div className="auth-page">
      {/* The form is the first column in the DOM, so it lands on the reading side in
          both directions and the still sits opposite it. */}
      <div className="auth-panel">
        <h1 className="auth-title">
          {t('titleLead' as never)} <em>{t('titleAccent' as never)}</em>
        </h1>
        <LoginForm locale={locale} />
        <p className="auth-alt">
          {t('noAccount' as never)}{' '}
          <Link prefetch={false} href={`/${locale}/register`}>
            {t('createAccount' as never)}
          </Link>
        </p>
      </div>
      <div className="auth-media" aria-hidden>
        <img src="/images/hero/hero-rtl-desktop.jpg" alt="" width={1600} height={900} />
      </div>
    </div>
  );
}

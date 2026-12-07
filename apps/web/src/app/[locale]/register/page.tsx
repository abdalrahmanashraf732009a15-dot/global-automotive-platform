import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { NextIntlClientProvider } from 'next-intl';
import { RegisterForm } from './RegisterForm';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'register' as never });
  return { title: t('title' as never), description: t('lead' as never) };
}

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'register' as never });
  return (
    <div className="auth-page">
      <div className="auth-panel">
        <h1 className="auth-title">
          {t('titleLead' as never)} <em>{t('titleAccent' as never)}</em>
        </h1>
        <p className="auth-lead">{t('lead' as never)}</p>
        <NextIntlClientProvider
          messages={{
            register: (await import(`../../../../messages/${locale}.json`)).default.register,
          }}
        >
          <RegisterForm locale={locale} />
        </NextIntlClientProvider>
        <p className="auth-alt">
          {t('haveAccount' as never)}{' '}
          <Link prefetch={false} href={`/${locale}/login`}>
            {t('signIn' as never)}
          </Link>
        </p>
      </div>
      <div className="auth-media" aria-hidden>
        <img src="/images/hero/hero-rtl-desktop.jpg" alt="" width={1600} height={900} />
      </div>
    </div>
  );
}

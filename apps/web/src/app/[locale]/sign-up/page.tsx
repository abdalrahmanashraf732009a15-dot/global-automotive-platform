import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BrandMark } from '@/components/BrandMark';
import { SignUpCard } from './SignUpCard';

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

/** Sign up (design page 21), as a page of its own — never stacked with
 *  sign-in. The form is real (POST /api/auth/register via SignUpCard); the
 *  API refuses with REGISTRATION_CLOSED when the deployment has not opened
 *  public registration, and the card then says so plainly. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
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

        <SignUpCard locale={locale} />

        <p className="auth-legal">
          <Link href={`/${locale}/terms`}>{f('terms')}</Link>
          <span aria-hidden="true">·</span>
          <Link href={`/${locale}/privacy`}>{f('privacy')}</Link>
        </p>
      </section>
    </main>
  );
}

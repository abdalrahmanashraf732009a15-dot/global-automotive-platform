import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BrandMark } from '@/components/BrandMark';
import { SignUpCard } from './SignUpCard';
import { AuthPanelArt } from '@/components/ApprovedVisual';
import { publicRegistrationOpen } from '@/lib/surface-flags';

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
  const t = await getTranslations({ locale, namespace: 'pages.signUp' });
  return {
    title: t('title'),
    description: publicRegistrationOpen() ? t('lead') : t('leadClosed'),
    robots: { index: false, follow: false },
  };
}

/** Sign up (design page 21), as a page of its own — never stacked with
 *  sign-in. Public registration is closed by default and accounts are
 *  issued by the administration (reviewer decision), so while
 *  PUBLIC_REGISTRATION is not `open` the card states that up front instead
 *  of drawing a form that can only be refused; the API remains the
 *  authority and still refuses with REGISTRATION_CLOSED. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.signUp');
  const f = await getTranslations('footer');

  return (
    <main className="auth">
      <aside className="auth-brand">
        <AuthPanelArt />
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
        {/* While registration is closed the heading states that up front
            instead of promising an account the card then refuses. */}
        <h2 id="signup-title">{publicRegistrationOpen() ? t('cardTitle') : t('closedTitle')}</h2>
        <p className="auth-sub">{publicRegistrationOpen() ? t('cardSub') : t('cardSubClosed')}</p>

        <SignUpCard locale={locale} registrationOpen={publicRegistrationOpen()} />

        <p className="auth-legal">
          <Link href={`/${locale}/terms`}>{f('terms')}</Link>
          <span aria-hidden="true">·</span>
          <Link href={`/${locale}/privacy`}>{f('privacy')}</Link>
        </p>
      </section>
    </main>
  );
}

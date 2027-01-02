import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BrandMark } from '@/components/BrandMark';
import { SignInCard } from './SignInCard';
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
  const t = await getTranslations({ locale, namespace: 'pages.signIn' });
  return { title: t('title'), description: t('lead'), robots: { index: false, follow: false } };
}

/** Public sign-in (design page 12).
 *
 *  The reference's split screen: a dark brand panel with the headline and two
 *  counts on the reading side, the form card beside it. The counts are the
 *  directory's own real rows, not the reference's marketing figures. The card
 *  is a real sign-in form; creating an account is the separate /sign-up page. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.signIn');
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

      <section className="auth-card" aria-labelledby="signin-title">
        <h2 id="signin-title">{t('cardTitle')}</h2>
        {/* While registration is closed the subtitle must not promise a
            sign-up page that only refuses: it states the closed rule. */}
        <p className="auth-sub">{publicRegistrationOpen() ? t('cardSub') : t('cardSubClosed')}</p>
        <SignInCard locale={locale} registrationOpen={publicRegistrationOpen()} />
        <p className="auth-legal">
          <Link href={`/${locale}/terms`}>{f('terms')}</Link>
          <span aria-hidden="true">·</span>
          <Link href={`/${locale}/privacy`}>{f('privacy')}</Link>
        </p>
      </section>
    </main>
  );
}

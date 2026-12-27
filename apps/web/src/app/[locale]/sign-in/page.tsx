import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BrandMark } from '@/components/BrandMark';
import { SignInCard } from './SignInCard';
import workshops from '@/data/workshops.json';
import dealers from '@/data/dealers.json';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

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
 *  keeps the reference's shape and states plainly that accounts are not open;
 *  see SignInCard for why nothing in it accepts input. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.signIn');
  const f = await getTranslations('footer');

  /* The same variable the API reads, read here for one purpose: drawing a form that
     the API will refuse is a lie in the other direction. The API still decides, and
     a closed API refuses whatever this page drew. */
  const registrationOpen =
    (process.env.PUBLIC_REGISTRATION ?? '').trim().toLowerCase() === 'open';

  const workshopCount = Array.isArray(workshops) ? workshops.length : 0;
  const dealerCount = Array.isArray(dealers) ? dealers.length : 0;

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
        <ul className="auth-stats">
          <li>
            <b dir="ltr">{workshopCount.toLocaleString('en-US')}</b>
            <span>{t('statWorkshops')}</span>
          </li>
          <li>
            <b dir="ltr">{dealerCount.toLocaleString('en-US')}</b>
            <span>{t('statDealers')}</span>
          </li>
        </ul>
      </aside>

      <section className="auth-card" aria-labelledby="signin-title">
        <h2 id="signin-title">{t('cardTitle')}</h2>
        {registrationOpen ? null : <p className="auth-sub">{t('cardSub')}</p>}
        <SignInCard locale={locale} registrationOpen={registrationOpen} />
        <p className="auth-legal">
          <Link href={`/${locale}/terms`}>{f('terms')}</Link>
          <span aria-hidden="true">·</span>
          <Link href={`/${locale}/privacy`}>{f('privacy')}</Link>
        </p>
      </section>
    </main>
  );
}

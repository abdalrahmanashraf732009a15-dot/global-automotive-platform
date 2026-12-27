import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { listCatalogueFacets } from '@/lib/api';
import { BrandMark } from '@/components/BrandMark';
import { LoginForm } from './LoginForm';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';

/* This is the admin console's sign-in, not a public user login: accounts are
 * excluded from Phase 1. It is not linked from the public navigation and it is
 * not indexed, so a visitor never lands here by accident. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'admin.login' as never });
  return {
    title: t('title' as never),
    robots: { index: false, follow: false },
  };
}

/** The sign-in screen, laid out like the reference: a dark brand panel on the
 *  reading side and the form card beside it.
 *
 *  The panel's numbers are the catalogue's own counts, never the reference's
 *  marketing figures. The reference's social buttons, sign-up tab and password
 *  reset are left out because the project has no such routes yet: a button that
 *  cannot do what it says is worse than no button. */
export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'admin.login' as never });
  const t2 = await getTranslations({ locale, namespace: 'footer' });

  let models = 0;
  let makes = 0;
  /* Both numbers come from the catalogue's own facets, computed over every vehicle,
     and both are distinct values of the thing the label names. The model count used to
     be the vehicle list's `total`, which counts configurations - a different unit from
     the label - and the make count was counted from one page of that list, which is a
     handful of rows in catalogue order: a page that held one marque printed "1 makes"
     beside a whole catalogue. One source, one unit, both locales. */
  try {
    const facets = await listCatalogueFacets();
    models = facets.models.length;
    makes = facets.makes.length;
  } catch {
    models = 0;
    makes = 0;
  }

  return (
    <main className="auth">
      <aside className="auth-brand">
        <span className="auth-mark">
          <BrandMark />
        </span>
        {/* The panel's headline is two blocks; the space between them is the
            separator the line break stands in for, so the heading's own text is
            "THE WORLD OF AUTOMOTIVE, REIMAGINED." rather than the two halves run
            together. It does not change the two-line layout. */}
        <h1 className="auth-headline">
          <span>{t('heroLine1' as never)}</span> <em>{t('heroLine2' as never)}</em>
        </h1>
        <p className="auth-lede">{t('heroLede' as never)}</p>
        {models ? (
          <ul className="auth-stats">
            <li>
              <b dir="ltr">{models.toLocaleString('en-US')}</b>
              <span>{t('statModels' as never)}</span>
            </li>
            <li>
              <b dir="ltr">{makes.toLocaleString('en-US')}</b>
              <span>{t('statMakes' as never)}</span>
            </li>
          </ul>
        ) : null}
      </aside>

      <section className="auth-card" aria-labelledby="auth-title">
        <h2 id="auth-title">{t('title' as never)}</h2>
        <p className="auth-sub">{t('lede' as never)}</p>
        <LoginForm locale={locale} />
        <p className="auth-foot">
          <Link href={`/${locale}/privacy`}>{t2('privacy')}</Link>
          <span aria-hidden="true">·</span>
          <Link href={`/${locale}/terms`}>{t2('terms')}</Link>
        </p>
      </section>
    </main>
  );
}

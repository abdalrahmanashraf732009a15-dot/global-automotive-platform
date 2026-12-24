import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';

/**
 * Automotive Services.
 *
 * The page shows the approved service categories and one neutral direction to the
 * workshop directory. It states nothing about whether that directory holds rows:
 * this page reads no data, so it cannot know, and a sentence about availability
 * would be a claim it has no way to check. The two buttons keep the paths the
 * page has always offered.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.services' as never });
  return { title: t('title' as never), description: t('lead' as never) };
}

export default async function Services({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'pages.services' as never });
  const home = await getTranslations({ locale, namespace: 'werks' as never });
  const categories = home.raw('sections.items' as never) as { t: string }[];
  /* Only the body is rendered: the title belonged to the state block this page no
     longer draws. The key stays in both message files, unused, so a later reader
     sees what the page used to say rather than a silently missing string. */
  const state = t.raw('state' as never) as { title: string; body: string };
  const nav = await getTranslations({ locale, namespace: 'werks.nav' as never });

  return (
    <PageShell>
      <h1>{t('title' as never)}</h1>
      <p className="lead">{t('lead' as never)}</p>
      <h2>{t('categoriesTitle' as never)}</h2>
      <ul className="partrow">
        {categories.map((c) => (
          <li key={c.t}>
            <span>{c.t}</span>
          </li>
        ))}
      </ul>
      <div style={{ marginTop: 'var(--gap-space-6)' }}>
        <p>
          <Link className="services-workshops-link" href={`/${locale}/workshops`}>
            {state.body}
          </Link>
        </p>
        {/* The state block's row: flex, wrapped, 10px apart — but aligned to the
            start of the line, not centred. Centring came from the block, which was
            centred as a whole; here the page starts at the leading edge (right in
            Arabic, left in English) and a centred pair floated in the middle of it.
            The two buttons keep their classes and their targets. */}
        <div className="state-actions" style={{ justifyContent: 'flex-start' }}>
          <Link className="btn ghost" href={`/${locale}/cars`}>
            {nav('catalog' as never)}
          </Link>
          <Link className="btn primary" href={`/${locale}/studio`}>
            {nav('studio' as never)}
          </Link>
        </div>
      </div>
    </PageShell>
  );
}

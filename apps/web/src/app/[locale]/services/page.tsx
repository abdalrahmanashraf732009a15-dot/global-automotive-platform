import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';

/**
 * Automotive Services.
 *
 * The workshop directory has no verified data yet (owner directive Issue 7 is a
 * Phase B item: schema, API, filters, search). Until it does, this page says so
 * in one clear state instead of listing invented workshops, and it still shows
 * the approved service categories so a visitor knows what the section will hold.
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
        <StateBlock
          kind="unavailable"
          title={state.title}
          body={state.body}
          actions={
            <>
              <Link className="btn ghost" href={`/${locale}/cars`}>
                {nav('catalog' as never)}
              </Link>
              <Link className="btn primary" href={`/${locale}/studio`}>
                {nav('studio' as never)}
              </Link>
            </>
          }
        />
      </div>
    </PageShell>
  );
}

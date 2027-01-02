import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';
import workshops from '@/data/workshops.json';
import { FEATURES } from '@/lib/features';

/**
 * Automotive Services.
 *
 * The page lists the service categories the workshop records actually carry, with the
 * number of workshops behind each, read from the same file the directory reads. A
 * category with no workshop behind it is not listed: the page shows what the data
 * supports rather than an approved-looking list. The two buttons keep the paths the
 * page has always offered.
 */
export const dynamic = 'force-dynamic';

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
  /* The categories are workshop-directory data: with that surface closed
     this page has nothing honest to list, so it answers like the directory
     itself (404) instead of an indexable shell promising services. */
  if (!FEATURES.WORKSHOPS) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'pages.services' as never });
  /* The labels live in the workshops namespace, which is where the directory reads
     them from: this page used the `werks` namespace, found nothing, and printed the
     stored keys - the fallback working on a lookup that was simply pointed at the
     wrong place. */
  const workshopLabels = await getTranslations({
    locale,
    namespace: 'pages.workshops' as never,
  });
  /* The categories this page lists are the ones the workshop records actually carry,
     counted from the same file the directory reads. The page used to print an
     approved-looking list that no data stood behind: a category with no workshop is a
     service the site cannot offer, and saying otherwise is a promise nobody keeps. */
  /* The categories/counts are workshop-directory data: with the workshops
     surface closed they must not leak here or link to a 404. */
  const supported = new Map<string, number>();
  for (const workshop of (FEATURES.WORKSHOPS ? workshops : []) as {
    services?: Record<string, boolean>;
  }[]) {
    for (const [key, on] of Object.entries(workshop.services ?? {})) {
      if (on) supported.set(key, (supported.get(key) ?? 0) + 1);
    }
  }
  const services = workshopLabels.raw('service' as never) as Record<string, string>;
  const categories = [...supported.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({ key, label: services[key] ?? key, count }));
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
      {categories.length ? (
        <ul className="partrow">
          {categories.map((c) => (
            <li key={c.key}>
              {FEATURES.WORKSHOPS ? (
                <Link href={`/${locale}/workshops?service=${encodeURIComponent(c.key)}`}>
                  {c.label} ({c.count.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')})
                </Link>
              ) : (
                <span>
                  {c.label} ({c.count.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')})
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <StateBlock kind="empty" title={state.title} />
      )}
      <div style={{ marginTop: 'var(--gap-space-6)' }}>
        <p>
          {FEATURES.WORKSHOPS ? (
            <Link className="services-workshops-link" href={`/${locale}/workshops`}>
              {state.body}
            </Link>
          ) : null}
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

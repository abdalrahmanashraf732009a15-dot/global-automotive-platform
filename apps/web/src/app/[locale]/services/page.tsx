import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';
import { PageHero } from '@/components/ApprovedVisual';
import { serviceWorkshopCounts } from '@/lib/workshops';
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
  /* The categories this page lists are the ones the published workshops
     actually carry, counted from the same WORKSHOPS/PRESENT_SERVICES the
     directory filters by. Recounting the raw collection file here included
     rows the directory never publishes and keys outside the taxonomy, so a
     count could promise workshops the linked directory does not show; a
     category with no published workshop is a service the site cannot offer,
     and saying otherwise is a promise nobody keeps. (The surface-closed
     case already answered 404 above, so no count leaks past it.) */
  const services = workshopLabels.raw('service' as never) as Record<string, string>;
  const categories = serviceWorkshopCounts().map(({ key, count }) => ({
    key,
    label: services[key] ?? key,
    count,
  }));
  /* Only the body is rendered: the title belonged to the state block this page no
     longer draws. The key stays in both message files, unused, so a later reader
     sees what the page used to say rather than a silently missing string. */
  const state = t.raw('state' as never) as { title: string; body: string };
  const nav = await getTranslations({ locale, namespace: 'werks.nav' as never });
  const v = await getTranslations({ locale, namespace: 'vision' });

  return (
    <PageShell>
      <PageHero title={t('title' as never)} lead={t('lead' as never)} />
      <div className="vv-tabs" role="tablist" aria-label={t('title' as never)}>
        <Link
          className="vv-tab is-on"
          role="tab"
          aria-selected="true"
          href={`/${locale}/workshops`}
        >
          {v('visualWorkshopsTab')}
        </Link>
        <button
          type="button"
          className="vv-tab"
          role="tab"
          aria-selected="false"
          disabled
          aria-disabled="true"
        >
          {v('visualDealersTab')} · {v('visualLockedBadge')}
        </button>
      </div>
      <div className="vv-results-head">
        <h2>{t('categoriesTitle' as never)}</h2>
      </div>
      {categories.length ? (
        <ul className="vv-service-grid">
          {categories.map((c) => (
            <li key={c.key}>
              <Link
                className="vv-service-card"
                href={`/${locale}/workshops?service=${encodeURIComponent(c.key)}`}
              >
                <span className="vv-service-orb" aria-hidden="true">
                  <svg
                    width="26"
                    height="26"
                    className="vv-ico vv-ico-lg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z" />
                  </svg>
                </span>
                <b>{c.label}</b>
                <span>({c.count.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')})</span>
              </Link>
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

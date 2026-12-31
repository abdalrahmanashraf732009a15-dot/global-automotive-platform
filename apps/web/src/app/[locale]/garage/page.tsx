import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.garage' });
  /* Deferred from Phase 1: kept as a reference, not indexed, nothing links here. */
  return { title: t('title'), description: t('lead'), robots: { index: false, follow: false } };
}

/**
 * My Garage (design page 8).
 *
 * The design's frame: breadcrumb, title, four counters, the section tabs, the
 * card grid and the activity panel. Accounts exist (parts, community), but
 * garage saving itself is not built, so every counter is a real zero and the
 * grid holds one honest empty state with real ways forward instead of
 * placeholder cars. The tabs are not controls and none is marked current: a
 * tab that cannot show anything would promise a filter the page cannot keep.
 */
/* One small mark per counter, as the reference draws them. The counters are real
   zeros, so the icon is the only thing the card adds. */
const STAT_ICONS = [
  <path
    key="v"
    d="M4 15l1.6-4.6A2 2 0 0 1 7.5 9h9a2 2 0 0 1 1.9 1.4L20 15v4h-2.5v-1.5h-11V19H4z"
  />,
  <path key="b" d="M12 3l7 4v10l-7 4-7-4V7zM5 7l7 4 7-4M12 11v10" />,
  <path key="s" d="M14.7 6.3a4 4 0 1 0 5 5L21 21l-2 1-9.7-9.7a4 4 0 0 1-5-5l2.4 2.4 2.6-2.6z" />,
  <path key="c" d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
];

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.garage');
  const stats = t.raw('stats') as { label: string; value: string }[];
  const tabs = t.raw('tabs') as string[];
  const state = t.raw('state') as { title: string; body: string };
  const activity = t.raw('activity') as { title: string; empty: string };

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      {/* No "add a vehicle" control: garage saving is not built, so the
        control is gone rather than disabled, and the empty state below
        carries the reason plus links that do work. */}
      <div className="sec-head">
        <h1>{t('title')}</h1>
        <p className="lead">{t('lead')}</p>
      </div>

      <ul className="statrow">
        {stats.map((s, i) => (
          <li key={s.label}>
            <span className="stat-label">
              <svg
                viewBox="0 0 24 24"
                width={16}
                height={16}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="stat-icon"
              >
                {STAT_ICONS[i % STAT_ICONS.length]}
              </svg>
              {s.label}
            </span>
            <b dir="ltr">{s.value}</b>
          </li>
        ))}
      </ul>

      <ul className="gtabs">
        {tabs.map((tab) => (
          <li key={tab}>
            <span>{tab}</span>
          </li>
        ))}
      </ul>

      <StateBlock
        kind="empty"
        title={state.title}
        body={state.body}
        actions={
          <>
            <Link className="btn primary" href={`/${locale}/cars`}>
              {t('toCatalogue')}
            </Link>
            <Link className="btn ghost" href={`/${locale}/studio`}>
              {t('toStudio')}
            </Link>
          </>
        }
      />

      <section className="gpanel" aria-labelledby="garage-activity-title">
        <h2 id="garage-activity-title">{activity.title}</h2>
        <p>{activity.empty}</p>
      </section>
    </PageShell>
  );
}
